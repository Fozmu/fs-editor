import { useEffect, useRef, useState } from 'react';
import { pipProps, useStore } from '../store';
import { getEntry, relinkMedia, useMediaVersion, forgetMedia } from '../engine/media';
import { formatShort } from '../engine/project';
import { applyLook, LOOK_CATEGORIES, COLOR_PRESETS, TEXT_PRESETS, TRANSITION_CATEGORIES, TRANSITIONS } from '../engine/presets';
import { deleteMediaBlob } from '../engine/storage';
import type { MediaItem, TransitionType } from '../types';
import { Icon } from './Icon';
import { addTextPreset, applyToSelection, importFiles, importViaPicker, pickFiles } from './actions';
import { fmtBytes, useMenu } from './common';
import { openLib, usePrefs, type LibTab } from './prefs';

const PAGES: { id: LibTab; label: string; icon: string; hint: string }[] = [
  { id: 'media', label: 'Media', icon: 'film', hint: 'Your videos, music and photos' },
  { id: 'text', label: 'Text', icon: 'text', hint: 'Titles, captions and color mattes' },
  { id: 'transitions', label: 'Transitions', icon: 'transition', hint: 'Select clips, then click to apply' },
  { id: 'looks', label: 'Looks', icon: 'palette', hint: 'One-click color for the selected clips' },
  { id: 'effects', label: 'Effects', icon: 'wand', hint: 'Quick effects for the selected clips' },
];

/** The vertical icon rail on the far left: one click switches the library page. */
export function Rail() {
  const tab = usePrefs((s) => s.libTab);
  const open = usePrefs((s) => s.libOpen);
  const labels = usePrefs((s) => s.labels);
  return (
    <nav className={'rail' + (labels ? ' labels' : '')} aria-label="Library">
      {PAGES.map((p) => (
        <button
          key={p.id}
          className={'rail-btn' + (open && tab === p.id ? ' on' : '')}
          title={`${p.label} — ${p.hint}`}
          onClick={() => openLib(p.id, true)}
        >
          <Icon name={p.icon} size={20} />
          {labels && <span>{p.label}</span>}
        </button>
      ))}
    </nav>
  );
}

