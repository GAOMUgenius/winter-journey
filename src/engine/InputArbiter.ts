import * as THREE from 'three';
import { BOOK } from './BookConstants';
import { BookStateMachine } from './BookStateMachine';
import { CameraRig } from './CameraRig';

export interface InteractiveWidget {
  readonly id: string;
  readonly hitObject: THREE.Object3D;
  readonly cursor?: string;
  onHover?(hovered: boolean): void;
  onClick?(): void;
  onDragStart?(worldPoint: THREE.Vector3): void;
  onDragMove?(deltaX: number, deltaY: number, worldPoint: THREE.Vector3): void;
  onDragEnd?(): void;
}

export type GestureMode = 'NONE' | 'WIDGET' | 'PAGE_TURN' | 'ORBIT_360';

export interface InputArbiterCallbacks {
  getWidgets(): InteractiveWidget[];
  getPageMeshes(): THREE.Object3D[];
  onFirstUserInteraction(): void;
  onWidgetHintChange(hint: string | null): void;
}

/**
 * 三层手势优先级仲裁器（见 docs/01-architecture.md §5.2）：
 *   P1: 页内小机关（星盘 / 推拉条 / 发条 / 翻盖 / 树顶星）
 *   P2: 书页外缘翻页热区（左右外侧 16% 宽度拖拽翻页，或点击封面直接翻开）
 *   P3: 其余任意区域 → 全页 360° 自由环视 + 滚轮/双指缩放
 */
export class InputArbiter {
  private readonly dom: HTMLElement;
  private readonly cameraRig: CameraRig;
  private readonly state: BookStateMachine;
  private readonly cb: InputArbiterCallbacks;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly activePointers = new Map<number, { x: number; y: number }>();

  private mode: GestureMode = 'NONE';
  private activeWidget: InteractiveWidget | null = null;
  private hoveredWidget: InteractiveWidget | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragMoved = false;
  private lastPinchDist = 0;
  private turnSide: 'left' | 'right' | 'cover' = 'right';
  private turnVelocity = 0;
  private firstInteractionFired = false;

  constructor(
    dom: HTMLElement,
    cameraRig: CameraRig,
    state: BookStateMachine,
    callbacks: InputArbiterCallbacks,
  ) {
    this.dom = dom;
    this.cameraRig = cameraRig;
    this.state = state;
    this.cb = callbacks;
    this.bind();
  }

