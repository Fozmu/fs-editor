import { useEffect, useState } from 'react';
import { useStore } from './store';
import { getMeta, loadProject, requestPersistence, saveProject, setMeta } from './engine/storage';
import { restoreMedia } from './engine/media';
import { LeftPanel, Rail } from './ui/LeftPanel';
import { Viewer } from './ui/Viewer';
import { Inspector } from './ui/Inspector';
import { Timeline } from './ui/Timeline';
import { Dialogs } from './ui/Dialogs';
import { ContextMenu, MOD, Toasts } from './ui/common';
import { Icon } from './ui/Icon';
import { Logo } from './ui/Logo';
import { shouldShowTour, Tour } from './ui/Tour';
import { shouldShowWhatsNew, WhatsNew } from './ui/WhatsNew';
import { installShortcuts } from './ui/shortcuts';
import { importViaPicker } from './ui/actions';
import { DesktopUI } from './ui/DesktopUI';
import { saveProjectFile } from './ui/projectActions';
import { desktop } from './desktop';
import { CommandPalette } from './ui/CommandPalette';
import { installPrefs, usePrefs } from './ui/prefs';

function usePersistence() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      requestPersistence();
      try {
        const last = await getMeta<string>('lastProject');
        const p = last ? await loadProject(last) : undefined;
        if (p && alive) {
          useStore.getState().loadProject(p);
          await restoreMedia(p.media);
        }
      } catch (e) {
        console.warn('Could not restore project', e);
      }
      if (alive) setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let timer = 0;
    let lastSaved = useStore.getState().project;
    const save = () => {
      const p = useStore.getState().project;
      if (p === lastSaved) return;
      lastSaved = p;
      saveProject(p).catch((e) => useStore.getState().toast('Autosave failed: ' + e.message, 'error'));
      setMeta('lastProject', p.id).catch(() => {});
    };
    setMeta('lastProject', useStore.getState().project.id).catch(() => {});
    saveProject(useStore.getState().project).catch(() => {});
    const unsub = useStore.subscribe((s, prev) => {
      if (s.project === prev.project) return;
      clearTimeout(timer);
      timer = window.setTimeout(save, 600);
    });
    const flush = () => save();
    window.addEventListener('beforeunload', flush);
    return () => {
      unsub();
      window.removeEventListener('beforeunload', flush);
    };
  }, [ready]);
  return ready;
}

