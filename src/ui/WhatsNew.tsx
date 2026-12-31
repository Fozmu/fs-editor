import { useEffect } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';
import { MOD } from './common';

/** Bump when there is a new announcement; each id is shown once per device. */
const SEEN_KEY = 'fs-whatsnew-1.3.1';

export function shouldShowWhatsNew() {
  try {
    return !localStorage.getItem(SEEN_KEY);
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
  const close = () => {
    markSeen();
    useStore.setState({ dialog: null });
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  if (!open) return null;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="What's new">
      <div className="tour-dim" onClick={close} />
      <div className="tour-card whatsnew">
        <div className="wn-tag">New</div>
        <div className="tour-title">F.S. Editor 1.3.1: a fresh, easier editor</div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="panelL" size={18} />
          </span>
          <div>
            <b>New layout</b>
            <p>
              The library now lives on a rail at the left: <b>Media</b>, <b>Text</b>, <b>Transitions</b>, <b>Looks</b> and <b>Effects</b>, each with its own search. Clip settings are sorted into tabs (<b>Edit</b>, <b>Animate</b>, <b>Color</b>, <b>Effects</b>, <b>Audio</b>). Hide either side with the buttons up top, or press <kbd>F</kbd> for focus mode.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="film" size={18} />
          </span>
          <div>
            <b>Several videos in one project</b>
            <p>
              Select clips and right-click <b>Open in new video</b> (or <kbd>{MOD}+Shift+N</kbd>). They open in a new tab above the timeline, starting at 0:00, and the original stays as it was. Media is shared by every video.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="razor" size={18} />
          </span>
          <div>
            <b>Shift + drag to cut out a range</b>
            <p>
              Hold <b>Shift</b> and drag across the timeline. The clips are cut at both edges straight away and the part in between is selected, ready to copy, delete, move or open as a new video.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="search" size={18} />
          </span>
          <div>
            <b>Search any action</b>
            <p>
              Press <kbd>{MOD}+P</kbd> or <kbd>/</kbd> and type what you want: “split”, “fade”, “vertical”, a look name. Enter runs it.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="sliders" size={18} />
          </span>
          <div>
            <b>Make it yours</b>
            <p>
              <b>Appearance &amp; preferences</b> (sliders icon, top right): light, dark or midnight theme, six accent colors, comfortable or compact spacing, interface size, and labels on every button.
            </p>
          </div>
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
