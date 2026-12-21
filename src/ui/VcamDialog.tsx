import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { applyVirtualCams, DEFAULT_VCAM, SHOTS, type VcamOptions } from '../engine/vcam';
import { Modal, Slider } from './common';
import { Icon } from './Icon';

const KEY = 'fs-vcam-options';

function load(): VcamOptions {
  try {
    return { ...DEFAULT_VCAM, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULT_VCAM;
  }
}

/** Virtual cameras: one shot → a multi-angle edit (punch-ins, side angles, tilts) cut on a rhythm. */
export function VcamDialog({ onClose }: { onClose: () => void }) {
  const allClips = useStore((s) => s.project.clips);
  const selection = useStore((s) => s.selection);
  const clips = useMemo(() => allClips.filter((c) => selection.includes(c.id) && (c.kind === 'video' || c.kind === 'image')), [allClips, selection]);
  const markers = useStore((s) => s.project.markers.length);
  const [o, setO] = useState<VcamOptions>(load);
  const upd = (patch: Partial<VcamOptions>) => setO((x) => ({ ...x, ...patch }));

  const apply = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch {
      /* preference only */
    }
    let angles = 0;
    useStore.getState().edit((p) => {
      for (const c of clips) angles += applyVirtualCams(p, c.id, o);
    });
    useStore.getState().toast(`Virtual cameras: ${angles} angle${angles === 1 ? '' : 's'}`);
    onClose();
  };

  const toggleShot = (id: string) => upd({ shots: o.shots.includes(id) ? o.shots.filter((x) => x !== id) : [...o.shots, id] });

  return (
    <Modal
      title="Virtual Cameras"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={apply} disabled={!clips.length || !o.shots.length}>
            <Icon name="camera" size={14} /> Create angles
          </button>
        </>
      }
    >
      <div className="note">
        Turns one camera into a multi-cam edit: the frame punches in, shifts and tilts on each cut so a single shot doesn't look static. Works on the{' '}
        {clips.length || 'no'} selected clip{clips.length === 1 ? '' : 's'}; undo with {navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}+Z.
      </div>
      <div className="field">
        <span>Angles</span>
        <div className="chip-row">
          {SHOTS.map((s) => (
            <button key={s.id} className={'chip' + (o.shots.includes(s.id) ? ' on' : '')} onClick={() => toggleShot(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Switch angle</span>
        <div className="seg">
          <button className={o.mode === 'interval' ? 'on' : ''} onClick={() => upd({ mode: 'interval' })}>
            Every few sec
          </button>
          <button className={o.mode === 'beats' ? 'on' : ''} onClick={() => upd({ mode: 'beats' })}>
            On the beat
          </button>
          <button className={o.mode === 'markers' ? 'on' : ''} onClick={() => upd({ mode: 'markers' })} disabled={!markers}>
            At markers
          </button>
        </div>
      </div>
      {o.mode !== 'markers' && (
        <div className="field">
          <span>{o.mode === 'beats' ? 'Min. time per angle' : 'Time per angle'}</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 48px', gap: 8, alignItems: 'center' }}>
            <Slider value={o.every} min={0.5} max={10} step={0.5} onChange={(v) => upd({ every: v })} />
            <span className="meta">{o.every}s</span>
          </div>
        </div>
      )}
      <div className="field">
        <span>Order</span>
        <div className="seg">
          <button className={o.order === 'cycle' ? 'on' : ''} onClick={() => upd({ order: 'cycle' })}>
            In order
          </button>
          <button className={o.order === 'random' ? 'on' : ''} onClick={() => upd({ order: 'random' })}>
            Shuffle
          </button>
        </div>
      </div>
      <div className="field">
        <span>Transition</span>
        <div className="seg">
          <button className={o.style === 'cut' ? 'on' : ''} onClick={() => upd({ style: 'cut' })}>
            Hard cut
          </button>
          <button className={o.style === 'smooth' ? 'on' : ''} onClick={() => upd({ style: 'smooth' })}>
            Smooth move
          </button>
        </div>
      </div>
      {o.style === 'cut' && (
        <div className="field">
          <span>Camera motion</span>
          <div className="seg">
            <button className={o.motion === 'none' ? 'on' : ''} onClick={() => upd({ motion: 'none' })}>
              Locked
            </button>
            <button className={o.motion === 'push' ? 'on' : ''} onClick={() => upd({ motion: 'push' })}>
              Slow push-in
            </button>
            <button className={o.motion === 'drift' ? 'on' : ''} onClick={() => upd({ motion: 'drift' })}>
              Handheld drift
            </button>
          </div>
        </div>
      )}
      <div className="field">
        <span>Subject position</span>
        <div className="vcam-focus" title="Click where the subject is in the frame">
          <div
            className="vcam-frame"
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              upd({ focusX: +((e.clientX - r.left) / r.width - 0.5).toFixed(3), focusY: +((e.clientY - r.top) / r.height - 0.5).toFixed(3) });
            }}
          >
            <span className="vcam-dot" style={{ left: `${(o.focusX + 0.5) * 100}%`, top: `${(o.focusY + 0.5) * 100}%` }} />
          </div>
          <span className="meta">Click the subject's spot. Close-ups zoom toward it.</span>
        </div>
      </div>
    </Modal>
  );
}