  private bind(): void {
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.dom.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private updateNDC(clientX: number, clientY: number): void {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickWidget(): { widget: InteractiveWidget; point: THREE.Vector3 } | null {
    const widgets = this.cb.getWidgets();
    if (widgets.length === 0) return null;
    this.raycaster.setFromCamera(this.ndc, this.cameraRig.camera);
    const hitTargets = widgets.map((w) => w.hitObject);
    const hits = this.raycaster.intersectObjects(hitTargets, true);
    if (hits.length === 0) return null;

    const firstHit = hits[0];
    let obj: THREE.Object3D | null = firstHit.object;
    while (obj) {
      const matched = widgets.find((w) => w.hitObject === obj);
      if (matched) return { widget: matched, point: firstHit.point };
      obj = obj.parent;
    }
    return null;
  }

  private pickPageEdge(): { side: 'left' | 'right' | 'cover'; point: THREE.Vector3 } | null {
    const pages = this.cb.getPageMeshes();
    this.raycaster.setFromCamera(this.ndc, this.cameraRig.camera);
    const hits = this.raycaster.intersectObjects(pages, false);
    if (hits.length === 0) return null;

    const hit = hits[0];
    const leafIndex = hit.object.userData.leafIndex as number | undefined;

    // 合上封面时点击封面任意区域可直接拖拽翻开
    if (this.state.nearestStop === 0 && leafIndex === 0) {
      return { side: 'cover', point: hit.point };
    }
    // 封底合拢时点击右侧或封底外缘可翻回
    if (this.state.nearestStop > this.state.spreadCount) {
      return { side: 'left', point: hit.point };
    }

    // 摊开跨页时，将书页最外侧 18% 宽度划为直观的翻页热区
    const localPoint = hit.object.worldToLocal(hit.point.clone());
    const edgeThreshold = BOOK.PAGE_WIDTH * 0.8;
    if (localPoint.x >= edgeThreshold) {
      const isRightSide = hit.point.x >= 0;
      return { side: isRightSide ? 'right' : 'left', point: hit.point };
    }
    return null;
  }

  private fireFirstInteraction(): void {
    if (!this.firstInteractionFired) {
      this.firstInteractionFired = true;
      this.cb.onFirstUserInteraction();
    }
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.fireFirstInteraction();
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 双指触控进入缩放模式
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.mode = 'ORBIT_360';
      return;
    }
    if (this.activePointers.size > 2) return;

    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dragMoved = false;
    this.turnVelocity = 0;

    this.updateNDC(e.clientX, e.clientY);

    // P1: 页内小机关
    const widgetHit = this.pickWidget();
    if (widgetHit) {
      this.mode = 'WIDGET';
      this.activeWidget = widgetHit.widget;
      this.activeWidget.onDragStart?.(widgetHit.point);
      this.dom.style.cursor = 'grabbing';
      return;
    }

    // P2: 书页外缘翻页区
    const pageEdge = this.pickPageEdge();
    if (pageEdge) {
      this.mode = 'PAGE_TURN';
      this.turnSide = pageEdge.side;
      this.state.beginDrag();
      this.dom.style.cursor = 'ew-resize';
      return;
    }

    // P3: 360° 自由环视
    this.mode = 'ORBIT_360';
    this.dom.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 双指缩放
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const delta = (this.lastPinchDist - dist) * 0.024;
      this.cameraRig.zoomBy(delta);
      this.lastPinchDist = dist;
      return;
    }

    if (this.mode === 'NONE') {
      // 悬停提示与光标反馈
      this.updateNDC(e.clientX, e.clientY);
      const widgetHit = this.pickWidget();
      if (widgetHit?.widget !== this.hoveredWidget) {
        this.hoveredWidget?.onHover?.(false);
        this.hoveredWidget = widgetHit?.widget ?? null;
        this.hoveredWidget?.onHover?.(true);
      }

      if (this.hoveredWidget) {
        this.dom.style.cursor = this.hoveredWidget.cursor ?? 'pointer';
        this.cb.onWidgetHintChange(this.hoveredWidget.id);
      } else if (this.pickPageEdge()) {
        this.dom.style.cursor = 'pointer';
        this.cb.onWidgetHintChange('page-edge');
      } else {
        this.dom.style.cursor = 'grab';
        this.cb.onWidgetHintChange(null);
      }
      return;
    }

    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) > 6) {
      this.dragMoved = true;
    }

    if (this.mode === 'WIDGET' && this.activeWidget) {
      this.updateNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.ndc, this.cameraRig.camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4);
      const pt = new THREE.Vector3();
      this.raycaster.ray.intersectPlane(plane, pt);
      this.activeWidget.onDragMove?.(dx, dy, pt);
      return;
    }

    if (this.mode === 'PAGE_TURN') {
      const width = Math.max(360, this.dom.clientWidth);
      // 向左拖拽（dx < 0）推进到下一页（progress 增大）；向右拖拽回退
      const deltaProgress = (-dx / (width * 0.42));
      this.turnVelocity = deltaProgress;
      this.state.dragBy(deltaProgress);
      return;
    }

    if (this.mode === 'ORBIT_360') {
      const rotSpeed = 0.0068;
      this.cameraRig.orbitBy(-dx * rotSpeed, -dy * rotSpeed * 0.85);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size > 0) return;

    if (this.mode === 'WIDGET' && this.activeWidget) {
      if (!this.dragMoved) {
        this.activeWidget.onClick?.();
      }
      this.activeWidget.onDragEnd?.();
      this.activeWidget = null;
    } else if (this.mode === 'PAGE_TURN') {
      if (!this.dragMoved) {
        // 轻点书页边缘或封面直接丝滑翻页
        if (this.turnSide === 'right' || this.turnSide === 'cover') {
          this.state.next();
        } else {
          this.state.prev();
        }
      } else {
        this.state.endDrag(this.turnVelocity * 18);
      }
    }

    this.mode = 'NONE';
    this.dom.style.cursor = 'grab';
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.fireFirstInteraction();
    this.cameraRig.zoomBy(e.deltaY * 0.0065);
  };

  dispose(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
  }
}
