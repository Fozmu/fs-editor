import { create } from 'zustand';
import { desktop } from '../desktop';

/** Library pages on the left rail. */
export type LibTab = 'media' | 'text' | 'transitions' | 'looks' | 'effects';
/** Inspector pages. */
export type InspTab = 'edit' | 'animate' | 'color' | 'effects' | 'audio';

export type Accent = 'green' | 'blue' | 'violet' | 'pink' | 'orange' | 'yellow';
export type Theme = 'dark' | 'midnight' | 'light';
export type Density = 'comfortable' | 'compact';

export const ACCENTS: Record<Accent, { name: string; c: string; c2: string; on: string }> = {
  green: { name: 'Fozmu green', c: '#13d47c', c2: '#2aff98', on: '#03160c' },
  blue: { name: 'Blue', c: '#3b8cff', c2: '#64a6ff', on: '#ffffff' },
  violet: { name: 'Violet', c: '#8b6cff', c2: '#a68fff', on: '#ffffff' },
  pink: { name: 'Pink', c: '#ff4f9a', c2: '#ff78b3', on: '#ffffff' },
  orange: { name: 'Orange', c: '#ff8a2b', c2: '#ffa45a', on: '#1c0d00' },
  yellow: { name: 'Yellow', c: '#f5c542', c2: '#ffd86a', on: '#1c1500' },
};

export interface Prefs {
  accent: Accent;
  theme: Theme;
  density: Density;
  /** UI zoom in percent. */
  scale: number;
  libOpen: boolean;
  inspOpen: boolean;
  libTab: LibTab;
  inspTab: InspTab;
  /** Show text under the rail icons and the toolbar buttons. */
  labels: boolean;
}

const KEY = 'fs-ui-1.3.1';
const DEFAULTS: Prefs = {
  accent: 'green',
  theme: 'dark',
  density: 'comfortable',
  scale: 100,
  libOpen: true,
  inspOpen: true,
  libTab: 'media',
  inspTab: 'edit',
  labels: true,
};

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULTS;
  }
}

export const usePrefs = create<Prefs & { set: (p: Partial<Prefs>) => void; reset: () => void }>((set) => ({
  ...load(),
  set: (p) => set(p),
  reset: () => set({ ...DEFAULTS, libOpen: true, inspOpen: true }),
}));

/** Writes prefs to storage and the document (theme attributes, accent and scale variables). */
export function installPrefs() {
  const apply = (p: Prefs) => {
    const el = document.documentElement;
    const a = ACCENTS[p.accent] ?? ACCENTS.green;
    el.dataset.theme = p.theme;
    el.dataset.density = p.density;
    el.style.setProperty('--accent', a.c);
    el.style.setProperty('--accent2', a.c2);
    el.style.setProperty('--onAccent', a.on);
    el.style.setProperty('--accentDim', hexA(a.c, 0.16));
    el.style.setProperty('--accentSoft', hexA(a.c, 0.1));
    desktop?.setZoom?.(p.scale / 100);
    try {
      const { libOpen, inspOpen, libTab, inspTab, accent, theme, density, scale, labels } = p;
      localStorage.setItem(KEY, JSON.stringify({ libOpen, inspOpen, libTab, inspTab, accent, theme, density, scale, labels }));
    } catch {
      /* storage unavailable */
    }
  };
  apply(usePrefs.getState());
  return usePrefs.subscribe(apply);
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Open a library page; clicking the open page again folds the panel away. */
export function openLib(tab: LibTab, toggle = false) {
  const p = usePrefs.getState();
  if (toggle && p.libOpen && p.libTab === tab) p.set({ libOpen: false });
  else p.set({ libTab: tab, libOpen: true });
}
