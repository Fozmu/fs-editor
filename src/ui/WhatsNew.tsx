import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { MOD } from './common';

/** One line of the comparison. `false` shows a cross, `true` a check mark, text adds a short note to it. */
interface Row {
  what: string;
  before: false | string;
  now: true | string;
}
interface Release {
  version: string;
  previous: string;
  rows: Row[];
}

/** Newest first. Each release lists only its own changes, compared with the version before it. */
const RELEASES: Release[] = [
  {
    version: '1.3.4',
    previous: '1.3.3',
    rows: [
      { what: "What's New shows one version", before: 'All of 1.3 in one long list', now: 'Only the version you just got' },
      { what: 'Old and new side by side', before: false, now: 'This table' },
      { what: 'Fits small windows', before: 'Top and bottom cut off', now: 'Scrolls, button always visible' },
      { what: 'Look up earlier versions', before: false, now: 'Pick a version at the top' },
    ],
  },
  {
    version: '1.3.3',
    previous: '1.3.2',
    rows: [
      { what: 'Close empty space with E', before: false, now: 'All tracks move together' },
      { what: 'Close gap button', before: 'Deleted the selected clip and its space', now: 'Closes the gap at the playhead' },
      { what: 'Waveforms in a new window', before: 'Blank until every file was read again', now: 'There right away' },
      { what: 'Waveforms of long recordings', before: 'Blank until fully read', now: 'Fill in while reading' },
      { what: 'Waveforms after reopening', before: 'Read again every time', now: 'Saved' },
    ],
  },
  {
    version: '1.3.2',
    previous: '1.3.1',
    rows: [
      { what: 'Viewer', before: 'Between two side panels', now: 'Bigger, all the space on the right' },
      { what: 'Library and clip settings', before: 'Left and right', now: 'Stacked left, drag to resize' },
      { what: 'Videos in their own window', before: false, now: 'Right-click, Open in new window' },
      { what: 'Export button in small windows', before: 'Cut off', now: 'Always visible' },
    ],
  },
  {
    version: '1.3.1',
    previous: '1.3.0',
    rows: [
      { what: 'Several videos in one project', before: false, now: `Tabs above the timeline, ${MOD}+Shift+N` },
      { what: 'Cut out a range', before: 'Two separate cuts', now: 'Shift + drag' },
      { what: 'Search any action', before: false, now: `${MOD}+P or /` },
      { what: 'Themes, colors and spacing', before: false, now: 'Sliders icon, top right' },
    ],
  },
];

/** Shown once per device for every version that has notes. */
const SEEN_KEY = 'fs-whatsnew-' + __APP_VERSION__;

export function shouldShowWhatsNew() {
  try {
    return RELEASES[0].version === __APP_VERSION__ && !localStorage.getItem(SEEN_KEY);
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage unavailable — card may show again next time */
  }
}

export function WhatsNew() {
  const open = useStore((s) => s.dialog === 'whatsnew');
  const [version, setVersion] = useState(RELEASES[0].version);
  const close = () => {
    markSeen();
    setVersion(RELEASES[0].version);
    useStore.setState({ dialog: null });
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      const onVersion = (e.target as HTMLElement).closest?.('.wn-versions');
      if (e.key !== 'Escape' && (e.key !== 'Enter' || onVersion)) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  if (!open) return null;
  const rel = RELEASES.find((r) => r.version === version)!;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="What's new">
      <div className="tour-dim" onClick={close} />
      <div className="tour-card whatsnew">
        <div className="tour-title">What's new in F.S. Editor {rel.version}</div>
        <div className="wn-versions" role="group" aria-label="Version">
          {RELEASES.map((r) => (
            <button key={r.version} className={r === rel ? 'on' : ''} aria-pressed={r === rel} onClick={() => setVersion(r.version)}>
              {r.version}
            </button>
          ))}
        </div>
        <div className="wn-scroll" tabIndex={0} key={rel.version}>
          <table className="wn-table">
            <thead>
              <tr>
                <th scope="col">Change</th>
                <th scope="col">{rel.previous}</th>
                <th scope="col">{rel.version}</th>
              </tr>
            </thead>
            <tbody>
              {rel.rows.map((r) => (
                <tr key={r.what}>
                  <th scope="row">{r.what}</th>
                  <td>
                    <span className="wn-no" role="img" aria-label="No">✗</span> {r.before}
                  </td>
                  <td>
                    <span className="wn-yes" role="img" aria-label="Yes">✓</span> {r.now}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tour-foot">
          <span className="spacer" style={{ flex: 1 }} />
          <button className="btn primary sm" onClick={close} autoFocus>
            Let's go
          </button>
        </div>
      </div>
    </div>
  );
}
