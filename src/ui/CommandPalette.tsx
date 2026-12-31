import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { applyLook, COLOR_PRESETS, TEXT_PRESETS, TRANSITIONS } from '../engine/presets';
import { projectDuration } from '../engine/project';
import { desktop } from '../desktop';
import { Icon } from './Icon';
import { addTextPreset, applyToSelection, importViaPicker } from './actions';
import { createProject, openProjectDialog, saveProjectFile } from './projectActions';
import { MOD } from './common';
import { popOutVideo } from '../engine/sync';
import { activeSeqId, newVideo, newVideoFromSelection } from '../engine/sequences';
import { openLib, usePrefs } from './prefs';

interface Cmd {
  id: string;
  label: string;
  group: string;
  icon: string;
  keys?: string;
  /** Extra words that should find this command. */
  words?: string;
  run: () => void;
}

const st = () => useStore.getState();
const prefs = () => usePrefs.getState();

function fitZoom() {
  const el = document.querySelector('.tl-scroll') as HTMLElement | null;
  const d = Math.max(1, projectDuration(st().project));
  st().set({ zoom: Math.min(800, Math.max(1, ((el?.clientWidth ?? 1000) - 40) / d)) });
}

export function toggleFocus() {
  const p = prefs();
  const open = p.libOpen || p.inspOpen;
  p.set({ libOpen: !open, inspOpen: !open });
}