export function LeftPanel() {
  const tab = usePrefs((s) => s.libTab);
  const page = PAGES.find((p) => p.id === tab) ?? PAGES[0];
  const [q, setQ] = useState('');
  useEffect(() => setQ(''), [tab]);
  return (
    <div className="panel left">
      <div className="panel-head">
        <div className="panel-title">
          <b>{page.label}</b>
          <small>{page.hint}</small>
        </div>
        <button className="ibtn sm" title="Hide panel" onClick={() => usePrefs.getState().set({ libOpen: false })}>
          <Icon name="close" size={12} />
        </button>
      </div>
      {tab !== 'media' && (
        <div className="panel-search">
          <Icon name="search" size={14} />
          <input placeholder={`Search ${page.label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          {q && (
            <button className="ibtn sm" onClick={() => setQ('')} title="Clear">
              <Icon name="close" size={12} />
            </button>
          )}
        </div>
      )}
      <div className="panel-body">
        {tab === 'media' && <MediaBin />}
        {tab === 'text' && <Titles q={q} />}
        {tab === 'transitions' && <Transitions q={q} />}
        {tab === 'looks' && <Looks q={q} />}
        {tab === 'effects' && <QuickEffects q={q} />}
      </div>
    </div>
  );
}

const match = (q: string, ...s: string[]) => !q || s.some((x) => x.toLowerCase().includes(q.trim().toLowerCase()));

function Empty({ q }: { q: string }) {
  return <div className="lib-empty">Nothing matches “{q}”.</div>;
}

function MediaThumb({ m }: { m: MediaItem }) {
  useMediaVersion((s) => s.v);
  const ref = useRef<HTMLCanvasElement>(null);
  const thumbs = getEntry(m.id)?.thumbs;
  useEffect(() => {
    const c = ref.current;
    if (!c || !thumbs?.length) return;
    const bmp = thumbs[Math.floor(thumbs.length / 3)];
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')!.drawImage(bmp, 0, 0);
  }, [thumbs]);
  if (m.kind === 'audio') return <Waveicon m={m} />;
  if (!thumbs?.length) return <Icon name={m.kind === 'image' ? 'image' : 'film'} size={26} />;
  return <canvas ref={ref} />;
}

function Waveicon({ m }: { m: MediaItem }) {
  useMediaVersion((s) => s.v);
  const ref = useRef<HTMLCanvasElement>(null);
  const e = getEntry(m.id);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = 240;
    c.height = 135;
    const g = c.getContext('2d')!;
    g.fillStyle = '#123227';
    g.fillRect(0, 0, 240, 135);
    if (!e?.peaks) return;
    g.fillStyle = '#4fd1a1';
    const n = e.peaks.length;
    for (let x = 0; x < 240; x++) {
      const a = Math.floor((x / 240) * n);
      const b = Math.max(a + 1, Math.floor(((x + 1) / 240) * n));
      let mx = 0;
      for (let i = a; i < b; i++) mx = Math.max(mx, e.peaks[i]);
      const h = Math.max(1, mx * 120);
      g.fillRect(x, 67 - h / 2, 1, h);
    }
  }, [e?.peaks]);
  return <canvas ref={ref} />;
}

function MediaBin() {
  const media = useStore((s) => s.project.media);
  const selected = useStore((s) => s.selectedMedia);
  const offline = useMediaVersion((s) => s.offline);
  const [q, setQ] = useState('');
  const [over, setOver] = useState(false);
  const [filter, setFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const pipMedia = media.find((m) => m.id === selected && m.kind !== 'audio');
  const list = media.filter((m) => (filter === 'all' || m.kind === filter) && m.name.toLowerCase().includes(q.toLowerCase()));

  const menu = (e: React.MouseEvent, m: MediaItem) => {
    e.preventDefault();
    useStore.setState({ selectedMedia: m.id });
    useMenu.getState().open(e.clientX, e.clientY, [
      { label: 'Insert at playhead', icon: 'plus', action: () => useStore.getState().insertMedia(m.id) },
      ...(m.kind === 'image'
        ? [{ label: 'Remove background…', icon: 'wand', action: () => useStore.setState({ dialog: 'bgremove', bgTarget: { mediaId: m.id } }) }]
        : []),
      ...(m.kind !== 'audio' ? [{ label: 'Add as Picture in Picture', icon: 'pip', action: () => useStore.getState().insertPip(m.id) }] : []),
      {
        label: 'Relink / replace file…',
        icon: 'folder',
        action: async () => {
          const [f] = await pickFiles(m.kind + '/*', false);
          if (f) await relinkMedia(m, f);
        },
      },
      { sep: true },
      {
        label: 'Remove from project',
        icon: 'trash',
        danger: true,
        action: () => {
          const p = useStore.getState().project;
          const used = [p, ...(p.sequences ?? [])].flatMap((v) => v.clips).filter((c) => c.mediaId === m.id).length;
          if (used && !confirm(`"${m.name}" is used by ${used} clip(s) in this project. Remove them too?`)) return;
          useStore.getState().removeMedia(m.id);
          forgetMedia(m.id);
          deleteMediaBlob(m.id).catch(() => {});
        },
      },
    ]);
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        importFiles(Array.from(e.dataTransfer.files));
      }}
      style={{ minHeight: '100%' }}
    >
      <div className="bin-tools">
        <button className="btn primary sm" onClick={importViaPicker}>
          <Icon name="upload" size={14} /> Import
        </button>
        <button
          className="btn sm"
          disabled={!pipMedia}
          title={pipMedia ? `Add "${pipMedia.name}" as picture-in-picture over the video at the playhead` : 'Select a video or image to add it as picture-in-picture'}
          onClick={() => pipMedia && useStore.getState().insertPip(pipMedia.id)}
        >
          <Icon name="pip" size={14} /> PiP
        </button>
        <input className="search" placeholder="Search media…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </div>
      <div style={{ padding: '0 8px 8px' }}>
        <div className="seg">
          {(['all', 'video', 'audio', 'image'] as const).map((f) => (
            <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
              {f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>
      {media.length === 0 ? (
        <div className={'dropzone' + (over ? ' over' : '')} role="button" onClick={importViaPicker}>
          <Icon name="upload" size={28} />
          <div>
            <b>Drop video, audio or images here</b>
          </div>
          <div>or click Import. Files stay on this device.</div>
        </div>
      ) : (
        <div className="bin-grid">
          {list.map((m) => (
            <div
              key={m.id}
              className={'bin-item' + (selected === m.id ? ' sel' : '') + (offline[m.id] ? ' offline' : '')}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-fs-media', m.id);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => useStore.setState({ selectedMedia: m.id })}
              onDoubleClick={() => useStore.getState().insertMedia(m.id)}
              onContextMenu={(e) => menu(e, m)}
              title={`${m.name}\n${m.kind}${m.width ? ` · ${m.width}×${m.height}` : ''}${m.duration ? ` · ${formatShort(m.duration)}` : ''} · ${fmtBytes(m.size)}${offline[m.id] ? '\nOFFLINE — right-click to relink' : ''}\nDouble-click or drag to timeline`}
            >
              <div className="bin-thumb">
                <MediaThumb m={m} />
                <span className="bin-kind">
                  <Icon name={m.kind === 'video' ? 'film' : m.kind === 'audio' ? 'music' : 'image'} size={11} />
                </span>
                {m.duration > 0 && <span className="bin-dur">{formatShort(m.duration)}</span>}
              </div>
              <div className="bin-name">{m.name}</div>
            </div>
          ))}
        </div>
      )}
      {media.length > 0 && over && <div className="dropzone over">Drop to import</div>}
    </div>
  );
}

function Titles({ q }: { q: string }) {
  const list = TEXT_PRESETS.map((pr, i) => [pr, i] as const).filter(([pr]) => match(q, pr.name));
  const gens = match(q, 'color matte', 'adjustment layer', 'black video', 'generators');
  if (!list.length && !gens) return <Empty q={q} />;
  return (
    <div className="lib-section">
      {list.length > 0 && <h4>Text styles · click or drag to the timeline</h4>}
      <div className="lib-grid">
        {list.map(([pr, i]) => (
          <button
            key={pr.name}
            className="lib-item"
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/x-fs-text', String(i))}
            onClick={() => addTextPreset(pr)}
          >
            <div
              className="lib-swatch"
              style={{
                background: pr.style.boxEnabled ? pr.style.boxColor : '#0b0c0e',
                fontFamily: `"${pr.style.font ?? 'Inter'}"`,
                fontWeight: pr.style.weight ?? 800,
                fontStyle: pr.style.italic ? 'italic' : undefined,
                color: pr.style.color && pr.style.color !== 'rgba(0,0,0,0)' ? pr.style.color : '#fff',
                WebkitTextStroke: pr.style.strokeWidth ? `1px ${pr.style.strokeColor}` : undefined,
                textShadow: pr.style.shadowBlur ? `0 0 8px ${pr.style.shadowColor}` : undefined,
                fontSize: 13,
              }}
            >
              Aa
            </div>
            {pr.name}
          </button>
        ))}
      </div>
      {gens && <h4 style={{ marginTop: 16 }}>Backgrounds &amp; layers</h4>}
      {gens && <div className="lib-grid">
        <button className="lib-item" draggable onDragStart={(e) => e.dataTransfer.setData('application/x-fs-gen', 'solid')} onClick={() => useStore.getState().addGenerated('solid')}>
          <div className="lib-swatch" style={{ background: '#13d47c' }} />
          Color Matte
        </button>
        <button className="lib-item" draggable onDragStart={(e) => e.dataTransfer.setData('application/x-fs-gen', 'adjust')} onClick={() => useStore.getState().addGenerated('adjust')}>
          <div className="lib-swatch" style={{ background: 'linear-gradient(90deg,#333,#888)' }}>
            <Icon name="adjust" />
          </div>
          Adjustment Layer
        </button>
        <button
          className="lib-item"
          onClick={() => useStore.getState().addGenerated('solid', { name: 'Black Video', color: '#000000' })}
        >
          <div className="lib-swatch" style={{ background: '#000', border: '1px solid #333' }} />
          Black Video
        </button>
      </div>}
    </div>
  );
}

function useApplyTrans() {
  return (type: TransitionType, where: 'in' | 'out' | 'both', textOnly = false) =>
    applyToSelection((c) => {
      if (textOnly && c.kind !== 'text') return;
      if (where !== 'out') c.transIn = { type, dur: c.transIn.dur || 0.5 };
      if (where !== 'in') c.transOut = { type: type === 'crossDissolve' ? 'fade' : type, dur: c.transOut.dur || 0.5 };
    }, `${type} transition`);
}

function Transitions({ q }: { q: string }) {
  const applyTrans = useApplyTrans();
  const [where, setWhere] = useState<'both' | 'in' | 'out'>('both');
  const cats = TRANSITION_CATEGORIES.map((cat) => [cat, TRANSITIONS.filter((t) => t.cat === cat && t.type !== 'none' && match(q, t.name, cat))] as const).filter(
    ([, l]) => l.length,
  );
  return (
    <div className="lib-section">
      <div className="seg" style={{ marginBottom: 10 }} title="Where the transition goes on the selected clips">
        {(
          [
            ['both', 'In & out'],
            ['in', 'Start only'],
            ['out', 'End only'],
          ] as const
        ).map(([w, l]) => (
          <button key={w} className={where === w ? 'on' : ''} onClick={() => setWhere(w)}>
            {l}
          </button>
        ))}
      </div>
      {!cats.length && <Empty q={q} />}
      {cats.map(([cat, list]) => (
        <div key={cat}>
          <div className="lib-cat">{cat === 'Text' ? 'Text animations' : cat}</div>
          <div className="lib-grid">
            {list.map((t) => (
              <button
                key={t.type}
                className="lib-item"
                title={(t.textOnly ? 'Text clips only. ' : '') + 'Hover to preview, click to apply'}
                onClick={(e) => applyTrans(t.type, e.shiftKey ? 'in' : e.altKey ? 'out' : where, t.textOnly)}
              >
                <div className="lib-swatch trans-swatch">
                  <span className={'trans-demo t-' + t.type}>{cat === 'Text' ? 'Aa' : ''}</span>
                </div>
                {t.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Looks({ q }: { q: string }) {
  const cats = LOOK_CATEGORIES.map((cat) => [cat, COLOR_PRESETS.filter((pr) => pr.cat === cat && match(q, pr.name, cat))] as const).filter(([, l]) => l.length);
  return (
    <div className="lib-section">
      {!cats.length && <Empty q={q} />}
      {cats.map(([cat, list]) => (
        <div key={cat}>
          <div className="lib-cat">{cat}</div>
          <div className="lib-grid">
            {list.map((pr) => (
              <button key={pr.name} className="lib-item" onClick={() => applyToSelection((c) => applyLook(c, pr), `look "${pr.name}"`)}>
                <div className="lib-swatch" style={{ background: pr.swatch }} />
                {pr.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function QuickEffects({ q }: { q: string }) {
  const list = [
    { n: 'Gaussian Blur', p: { blur: 12 } },
    { n: 'Vignette', p: { vignette: 55 } },
    { n: 'Drop Shadow', p: { shadow: 30 } },
    { n: 'Rounded', p: { radius: 48 } },
    { n: 'Picture in Picture', pip: true },
    { n: 'Ken Burns', kb: true },
  ].filter((fx) => match(q, fx.n));
  if (!list.length) return <Empty q={q} />;
  return (
    <div className="lib-section">
      <h4>Click to add to the selected clips</h4>
      <div className="lib-grid">
        {list.map((fx) => (
        <button
          key={fx.n}
          className="lib-item"
          onClick={() =>
            applyToSelection((c) => {
              if (fx.kb) {
                c.keys.scale = [
                  { t: 0, v: 100, ease: 'linear' },
                  { t: c.dur, v: 118, ease: 'linear' },
                ];
                c.keys.x = [
                  { t: 0, v: -30, ease: 'linear' },
                  { t: c.dur, v: 30, ease: 'linear' },
                ];
              } else if (fx.pip) {
                Object.assign(c.props, pipProps(useStore.getState().project, c, 'tr', 35), { radius: 24, border: 6, shadow: 20 });
                c.borderColor ??= '#ffffff';
              } else Object.assign(c.props, fx.p);
            }, fx.n)
          }
        >
          <div className="lib-swatch" style={{ background: 'var(--bg3)' }}>
            <Icon name="wand" size={14} />
          </div>
          {fx.n}
        </button>
        ))}
      </div>
    </div>
  );
}
