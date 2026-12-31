import { produce } from 'immer';
import type { Project, Sequence } from '../types';
import { useStore } from '../store';
import { clone, uid } from './project';

/** Several videos per project: the open video's timeline lives in the Project's top-level fields,
 * the rest are parked in project.sequences. Switching swaps them; media is shared by all. */

export const MAIN_NAME = 'Main video';

export function activeSeqId(p: Project) {
  return p.seqId ?? 'main';
}

export function activeSeqName(p: Project) {
  return p.seqName ?? MAIN_NAME;
}

/** All videos of the project in tab order, with the open one in its place. */
export function listVideos(p: Project): { id: string; name: string; open: boolean; clips: number }[] {
  const cur = { id: activeSeqId(p), name: activeSeqName(p), open: true, clips: p.clips.length };
  const others = (p.sequences ?? []).map((s) => ({ id: s.id, name: s.name, open: false, clips: s.clips.length }));
  // Keep a stable order: the open video sits where it was parked from (seqIndex), default first.
  const at = Math.min(p.seqIndex ?? 0, others.length);
  return [...others.slice(0, at), cur, ...others.slice(at)];
}

function snapshot(p: Project): Sequence {
  return {
    id: activeSeqId(p),
    name: activeSeqName(p),
    width: p.width,
    height: p.height,
    fps: p.fps,
    bg: p.bg,
    tracks: p.tracks,
    clips: p.clips,
    markers: p.markers,
    inPoint: p.inPoint,
    outPoint: p.outPoint,
  };
}

function mount(p: Project, s: Sequence) {
  p.seqId = s.id;
  p.seqName = s.name;
  p.width = s.width;
  p.height = s.height;
  p.fps = s.fps;
  p.bg = s.bg;
  p.tracks = s.tracks;
  p.clips = s.clips;
  p.markers = s.markers;
  p.inPoint = s.inPoint;
  p.outPoint = s.outPoint;
}

/** Parks the open video and opens `s` in its place (inside an edit). */
function swapIn(p: Project, s: Sequence, insertAt?: number) {
  const parked = snapshot(p);
  const order = listVideos(p).map((v) => v.id);
  if (!order.includes(s.id)) order.splice(insertAt ?? order.length, 0, s.id);
  const byId = new Map((p.sequences ?? []).map((x) => [x.id, x]));
  byId.set(parked.id, parked);
  p.sequences = order.filter((id) => id !== s.id).map((id) => byId.get(id)!);
  // In the full tab list, the open video's index equals the number of parked videos before it.
  p.seqIndex = order.indexOf(s.id);
  mount(p, s);
}

/** The same project with video `id` open. */
export function withVideoOpen(p: Project, id: string): Project {
  const s = p.sequences?.find((x) => x.id === id);
  return s ? produce(p, (d) => swapIn(d, clone(s))) : p;
}

function afterSwitch() {
  useStore.setState({ selection: [], playhead: 0, playing: false });
}

export function switchVideo(id: string) {
  const st = useStore.getState();
  const p = st.project;
  if (id === activeSeqId(p)) return;
  const s = p.sequences?.find((x) => x.id === id);
  if (!s) return;
  st.edit((d) => swapIn(d, clone(s)));
  afterSwitch();
}

function uniqueName(p: Project, base: string) {
  const names = new Set(listVideos(p).map((v) => v.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** New empty video with the open video's size and frame rate. */
export function newVideo(name = 'Video') {
  const st = useStore.getState();
  const p = st.project;
  const s: Sequence = {
    ...snapshot(p),
    id: uid(),
    name: uniqueName(p, name),
    tracks: clone(p.tracks).map((t) => ({ ...t })),
    clips: [],
    markers: [],
    inPoint: null,
    outPoint: null,
  };
  st.edit((d) => swapIn(d, s));
  afterSwitch();
  st.toast(`Opened new video "${s.name}"`);
}

/** Copies the selected clips (or the in/out range) into a new video and opens it.
 * The original video is left untouched; the copies start at 0:00. */
export function newVideoFromSelection() {
  const st = useStore.getState();
  const p = st.project;
  const picked = p.clips.filter((c) => st.selection.includes(c.id));
  if (!picked.length) {
    st.toast('Select one or more clips on the timeline first', 'error');
    return false;
  }
  const t0 = Math.min(...picked.map((c) => c.start));
  const clips = clone(picked).map((c) => ({ ...c, id: uid(), start: c.start - t0 }));
  const first = picked.length === 1 ? picked[0].name : `${picked.length} clips`;
  const s: Sequence = {
    ...snapshot(p),
    id: uid(),
    name: uniqueName(p, first.replace(/\.[a-z0-9]{2,4}$/i, '')),
    tracks: clone(p.tracks),
    clips,
    markers: [],
    inPoint: null,
    outPoint: null,
  };
  st.edit((d) => swapIn(d, s));
  afterSwitch();
  useStore.setState({ selection: clips.map((c) => c.id) });
  st.toast(`"${s.name}" opened as its own video. The original is unchanged.`);
  return true;
}

export function duplicateVideo(id: string) {
  const st = useStore.getState();
  const p = st.project;
  const src = id === activeSeqId(p) ? snapshot(p) : p.sequences?.find((x) => x.id === id);
  if (!src) return;
  const s: Sequence = { ...clone(src), id: uid(), name: uniqueName(p, src.name + ' copy') };
  s.clips = s.clips.map((c) => ({ ...c, id: uid() }));
  st.edit((d) => swapIn(d, s));
  afterSwitch();
}

export function renameVideo(id: string, name: string) {
  const n = name.trim() || MAIN_NAME;
  useStore.getState().edit((d) => {
    if (id === activeSeqId(d)) d.seqName = n;
    else {
      const s = d.sequences?.find((x) => x.id === id);
      if (s) s.name = n;
    }
  });
}

export function deleteVideo(id: string) {
  const st = useStore.getState();
  const p = st.project;
  const list = listVideos(p);
  if (list.length < 2) return;
  const v = list.find((x) => x.id === id);
  if (!v) return;
  if (v.clips && !confirm(`Delete the video "${v.name}" and its ${v.clips} clip(s)? Media stays in the project. You can undo this.`)) return;
  if (id !== activeSeqId(p)) {
    st.edit((d) => void (d.sequences = (d.sequences ?? []).filter((x) => x.id !== id)));
    return;
  }
  const idx = list.findIndex((x) => x.id === id);
  const next = list[idx + 1] ?? list[idx - 1];
  const s = p.sequences!.find((x) => x.id === next.id)!;
  st.edit((d) => {
    const others = (d.sequences ?? []).filter((x) => x.id !== s.id);
    d.sequences = others;
    d.seqIndex = list.filter((x) => x.id !== id).findIndex((x) => x.id === s.id);
    mount(d, clone(s));
  });
  afterSwitch();
}
