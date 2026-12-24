import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const AUDIO_EXT_RE = /\.(mp3|m4a|wav|ogg|flac|aac)$/i;

function resolveBgmTrack(): { url: string | null; name: string | null } {
  const audioDir = path.resolve(process.cwd(), 'public/audio');
  if (!fs.existsSync(audioDir)) return { url: null, name: null };
  const files = fs
    .readdirSync(audioDir)
    .filter((f) => AUDIO_EXT_RE.test(f) && !f.startsWith('.') && !/^candle-special\./i.test(f))
    .sort((a, b) => {
      const aIsBgm = /^bgm\./i.test(a) ? 0 : 1;
      const bIsBgm = /^bgm\./i.test(b) ? 0 : 1;
      return aIsBgm - bIsBgm || a.localeCompare(b);
    });
  if (files.length === 0) return { url: null, name: null };
  const chosen = files[0];
  return { url: `audio/${encodeURIComponent(chosen)}`, name: chosen };
}

function autoBgmManifestPlugin(): Plugin {
  return {
    name: 'auto-bgm-manifest',
    configureServer(server) {
      server.middlewares.use('/audio/track.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(resolveBgmTrack()));
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'audio/track.json',
        source: JSON.stringify(resolveBgmTrack()),
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), autoBgmManifestPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
});
