import type { Project } from '../types';
import { useStore } from '../store';
import { desktop } from '../desktop';
import { restoreMedia } from './media';
import { saveProject } from './storage';
import { activeSeqId, activeSeqName, withVideoOpen } from './sequences';

/** Pop-out windows: every window holds the whole project with its own video open. A change is broadcast and the
 * others merge it. Each window stays the authority for the video it has open, so two windows can be edited in turn
 * without overwriting each other. */

const params = new URLSearchParams(location.search);
export const popout = params.get('popout') === '1' ? { project: params.get('project') ?? '', video: params.get('video') ?? '' } : null;

export async function popOutVideo(id: string) {
  const st = useStore.getState();
  const p = st.project;
  const title = id === activeSeqId(p) ? activeSeqName(p) : (p.sequences?.find((s) => s.id === id)?.name ?? 'Video');
  // The new window loads the project from storage, so it has to be up to date there.
  await saveProject(p);
  if (desktop?.popout) return desktop.popout({ project: p.id, video: id, title });
  const url = `${location.pathname}?popout=1&project=${encodeURIComponent(p.id)}&video=${encodeURIComponent(id)}`;
  if (!window.open(url, `fs-${p.id}-${id}`, 'popup,width=1400,height=860')) st.toast('The browser blocked the new window. Allow pop-ups for this page.', 'error');
}

/** `mine` with everything the other window may have changed; null when my open video no longer exists there. */
export function mergeRemote(mine: Project, remote: Project): Project | null {
  const id = activeSeqId(mine);
  if (activeSeqId(remote) === id) return remote;
  if (!remote.sequences?.some((s) => s.id === id)) return null;
  const media = new Set(remote.media.map((m) => m.id));
  return {
    ...withVideoOpen(remote, id),
    width: mine.width,
    height: mine.height,
    fps: mine.fps,
    bg: mine.bg,
    tracks: mine.tracks,
    clips: mine.clips.filter((c) => !c.mediaId || media.has(c.mediaId)),
    markers: mine.markers,
    inPoint: mine.inPoint,
    outPoint: mine.outPoint,
  };
}

function applyRemote(remote: Project) {
  const { project, past, future, gestureBase, selection } = useStore.getState();
  const next = mergeRemote(project, remote);
  if (!next) {
    if (popout) window.close();
    return null;
  }
  // Undo steps get the other window's work too, so undoing here never reverts what was done there.
  const rebase = (l: Project[]) => l.map((p) => mergeRemote(p, remote)).filter((p): p is Project => !!p);
  const ids = new Set(next.clips.map((c) => c.id));
  useStore.setState({
    project: next,
    // Same video open in both windows: the other one's state replaces this one, older steps no longer fit.
    past: activeSeqId(remote) === activeSeqId(project) ? [] : rebase(past),
    future: activeSeqId(remote) === activeSeqId(project) ? [] : rebase(future),
    gestureBase: gestureBase && mergeRemote(gestureBase, remote),
    selection: selection.filter((x) => ids.has(x)),
  });
  restoreMedia(next.media).catch(() => {});
  return next;
}

export function installSync() {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const ch = new BroadcastChannel('fs-project');
  let applied: Project | null = null;
  let timer = 0;
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    ch.postMessage(useStore.getState().project);
  };
  ch.onmessage = (e: MessageEvent<Project>) => {
    if (e.data?.id !== useStore.getState().project.id) return;
    applying = true;
    applied = applyRemote(e.data) ?? applied;
    applying = false;
  };
  let applying = false;
  const unsub = useStore.subscribe((s, prev) => {
    if (s.project === prev.project || applying || s.project === applied || s.project.id !== prev.project.id) return;
    if (!timer) timer = window.setTimeout(flush, 80);
  });
  window.addEventListener('pagehide', flush);
  return () => {
    unsub();
    flush();
    window.removeEventListener('pagehide', flush);
    ch.close();
  };
}