function useSplitters() {
  const [sizes, setSizes] = useState(() => {
    try {
      return { left: 300, right: 330, tl: 340, ...JSON.parse(localStorage.getItem('fs-layout') || '{}') };
    } catch {
      return { left: 300, right: 330, tl: 340 };
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('fs-layout', JSON.stringify(sizes));
    } catch {
      /* ignore */
    }
  }, [sizes]);
  const drag = (which: 'left' | 'right' | 'tl') => (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const s0 = sizes[which];
    const move = (ev: PointerEvent) => {
      const v =
        which === 'left' ? s0 + ev.clientX - x0 : which === 'right' ? s0 - (ev.clientX - x0) : s0 - (ev.clientY - y0);
      const lim = which === 'tl' ? [150, window.innerHeight - 220] : [200, window.innerWidth * 0.4];
      setSizes((s: typeof sizes) => ({ ...s, [which]: Math.max(lim[0], Math.min(lim[1], v)) }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { sizes, drag };
}

export default function App() {
  const ready = usePersistence();
  const { sizes, drag } = useSplitters();
  const name = useStore((s) => s.project.name);
  const w = useStore((s) => s.project.width);
  const h = useStore((s) => s.project.height);
  const fps = useStore((s) => s.project.fps);
  const filePath = useStore((s) => s.project.filePath);
  const [dragging, setDragging] = useState(false);

  useEffect(() => installShortcuts(), []);
  useEffect(() => installPrefs(), []);
  const libOpen = usePrefs((s) => s.libOpen);
  const inspOpen = usePrefs((s) => s.inspOpen);
  const labels = usePrefs((s) => s.labels);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);

  useEffect(() => {
    if (!ready) return;
    // First run gets the tour; the announcement waits for the next launch.
    if (shouldShowTour()) useStore.setState({ dialog: 'tour' });
    else if (shouldShowWhatsNew()) useStore.setState({ dialog: 'whatsnew' });
  }, [ready]);

  useEffect(() => {
    // Block the browser from opening files dropped outside drop targets.
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        setDragging(true);
      }
    };
    const end = () => setDragging(false);
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', end);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', end);
      window.removeEventListener('drop', drop);
    };
  }, []);

  useEffect(() => {
    document.title = `${name}${filePath ? ` (${filePath.split(/[\\/]/).pop()})` : ''} — F.S. Editor`;
  }, [name, filePath]);

  if (!ready) return <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--tx2)' }}>Loading F.S. Editor…</div>;

  return (
    <div
      className={'app' + (dragging ? ' dragging' : '') + (libOpen ? '' : ' no-lib') + (inspOpen ? '' : ' no-insp')}
      style={{
        ['--left-w' as string]: (libOpen ? sizes.left : 0) + 'px',
        ['--right-w' as string]: (inspOpen ? sizes.right : 0) + 'px',
        ['--rail-w' as string]: (labels ? 72 : 52) + 'px',
        ['--tl-h' as string]: sizes.tl + 'px',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="topbar">
        <div className="brand" title={`F.S. Editor v${__APP_VERSION__} by Fozmu Studios`}>
          <div className="brand-badge">
            <Logo size={18} />
          </div>
          <span className="brand-name">F.S. Editor</span>
          <span className="app-ver">v{__APP_VERSION__}</span>
        </div>
        <div className="proj-pill">
          <input
            className="proj-name"
            value={name}
            onChange={(e) => useStore.getState().edit((p) => void (p.name = e.target.value), false)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            title="Project name (click to rename)"
          />
          <button className="status" onClick={() => useStore.setState({ dialog: 'settings' })} title="Sequence settings: size and frame rate">
            {w}×{h} · {fps} fps
          </button>
        </div>
        <div className="tb-group">
          <button className="ibtn" disabled={!canUndo} onClick={() => useStore.getState().undo()} title={`Undo (${MOD}+Z)`}>
            <Icon name="undo" />
          </button>
          <button className="ibtn" disabled={!canRedo} onClick={() => useStore.getState().redo()} title={`Redo (${MOD}+Shift+Z)`}>
            <Icon name="redo" />
          </button>
        </div>
        <span className="spacer" />
        <button className="cmd-bar" onClick={() => useStore.setState({ dialog: 'palette', playing: false })} title="Find any action, transition, look or text style">
          <Icon name="search" size={15} />
          <span>Search actions, effects, looks…</span>
          <kbd>{MOD}+P</kbd>
        </button>
        <span className="spacer" />
        <div className="tb-group">
          <button className={'ibtn' + (libOpen ? ' on' : '')} onClick={() => usePrefs.getState().set({ libOpen: !libOpen })} title={`Library panel (${MOD}+B)`}>
            <Icon name="panelL" />
          </button>
          <button className={'ibtn' + (inspOpen ? ' on' : '')} onClick={() => usePrefs.getState().set({ inspOpen: !inspOpen })} title={`Clip settings panel (${MOD}+J)`}>
            <Icon name="panelR" />
          </button>
          <span className="tb-sep" />
          <button className="ibtn" onClick={() => useStore.setState({ dialog: 'prefs' })} title="Appearance & preferences">
            <Icon name="sliders" />
          </button>
          <button className="ibtn" onClick={() => useStore.setState({ dialog: 'shortcuts' })} title="Keyboard shortcuts (?)">
            <Icon name="keyboard" />
          </button>
          <button className="ibtn" onClick={() => useStore.setState({ dialog: 'tour' })} title="Show the tour">
            <Icon name="help" />
          </button>
          <span className="tb-sep" />
          <button className="btn ghost" onClick={() => useStore.setState({ dialog: 'projects' })} title="All projects">
            <Icon name="folder" size={14} /> Projects
          </button>
          {desktop && (
            <button className="btn ghost" onClick={() => saveProjectFile(false)} title={`Save project (${MOD}+S)`}>
              <Icon name="download" size={14} /> Save
            </button>
          )}
          <button className="btn" onClick={importViaPicker} title={`Import media (${MOD}+I)`}>
            <Icon name="upload" size={14} /> Import
          </button>
        </div>
        <button className="btn primary export-btn" onClick={() => useStore.setState({ dialog: 'export', playing: false })} title={`Export (${MOD}+E)`}>
          <Icon name="download" size={14} /> Export
        </button>
      </header>
      <Rail />
      {libOpen && <LeftPanel />}
      {libOpen && <div className="split-v" style={{ gridArea: 'lsplit' }} onPointerDown={drag('left')} />}
      <Viewer />
      {inspOpen && <div className="split-v" style={{ gridArea: 'rsplit' }} onPointerDown={drag('right')} />}
      {inspOpen && <Inspector />}
      <div className="split-h" onPointerDown={drag('tl')} />
      <Timeline />
      <Dialogs />
      <ContextMenu />
      <Toasts />
      <DesktopUI />
      <Tour />
      <WhatsNew />
      <CommandPalette />
    </div>
  );
}
