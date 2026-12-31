# F.S. Editor — Fozmu Studios

**Download: https://editor.fozmu.com** (Windows) · [all releases](https://github.com/Fozmu/fs-editor-releases/releases)

Non-linear video editor that runs fully in the browser. No AI, no server: media stays on the device, editing and export run locally (Canvas + Web Audio + WebCodecs via [mediabunny](https://mediabunny.dev)).

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static build in dist/ (deploy anywhere, e.g. Netlify)
```

Best in Chrome / Edge (WebCodecs + H.264/AAC encoding). Firefox works with WebM export.

## Desktop app (Windows)

```bash
npm run dev:desktop   # Electron + Vite dev server
npm run dist:win      # Windows installer in release/
```

The desktop build adds a bundled **ffmpeg**: any format imports (unsupported codecs are converted to an edit proxy automatically), and export gains x264 HQ, H.265, ProRes 422 HQ and GIF. Media is referenced from disk, projects save as `.fsproj` files (double-click to open), and the app auto-updates.

### Releasing

1. Bump `version` in `package.json` and merge to `main`.
2. GitHub Actions builds the installer and publishes it to [Fozmu/fs-editor-releases](https://github.com/Fozmu/fs-editor-releases) (a version that's already released is skipped); installed apps update themselves.

Needs repo secret `RELEASES_TOKEN`: a fine-grained token with **Contents: read & write** on `Fozmu/fs-editor-releases`.

Every pull request also builds the installer — download it from the workflow run's **Artifacts**.

## Features

**Project & media**
- Import video / audio / images (button, drag & drop onto bin or timeline)
- Thumbnails, waveforms, offline-media relink
- Multiple projects, autosave to IndexedDB, `.fsproj` project files
- Sequence presets: 4K, 1440p, 1080p, 720p, 9:16, 1:1, 4:5, 2.39:1; 23.976–60 fps

**Timeline**
- Unlimited video / audio tracks; hide, mute, solo, lock, track volume, resizable lanes
- Tools: Selection (V), Razor (C), Ripple edit (B), Slip (Y)
- Move across tracks, trim, overwrite edits, snapping, marquee & multi-select
- Split, delete, ripple delete, close gap (E), copy/paste/duplicate, Alt-drag duplicate
- Markers, In/Out points, zoom (Ctrl+wheel), undo/redo (200 steps)

**Effect Controls (keyframeable)**
- Motion: position, scale, width/height, rotation, opacity; drag/scale directly in the viewer
- Crop & corner radius, blend modes, flip, fit/fill/stretch
- Color: brightness, contrast, saturation, hue, temperature, tint, B&W, sepia, invert + 11 looks
- Effects: Gaussian blur, pixelate (mosaic), vignette, drop shadow, adjustment layers
- Chroma key (green / blue screen): key color + screen eyedropper, similarity, smoothness, spill reduction (GPU)
- Keyframes with linear / ease / hold interpolation
- One-click keyframes (◆ under the viewer or `P`): keys position, scale, rotation and opacity together; drag diamonds on the timeline to retime, right-click for easing

**Animation** — one-click Zoom In / Zoom Out (Ken Burns), Pan Left / Right, Pop In, Fade In/Out and Shake; written as normal keyframes so they stay editable

**Picture in Picture** — add any video or image as an overlay (PiP button or right-click in Project Media), 9-way corner placement, size presets, circle / heart / star / rounded masks, border color & width
- Speed 5%–1600%, detach audio

**Background removal** — on-device cutout for photos (U²-Net/silueta model bundled, runs offline), adjustable threshold, softness and feather; non-destructive with "Restore original"

**Color** — 57 looks in 6 categories; GPU (WebGL2) grading pass: exposure, vibrance, shadows/highlights, fade, split toning, color pop, duotone; stylize: glow, sharpen, RGB split, grain, scanlines, posterize — all keyframeable

**Transitions & text animations** — 48 in 5 categories (basic, motion, wipe & shape, stylized, text) with hover previews; 26 title presets

**Virtual cameras** — one shot becomes a multi-cam edit: wide / medium / close-up / side / low / dutch framings, cut every N seconds, on music beats or at markers, with push-in or handheld drift; never shows frame edges

**Titles** — 12 presets, any font/size/weight, stroke, shadow, background box, typewriter animation

**Transitions** — fade, cross dissolve, dip to black/white, slide ×4, zoom in/out, wipe ×4, iris, blur, spin, typewriter

**Audio** — clip volume & pan (keyframeable), fades, track volume / mute / solo, waveforms

**Export** — MP4 (H.264/AAC) or WebM (VP9/Opus), 25–200 % resolution, frame rate, quality, full or In→Out range, PNG frame grabs. Streams directly to disk in Chromium.

Press `?` in the app for all keyboard shortcuts.

## Website

`site/` is https://editor.fozmu.com, published by Netlify on every push to `main` (no build step). The page alternates scroll scenes and things to try, then loops back to the start; three.js and the fonts are self-hosted. The download buttons ask GitHub for the newest release, so shipping a new version needs no site change.

```
index.html, page.css   text and layout
world.js               the 3D scroll scene: camera shots, time of day, the loop
land.js, gfx.js        terrain, trees, water, materials; volumetric light, bloom, grading
play.js                the mini editor under "Try it"
film.js, show.js       the two scroll scenes on real footage
tour.js                the sixteen feature demos
fx.js, looks.js        WebGL looks, effects, blend modes, transitions and titles shared by those four
music.js               three songs made with Web Audio, no audio files
clips.js, media/       the test clips
```

Files in `img/`, `fonts/`, `vendor/` and `media/` are cached for a year: rename them when they change.

The footage in `site/media/` is cut from [Cappadocia 4K](https://commons.wikimedia.org/wiki/File:Cappadocia_4K_-_TURKEY.webm) by yasin ilcebay, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Keep the credit on the page. The green screen balloon is our own render.

Preview: `python3 -m http.server -d site`

## Structure

```
src/engine/   project model, renderer, playback, export, media, storage
src/ui/       React panels: media bin, viewer, timeline, inspector, dialogs
src/store.ts  Zustand store with undo history
```

## Roadmap

- LUT import, audio effects (EQ, compressor), multicam, proxies
