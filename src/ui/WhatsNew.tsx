import { useEffect } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';

/** Bump when there is a new announcement; each id is shown once per device. */
const SEEN_KEY = 'fs-whatsnew-1.3.0';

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
        <div className="tour-title">What's new in F.S. Editor 1.3</div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="wand" size={18} />
          </span>
          <div>
            <b>Remove background</b>
            <p>
              Select a photo and hit <b>Remove background…</b> in Effect Controls (or right-click it in Project Media). The subject is cut out on your device in a
              few seconds; tune the edge, then apply. <b>Restore original</b> brings the photo back.
            </p>
          </div>
        </div>
        <div className="wn-feature">
          <span className="wn-ico">
            <Icon name="camera" size={18} />
          </span>
          <div>
            <b>Virtual cameras</b>
            <p>
              One camera, many angles. Select a video and open <b>Virtual cameras…</b> under <b>Camera Angle</b>: it cuts between wide, medium, close-up, side and
              tilted framings every few seconds, on the beat of your music or at your markers. Or click one angle to reframe a single clip.
            </p>
          </div>
        </div>
        <div className="tour-foot">
          <span className="spacer" style={{ flex: 1 }} />
          <button className="btn primary sm" onClick={close} autoFocus>
            Try it
          </button>
        </div>
      </div>
    </div>
  );
}
