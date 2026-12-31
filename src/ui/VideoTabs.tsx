import { useState } from 'react';
import { useStore } from '../store';
import { deleteVideo, duplicateVideo, listVideos, newVideo, newVideoFromSelection, renameVideo, switchVideo } from '../engine/sequences';
import { popOutVideo } from '../engine/sync';
import { formatShort, projectDuration } from '../engine/project';
import { Icon } from './Icon';
import { MOD, useMenu } from './common';

/** Tabs above the timeline: every video in the project. Media is shared; each video has its own timeline. */
export function VideoTabs() {
  const project = useStore((s) => s.project);
  const hasSel = useStore((s) => s.selection.length > 0);
  const [editing, setEditing] = useState<string | null>(null);
  const videos = listVideos(project);

  const menu = (e: React.MouseEvent, id: string, name: string) => {
    e.preventDefault();
    e.stopPropagation();
    useMenu.getState().open(e.clientX, e.clientY, [
      { label: 'Open', icon: 'film', action: () => switchVideo(id) },
      { label: 'Open in its own window', icon: 'popout', action: () => popOutVideo(id) },
      { label: 'Rename…', icon: 'text', action: () => setEditing(id) },
      { label: 'Duplicate', icon: 'copy', action: () => duplicateVideo(id) },
      { sep: true },
      { label: `Delete "${name}"`, icon: 'trash', danger: true, disabled: videos.length < 2, action: () => deleteVideo(id) },
    ]);
  };

  return (
    <div className="vtabs" role="tablist" aria-label="Videos in this project">
      {videos.map((v) => (
        <div
          key={v.id}
          role="tab"
          aria-selected={v.open}
          className={'vtab' + (v.open ? ' on' : '')}
          onClick={() => switchVideo(v.id)}
          onDoubleClick={() => setEditing(v.id)}
          onContextMenu={(e) => menu(e, v.id, v.name)}
          title={v.open ? `${v.name} · ${formatShort(projectDuration(project))} · double-click to rename` : `Open ${v.name} (${v.clips} clips)`}
        >
          <Icon name="film" size={13} />
          {editing === v.id ? (
            <input
              autoFocus
              defaultValue={v.name}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                if (e.key === 'Escape') setEditing(null);
              }}
              onBlur={(e) => {
                renameVideo(v.id, e.target.value);
                setEditing(null);
              }}
            />
          ) : (
            <span>{v.name}</span>
          )}
          {v.open && (
            <button
              className="vtab-x"
              title="Open this video in its own window"
              onClick={(e) => {
                e.stopPropagation();
                popOutVideo(v.id);
              }}
            >
              <Icon name="popout" size={11} />
            </button>
          )}
          {videos.length > 1 && v.open && (
            <button
              className="vtab-x"
              title="Delete this video"
              onClick={(e) => {
                e.stopPropagation();
                deleteVideo(v.id);
              }}
            >
              <Icon name="close" size={10} />
            </button>
          )}
        </div>
      ))}
      <button className="vtab-add" onClick={() => newVideo()} title="New empty video in this project">
        <Icon name="plus" size={13} /> New video
      </button>
      <button
        className="vtab-add"
        disabled={!hasSel}
        onClick={newVideoFromSelection}
        title={hasSel ? `Copy the selected clips into a new video and open it (${MOD}+Shift+N)` : 'Select clips (or Shift + drag a range) to open them as a new video'}
      >
        <Icon name="copy" size={13} /> Selection → new video
      </button>
      <span className="vtabs-hint">Tip: Shift + drag on the timeline cuts out a range</span>
    </div>
  );
}
