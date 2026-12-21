import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { getEntry } from '../engine/media';
import { composeCutout, computeMask, DEFAULT_CUTOUT, type BgProgress, type CutoutParams } from '../engine/bgremove';
import { importFiles } from './actions';
import { Modal, Slider } from './common';
import { Icon } from './Icon';

/** Remove-background dialog: runs the on-device model once, then lets the user tune edges live. */
export function BgRemoveDialog({ onClose }: { onClose: () => void }) {
  const target = useStore((s) => s.bgTarget);
  const media = useStore((s) => s.project.media.find((m) => m.id === target?.mediaId));
  const [mask, setMask] = useState<Float32Array | null>(null);
  const [prog, setProg] = useState<BgProgress | null>({ stage: 'model', frac: 0 });
  const [err, setErr] = useState<string | null>(null);
  const [p, setP] = useState<CutoutParams>(DEFAULT_CUTOUT);
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const img = getEntry(target?.mediaId)?.image;

  useEffect(() => {
    if (!img) return;
    let alive = true;
    computeMask(img, (pr) => alive && setProg(pr))
      .then((m) => alive && (setMask(m), setProg(null)))
      .catch((e) => alive && setErr((e as Error).message));
    return () => {
      alive = false;
    };
  }, [img]);

  // Live preview at a reduced size; the full-resolution cutout is only built on Apply.
  useEffect(() => {
    const c = preview.current;
    if (!c || !img || !media) return;
    const s = Math.min(1, 720 / Math.max(media.width, media.height));
    const w = Math.max(1, Math.round(media.width * s));
    const h = Math.max(1, Math.round(media.height * s));
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    if (!mask || showOriginal) g.drawImage(img, 0, 0, w, h);
    else g.drawImage(composeCutout(img, w, h, mask, { ...p, feather: p.feather * s }), 0, 0);
  }, [mask, p, showOriginal, img, media]);

  if (!target || !media) return null;
  if (!img)
    return (
      <Modal title="Remove Background" onClose={onClose}>
        <div className="note">This image isn't loaded (offline media). Relink it first.</div>
      </Modal>
    );

  const apply = async () => {
    if (!mask) return;
    setBusy(true);
    try {
      const canvas = composeCutout(img, media.width, media.height, mask, p);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) throw new Error('Could not encode the cutout');
      const name = media.name.replace(/\.[^.]+$/, '') + ' (no bg).png';
      const [item] = await importFiles([new File([blob], name, { type: 'image/png' })]);
      if (!item) throw new Error('Import of the cutout failed');
      if (target.clipId) {
        useStore.getState().updateClip(target.clipId, (c) => {
          c.origMediaId ??= c.mediaId;
          c.mediaId = item.id;
          c.name = name;
        });
      }
      useStore.getState().toast(target.clipId ? 'Background removed' : `Added “${name}” to Project Media`);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof CutoutParams) => (v: number) => setP((x) => ({ ...x, [k]: v }));

  return (
    <Modal
      title="Remove Background"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!mask || busy} onClick={apply}>
            <Icon name="wand" size={14} /> {busy ? 'Applying…' : target.clipId ? 'Apply to clip' : 'Save cutout'}
          </button>
        </>
      }
    >
      <div className="bg-preview checker">
        <canvas ref={preview} />
        {prog && (
          <div className="bg-overlay">
            <div>{prog.stage === 'model' ? 'Loading background model (one time)…' : 'Finding the subject…'}</div>
            <div className="progress" style={{ width: 220 }}>
              <div style={{ width: `${((prog.stage === 'model' ? prog.frac : 1) * 100).toFixed(0)}%` }} />
            </div>
          </div>
        )}
      </div>
      {err && <div style={{ color: 'var(--danger)' }}>{err}</div>}
      <div className="field">
        <span>Threshold</span>
        <Slider value={p.threshold} min={0} max={100} step={1} onChange={set('threshold')} />
      </div>
      <div className="field">
        <span>Edge softness</span>
        <Slider value={p.softness} min={0} max={100} step={1} onChange={set('softness')} />
      </div>
      <div className="field">
        <span>Feather</span>
        <Slider value={p.feather} min={0} max={20} step={0.5} onChange={set('feather')} />
      </div>
      <label className="check">
        <input type="checkbox" checked={showOriginal} onChange={(e) => setShowOriginal(e.target.checked)} /> Show original
      </label>
      <div className="note">Runs on this device. The original stays in Project Media; the cutout is saved as a new PNG.</div>
    </Modal>
  );
}