function buildCommands(): Cmd[] {
  const c: Cmd[] = [
    { id: 'import', label: 'Import media…', group: 'File', icon: 'upload', keys: `${MOD}+I`, words: 'add video audio photo file', run: importViaPicker },
    { id: 'export', label: 'Export video…', group: 'File', icon: 'download', keys: `${MOD}+E`, words: 'render mp4 save movie', run: () => st().set({ dialog: 'export', playing: false }) },
    { id: 'new', label: 'New project', group: 'File', icon: 'plus', keys: `${MOD}+N`, run: () => createProject() },
    { id: 'open', label: 'Open project file…', group: 'File', icon: 'folder', keys: `${MOD}+O`, run: openProjectDialog },
    { id: 'projects', label: 'All projects', group: 'File', icon: 'folder', words: 'recent switch', run: () => st().set({ dialog: 'projects' }) },
    ...(desktop
      ? [
          { id: 'save', label: 'Save project', group: 'File', icon: 'download', keys: `${MOD}+S`, run: () => saveProjectFile(false) },
          { id: 'saveas', label: 'Save project as…', group: 'File', icon: 'download', keys: `${MOD}+Shift+S`, run: () => saveProjectFile(true) },
        ]
      : []),
    { id: 'nvsel', label: 'Open selection as a new video', group: 'File', icon: 'film', keys: `${MOD}+Shift+N`, words: 'sequence timeline clip separate window tab', run: newVideoFromSelection },
    { id: 'popout', label: 'Open this video in its own window', group: 'File', icon: 'popout', words: 'pop out separate second monitor', run: () => popOutVideo(activeSeqId(st().project)) },
    { id: 'nv', label: 'New empty video in this project', group: 'File', icon: 'film', words: 'sequence timeline tab', run: () => newVideo() },
    { id: 'seq', label: 'Sequence settings', group: 'File', icon: 'settings', words: 'resolution fps frame rate size vertical 9:16', run: () => st().set({ dialog: 'settings' }) },

    { id: 'play', label: 'Play / pause', group: 'Edit', icon: 'play', keys: 'Space', run: () => st().setPlaying(!st().playing) },
    { id: 'split', label: 'Split at playhead', group: 'Edit', icon: 'split', keys: 'S', words: 'cut razor', run: () => st().splitAtPlayhead() },
    { id: 'del', label: 'Delete selected clips', group: 'Edit', icon: 'trash', keys: 'Del', words: 'remove', run: () => st().deleteSelected() },
    { id: 'gap', label: 'Close gap at the playhead', group: 'Edit', icon: 'ripple', keys: 'E', words: 'empty space blank fill ripple', run: () => st().closeGapAtPlayhead() },
    { id: 'rdel', label: 'Ripple delete (close the gap)', group: 'Edit', icon: 'ripple', keys: 'Shift+Del', run: () => st().deleteSelected(true) },
    { id: 'dup', label: 'Duplicate selected clips', group: 'Edit', icon: 'copy', keys: `${MOD}+D`, run: () => st().duplicate() },
    { id: 'copy', label: 'Copy', group: 'Edit', icon: 'copy', keys: `${MOD}+C`, run: () => st().copy() },
    { id: 'paste', label: 'Paste', group: 'Edit', icon: 'copy', keys: `${MOD}+V`, run: () => st().paste() },
    { id: 'undo', label: 'Undo', group: 'Edit', icon: 'undo', keys: `${MOD}+Z`, run: () => st().undo() },
    { id: 'redo', label: 'Redo', group: 'Edit', icon: 'redo', keys: `${MOD}+Shift+Z`, run: () => st().redo() },
    { id: 'all', label: 'Select all clips', group: 'Edit', icon: 'cursor', keys: `${MOD}+A`, run: () => st().selectAll() },
    { id: 'marker', label: 'Add marker', group: 'Edit', icon: 'marker', keys: 'M', run: () => st().addMarker() },
    { id: 'title', label: 'Add a title', group: 'Edit', icon: 'text', keys: 'T', words: 'text caption', run: () => addTextPreset(TEXT_PRESETS[0]) },
    { id: 'vtrack', label: 'Add video track', group: 'Edit', icon: 'plus', run: () => st().addTrack('video') },
    { id: 'atrack', label: 'Add audio track', group: 'Edit', icon: 'plus', run: () => st().addTrack('audio') },
    { id: 'snap', label: 'Toggle snapping', group: 'Edit', icon: 'magnet', keys: 'N', run: () => st().set({ snapping: !st().snapping }) },
    { id: 'fit', label: 'Zoom timeline to fit', group: 'Edit', icon: 'fit', keys: '\\', run: fitZoom },
    { id: 'tsel', label: 'Selection tool', group: 'Edit', icon: 'cursor', keys: 'V', run: () => st().set({ tool: 'select' }) },
    { id: 'traz', label: 'Razor tool', group: 'Edit', icon: 'razor', keys: 'C', run: () => st().set({ tool: 'razor' }) },
    { id: 'trip', label: 'Ripple edit tool', group: 'Edit', icon: 'ripple', keys: 'B', run: () => st().set({ tool: 'ripple' }) },
    { id: 'tslip', label: 'Slip tool', group: 'Edit', icon: 'split', keys: 'Y', run: () => st().set({ tool: 'slip' }) },

    { id: 'lib', label: 'Show / hide library', group: 'View', icon: 'stackTop', keys: `${MOD}+B`, run: () => prefs().set({ libOpen: !prefs().libOpen }) },
    { id: 'insp', label: 'Show / hide clip settings', group: 'View', icon: 'stackBottom', keys: `${MOD}+J`, run: () => prefs().set({ inspOpen: !prefs().inspOpen }) },
    { id: 'focus', label: 'Focus mode (hide side panels)', group: 'View', icon: 'fit', keys: 'F', words: 'zen fullscreen distraction', run: toggleFocus },
    { id: 'pmedia', label: 'Go to Media', group: 'View', icon: 'film', run: () => openLib('media') },
    { id: 'ptext', label: 'Go to Text', group: 'View', icon: 'text', run: () => openLib('text') },
    { id: 'ptrans', label: 'Go to Transitions', group: 'View', icon: 'transition', run: () => openLib('transitions') },
    { id: 'plooks', label: 'Go to Looks', group: 'View', icon: 'palette', run: () => openLib('looks') },
    { id: 'pfx', label: 'Go to Effects', group: 'View', icon: 'wand', run: () => openLib('effects') },
    { id: 'prefs', label: 'Appearance & preferences', group: 'View', icon: 'sliders', words: 'theme light dark color accent size zoom compact', run: () => st().set({ dialog: 'prefs' }) },

    { id: 'keys', label: 'Keyboard shortcuts', group: 'Help', icon: 'keyboard', keys: '?', run: () => st().set({ dialog: 'shortcuts' }) },
    { id: 'tour', label: 'Show the tour', group: 'Help', icon: 'sparkle', words: 'tutorial help', run: () => st().set({ dialog: 'tour' }) },
    { id: 'whatsnew', label: `What's new in ${__APP_VERSION__}`, group: 'Help', icon: 'sparkle', run: () => st().set({ dialog: 'whatsnew' }) },
  ];
  for (const t of TRANSITIONS) {
    if (t.type === 'none') continue;
    c.push({
      id: 'tr-' + t.type,
      label: `Transition: ${t.name}`,
      group: 'Apply to selection',
      icon: 'transition',
      run: () =>
        applyToSelection((cl) => {
          if (t.textOnly && cl.kind !== 'text') return;
          cl.transIn = { type: t.type, dur: cl.transIn.dur || 0.5 };
          cl.transOut = { type: t.type === 'crossDissolve' ? 'fade' : t.type, dur: cl.transOut.dur || 0.5 };
        }, `${t.name} transition`),
    });
  }
  for (const pr of COLOR_PRESETS)
    c.push({ id: 'lk-' + pr.name, label: `Look: ${pr.name}`, group: 'Apply to selection', icon: 'palette', words: pr.cat, run: () => applyToSelection((cl) => applyLook(cl, pr), `look "${pr.name}"`) });
  for (const pr of TEXT_PRESETS) c.push({ id: 'tx-' + pr.name, label: `Add text: ${pr.name}`, group: 'Text', icon: 'text', run: () => addTextPreset(pr) });
  return c;
}

