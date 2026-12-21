import type { BgRequest, BgResponse } from './bgremove.worker';

/**
 * On-device background removal for still images. The model (bundled at /models/silueta.onnx,
 * ~44 MB) is loaded once into a worker; nothing leaves the device.
 */
const MODEL_URL = '/models/silueta.onnx';
export const MASK_SIZE = 320;

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (m: Float32Array) => void; reject: (e: Error) => void; onProgress?: (p: BgProgress) => void }>();

export interface BgProgress {
  stage: 'model' | 'run';
  frac: number;
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./bgremove.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<BgResponse>) => {
    const m = e.data;
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') p.onProgress?.({ stage: m.stage, frac: m.frac });
    else {
      pending.delete(m.id);
      if (m.type === 'done') p.resolve(m.mask);
      else p.reject(new Error(m.message));
    }
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'Background removal failed'));
    pending.clear();
    worker = null;
  };
  return worker;
}

/** Foreground probability mask (MASK_SIZE², 0..1) for an image. */
export async function computeMask(img: CanvasImageSource, onProgress?: (p: BgProgress) => void): Promise<Float32Array> {
  const bitmap = await createImageBitmap(img as ImageBitmapSource);
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, bitmap, modelUrl: new URL(MODEL_URL, location.href).href } satisfies BgRequest, [bitmap]);
  });
}

export interface CutoutParams {
  /** 0..100: mask level that counts as background. */
  threshold: number;
  /** 0..100: soft edge width. */
  softness: number;
  /** px: blur of the full-resolution edge. */
  feather: number;
}

export const DEFAULT_CUTOUT: CutoutParams = { threshold: 35, softness: 40, feather: 1 };

/** Composes the cutout: original pixels with the refined mask as alpha. */
export function composeCutout(img: CanvasImageSource, w: number, h: number, mask: Float32Array, p: CutoutParams): HTMLCanvasElement {
  // Refine at mask resolution (cheap), then scale up with bilinear filtering for smooth edges.
  const lo = (p.threshold / 100) * 0.9;
  const hi = Math.min(1, lo + 0.02 + (p.softness / 100) * 0.6);
  const m = new OffscreenCanvas(MASK_SIZE, MASK_SIZE);
  const mg = m.getContext('2d')!;
  const md = mg.createImageData(MASK_SIZE, MASK_SIZE);
  for (let i = 0; i < mask.length; i++) {
    const a = Math.max(0, Math.min(1, (mask[i] - lo) / (hi - lo)));
    md.data[i * 4 + 3] = Math.round(a * a * (3 - 2 * a) * 255);
  }
  mg.putImageData(md, 0, 0);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d')!;
  g.drawImage(img, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  if (p.feather > 0) g.filter = `blur(${p.feather}px)`;
  g.drawImage(m, 0, 0, w, h);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-over';
  return out;
}
