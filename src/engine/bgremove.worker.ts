// Background-removal worker: runs the silueta (U²-Net) salient-object model with onnxruntime-web.
// Input: an ImageBitmap. Output: a 320×320 foreground probability mask (0..1).
import * as ort from 'onnxruntime-web/wasm';

const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

// Single-threaded: threads need cross-origin isolation, which the web host doesn't send.
ort.env.wasm.numThreads = 1;

let session: Promise<ort.InferenceSession> | null = null;

export type BgRequest = { id: number; bitmap: ImageBitmap; modelUrl: string };
export type BgResponse =
  | { id: number; type: 'progress'; stage: 'model' | 'run'; frac: number }
  | { id: number; type: 'done'; mask: Float32Array }
  | { id: number; type: 'error'; message: string };

const post = (m: BgResponse, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

async function loadModel(id: number, url: string): Promise<ort.InferenceSession> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Couldn't load the background model (${res.status})`);
  const total = Number(res.headers.get('Content-Length')) || 44_000_000;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    post({ id, type: 'progress', stage: 'model', frac: Math.min(1, got / total) });
  }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) {
    buf.set(c, o);
    o += c.length;
  }
  return ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
}

self.onmessage = async (e: MessageEvent<BgRequest>) => {
  const { id, bitmap, modelUrl } = e.data;
  try {
    if (!session) session = loadModel(id, modelUrl);
    let s: ort.InferenceSession;
    try {
      s = await session;
    } catch (err) {
      session = null;
      throw err;
    }
    post({ id, type: 'progress', stage: 'run', frac: 0 });

    const c = new OffscreenCanvas(SIZE, SIZE);
    const g = c.getContext('2d')!;
    g.drawImage(bitmap, 0, 0, SIZE, SIZE);
    bitmap.close();
    const px = g.getImageData(0, 0, SIZE, SIZE).data;
    let max = 1;
    for (let i = 0; i < px.length; i++) if (i % 4 !== 3 && px[i] > max) max = px[i];
    const n = SIZE * SIZE;
    const input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      for (let ch = 0; ch < 3; ch++) input[ch * n + i] = (px[i * 4 + ch] / max - MEAN[ch]) / STD[ch];
    }
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
    const d = out[s.outputNames[0]].data as Float32Array;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      if (d[i] < lo) lo = d[i];
      if (d[i] > hi) hi = d[i];
    }
    const mask = new Float32Array(n);
    const span = hi - lo || 1;
    for (let i = 0; i < n; i++) mask[i] = (d[i] - lo) / span;
    post({ id, type: 'done', mask }, [mask.buffer]);
  } catch (err) {
    post({ id, type: 'error', message: (err as Error).message || String(err) });
  }
};