function score(cmd: Cmd, q: string) {
  if (!q) return 1;
  const hay = (cmd.label + ' ' + (cmd.words ?? '') + ' ' + cmd.group).toLowerCase();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((w) => hay.includes(w))) return 0;
  const l = cmd.label.toLowerCase();
  return (l.startsWith(words[0]) ? 4 : 0) + (l.includes(q.toLowerCase()) ? 2 : 0) + 1;
}

export function CommandPalette() {
  const open = useStore((s) => s.dialog === 'palette');
  if (!open) return null;
  return <Palette />;
}

function Palette() {
  const all = useMemo(buildCommands, []);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const list = useMemo(() => {
    const scored = all.map((c) => [c, score(c, q)] as const).filter(([, s]) => s > 0);
    // Without a query, keep the long apply-to lists out of the way.
    const shown = q ? scored.sort((a, b) => b[1] - a[1]) : scored.filter(([c]) => c.group !== 'Apply to selection' && c.group !== 'Text');
    return shown.slice(0, 60).map(([c]) => c);
  }, [all, q]);
  const close = () => useStore.setState({ dialog: null });
  const run = (c: Cmd | undefined) => {
    if (!c) return;
    close();
    // Let the palette unmount before commands that open another dialog.
    setTimeout(c.run, 0);
  };

  useEffect(() => setI(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.cp-item.on')?.scrollIntoView({ block: 'nearest' });
  }, [i]);

  return (
    <div className="modal-bg cp-bg" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="cp" role="dialog" aria-label="Search actions">
        <div className="cp-input">
          <Icon name="search" size={18} />
          <input
            autoFocus
            placeholder="What do you want to do?  Try “split”, “fade”, “vertical”, “export”…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') close();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setI((x) => Math.min(list.length - 1, x + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setI((x) => Math.max(0, x - 1));
              } else if (e.key === 'Enter') run(list[i]);
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="cp-list" ref={listRef}>
          {list.length === 0 && <div className="cp-empty">No matching action.</div>}
          {list.map((c, n) => (
            <div key={c.id}>
              {(n === 0 || list[n - 1].group !== c.group) && !q && <div className="cp-group">{c.group}</div>}
              <button className={'cp-item' + (n === i ? ' on' : '')} onMouseMove={() => setI(n)} onClick={() => run(c)}>
                <Icon name={c.icon} size={15} />
                <span className="cp-label">{c.label}</span>
                {q && <span className="cp-tag">{c.group}</span>}
                {c.keys && <kbd>{c.keys}</kbd>}
              </button>
            </div>
          ))}
        </div>
        <div className="cp-foot">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> choose
          </span>
          <span>
            <kbd>Enter</kbd> run
          </span>
          <span className="spacer" />
          <span>
            Open any time with <kbd>{MOD}+P</kbd> or <kbd>/</kbd>
          </span>
        </div>
      </div>
    </div>
  );
}
