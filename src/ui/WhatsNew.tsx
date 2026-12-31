import { useEffect } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';
import { MOD } from './common';

/** Bump when there is a new announcement; each id is shown once per device. */
const SEEN_KEY = 'fs-whatsnew-1.3.3';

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
        <div className="tour-title">F.S. Editor 1.3.3: close gaps with E, waveforms everywhere</div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="ripple" size={18} />
          </span>
          <div>
            <b>Press E to close a gap</b>
            <p>
              Empty space between your cuts? <kbd>E</kbd> pulls everything after it back, on all tracks together, so picture and sound stay in sync. It closes the gap at the playhead, or the next one. Press it again for the one after that.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="music" size={18} />
          </span>
          <div>
            <b>Waveforms show up in new windows</b>
            <p>
              Each file's sound is analysed once and saved, so waveforms are there when you open a video in a new window or come back to a project. For long recordings the waveform fills in while the sound is still being read.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="panelL" size={18} />
          </span>
          <div>
            <b>New layout</b>
            <p>
              The library and the clip settings now share the left side, and the viewer gets all the space on the right. Drag the line between the two panels to resize them, hide either one with the buttons up top, or press <kbd>F</kbd> to hide both.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="popout" size={18} />
          </span>
          <div>
            <b>Videos in their own window</b>
            <p>
              Right-click clips and choose <b>Open in new window</b>, or use the arrow on a video's tab. Work on both side by side or on two screens: every
              change shows up in the other window straight away.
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
