import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';

const CHUNK_SIZE = 30;

type FrameTuple = [number, number, number];
type VariantBundle = {
  baseUrl: string;
  manifestJson: string;
  chunks: Map<string, Buffer>;
};

function packVariant(publicFlowDir: string, baseUrl: string): VariantBundle {
  const manifestPath = path.join(publicFlowDir, 'manifest.json');
  const framesDir = path.join(publicFlowDir, 'frames');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
    frameCount: number;
    [key: string]: unknown;
  };
  const files: string[] = [];
  const frames: FrameTuple[] = [];
  const chunks = new Map<string, Buffer>();

  for (let start = 0; start < manifest.frameCount; start += CHUNK_SIZE) {
    const chunkIndex = files.length;
    const parts: Buffer[] = [];
    let offset = 0;
    const end = Math.min(manifest.frameCount, start + CHUNK_SIZE);
    for (let index = start; index < end; index++) {
      const framePath = path.join(framesDir, `frame_${String(index).padStart(4, '0')}.webp`);
      const buf = fs.readFileSync(framePath);
      frames.push([chunkIndex, offset, buf.length]);
      parts.push(buf);
      offset += buf.length;
    }
    const merged = Buffer.concat(parts, offset);
    const hash = createHash('sha256').update(merged).digest('hex').slice(0, 8);
    const filename = `chunk_${String(chunkIndex).padStart(2, '0')}.${hash}.bin`;
    files.push(filename);
    chunks.set(filename, merged);
  }

  const packedManifest = {
    ...manifest,
    chunks: { files, frames },
  };
  return {
    baseUrl,
    manifestJson: JSON.stringify(packedManifest),
    chunks,
  };
}

function flowChunksPlugin(): Plugin {
  let config: ResolvedConfig;
  let cachedBundles: VariantBundle[] | null = null;

  const getBundles = () => {
    if (!cachedBundles) {
      const publicDir = config.publicDir;
      cachedBundles = [
        packVariant(path.join(publicDir, 'flow'), '/flow'),
        packVariant(path.join(publicDir, 'flow', 'desktop'), '/flow/desktop'),
      ];
    }
    return cachedBundles;
  };

  return {
    name: 'flow-chunks',
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        if (!url) return next();
        for (const bundle of getBundles()) {
          if (url === `${bundle.baseUrl}/manifest.json`) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(bundle.manifestJson);
            return;
          }
          const prefix = `${bundle.baseUrl}/chunks/`;
          if (url.startsWith(prefix)) {
            const name = url.slice(prefix.length);
            const data = bundle.chunks.get(name);
            if (data) {
              res.setHeader('Content-Type', 'application/octet-stream');
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
              res.end(data);
              return;
            }
          }
        }
        next();
      });
    },
    closeBundle() {
      if (config.command !== 'build') return;
      const outDir = path.resolve(config.root, config.build.outDir);
      for (const bundle of getBundles()) {
        const targetRoot = path.join(outDir, bundle.baseUrl.replace(/^\//, ''));
        const chunksDir = path.join(targetRoot, 'chunks');
        fs.mkdirSync(chunksDir, { recursive: true });
        for (const [name, data] of bundle.chunks) {
          fs.writeFileSync(path.join(chunksDir, name), data);
        }
        fs.writeFileSync(path.join(targetRoot, 'manifest.json'), bundle.manifestJson, 'utf-8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), flowChunksPlugin()],
});
