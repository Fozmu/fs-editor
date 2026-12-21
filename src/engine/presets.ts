import type { BlendMode, Clip, TextStyle, TransitionType } from '../types';
import { DEFAULT_TEXT } from './props';
import { GRADE_KEYS } from './grade';

export const COLOR_KEYS = ['brightness', 'contrast', 'saturation', 'hue', 'temperature', 'tint', 'grayscale', 'sepia', 'invert', 'vignette', ...GRADE_KEYS];

export type LookCategory = 'Basic' | 'Cinematic' | 'Film' | 'Mood' | 'Stylized' | 'Black & White';

export const COLOR_PRESETS: { name: string; cat: LookCategory; props: Record<string, number>; swatch: string }[] = [
  { name: 'None', cat: 'Basic', props: {}, swatch: 'linear-gradient(135deg,#4a6,#36a)' },
  { name: 'Vivid', cat: 'Basic', props: { contrast: 110, saturation: 135, vibrance: 30, brightness: 104 }, swatch: 'linear-gradient(135deg,#ff2d74,#ffd23f)' },
  { name: 'Punchy', cat: 'Basic', props: { contrast: 125, vibrance: 40, sharpen: 25, shadows: -10 }, swatch: 'linear-gradient(135deg,#ff4d2e,#1e90ff)' },
  { name: 'Bright & Airy', cat: 'Basic', props: { exposure: 0.35, shadows: 30, contrast: 92, saturation: 95, temperature: 8 }, swatch: 'linear-gradient(135deg,#fff7e6,#cfe8ff)' },
  { name: 'Warm', cat: 'Basic', props: { temperature: 45, saturation: 110 }, swatch: 'linear-gradient(135deg,#f7b267,#f25c54)' },
  { name: 'Cool', cat: 'Basic', props: { temperature: -45, saturation: 95 }, swatch: 'linear-gradient(135deg,#6fb1fc,#4364f7)' },
  { name: 'Soft', cat: 'Basic', props: { contrast: 88, highlights: -20, shadows: 20, glow: 15 }, swatch: 'linear-gradient(135deg,#e8d9f0,#bcd4e6)' },
  { name: 'HDR', cat: 'Basic', props: { shadows: 45, highlights: -40, vibrance: 45, sharpen: 40, contrast: 110 }, swatch: 'linear-gradient(135deg,#2e86de,#f6b93b)' },

  { name: 'Cinematic', cat: 'Cinematic', props: { contrast: 115, saturation: 85, temperature: -15, vignette: 35 }, swatch: 'linear-gradient(135deg,#0f3b47,#d68b46)' },
  { name: 'Teal & Orange', cat: 'Cinematic', props: { contrast: 112, splitShAmt: 45, splitShHue: 190, splitHiAmt: 40, splitHiHue: 30, vibrance: 15 }, swatch: 'linear-gradient(135deg,#12737a,#ff8a3d)' },
  { name: 'Blockbuster', cat: 'Cinematic', props: { contrast: 125, splitShAmt: 55, splitShHue: 200, splitHiAmt: 30, splitHiHue: 35, saturation: 90, vignette: 30, sharpen: 15 }, swatch: 'linear-gradient(135deg,#06283d,#e8a33d)' },
  { name: 'Bleach Bypass', cat: 'Cinematic', props: { saturation: 45, contrast: 140, highlights: -15, sharpen: 20 }, swatch: 'linear-gradient(135deg,#8d9093,#2d3033)' },
  { name: 'Moody', cat: 'Cinematic', props: { exposure: -0.35, contrast: 115, saturation: 75, splitShAmt: 35, splitShHue: 215, fade: 12, vignette: 45 }, swatch: 'linear-gradient(135deg,#1c2833,#566573)' },
  { name: 'Thriller', cat: 'Cinematic', props: { saturation: 60, splitShAmt: 45, splitShHue: 150, splitHiAmt: 25, splitHiHue: 80, contrast: 120, vignette: 40 }, swatch: 'linear-gradient(135deg,#0b3d2e,#a3b18a)' },
  { name: 'Desert', cat: 'Cinematic', props: { temperature: 50, splitHiAmt: 35, splitHiHue: 35, saturation: 90, contrast: 108, fade: 8 }, swatch: 'linear-gradient(135deg,#e1a95f,#8b5a2b)' },
  { name: 'Arctic', cat: 'Cinematic', props: { temperature: -55, exposure: 0.2, saturation: 70, highlights: 15, splitShAmt: 30, splitShHue: 210 }, swatch: 'linear-gradient(135deg,#e3f2fd,#64b5f6)' },
  { name: 'Western', cat: 'Cinematic', props: { sepia: 35, temperature: 35, contrast: 118, saturation: 80, grain: 15, vignette: 40 }, swatch: 'linear-gradient(135deg,#c89b5c,#5b3a1a)' },

  { name: 'Kodak Gold', cat: 'Film', props: { temperature: 25, splitHiAmt: 30, splitHiHue: 45, vibrance: 20, fade: 10, grain: 18 }, swatch: 'linear-gradient(135deg,#f6c453,#d9822b)' },
  { name: 'Fuji Green', cat: 'Film', props: { tint: -15, splitShAmt: 30, splitShHue: 160, saturation: 95, fade: 12, grain: 15 }, swatch: 'linear-gradient(135deg,#5f9e7a,#e8e1c4)' },
  { name: 'Portra', cat: 'Film', props: { temperature: 12, saturation: 88, shadows: 15, fade: 14, splitHiAmt: 20, splitHiHue: 25, grain: 12 }, swatch: 'linear-gradient(135deg,#f3c9a8,#9fb8ad)' },
  { name: 'Cross Process', cat: 'Film', props: { contrast: 120, splitShAmt: 45, splitShHue: 230, splitHiAmt: 45, splitHiHue: 60, saturation: 120 }, swatch: 'linear-gradient(135deg,#2a3a8f,#f7e463)' },
  { name: 'Instant Film', cat: 'Film', props: { fade: 25, contrast: 88, temperature: 18, splitShAmt: 25, splitShHue: 180, vignette: 30 }, swatch: 'linear-gradient(135deg,#f4e3c1,#7fb5b5)' },
  { name: 'Old Film', cat: 'Film', props: { sepia: 60, contrast: 115, grain: 45, vignette: 55, fade: 10, blur: 0.5 }, swatch: 'linear-gradient(135deg,#b89b72,#3e2f1c)' },
  { name: 'Super 8', cat: 'Film', props: { temperature: 30, saturation: 115, fade: 18, grain: 40, vignette: 50, chroma: 2 }, swatch: 'linear-gradient(135deg,#ff9f43,#6d4c41)' },
  { name: 'Vintage', cat: 'Film', props: { sepia: 45, contrast: 90, saturation: 80, brightness: 105, vignette: 40 }, swatch: 'linear-gradient(135deg,#c9a66b,#6b4f2a)' },
  { name: 'Faded', cat: 'Film', props: { contrast: 78, saturation: 70, brightness: 112, fade: 20 }, swatch: 'linear-gradient(135deg,#c8c2d6,#8f9bb3)' },
  { name: 'Lomo', cat: 'Film', props: { contrast: 130, saturation: 125, vignette: 70, splitShAmt: 30, splitShHue: 220 }, swatch: 'linear-gradient(135deg,#1d3557,#e63946)' },

  { name: 'Golden Hour', cat: 'Mood', props: { temperature: 55, exposure: 0.15, splitHiAmt: 40, splitHiHue: 35, glow: 18, vibrance: 15 }, swatch: 'linear-gradient(135deg,#ffb347,#ff6f3c)' },
  { name: 'Sunset', cat: 'Mood', props: { temperature: 40, tint: 20, splitHiAmt: 35, splitHiHue: 15, splitShAmt: 30, splitShHue: 280, vibrance: 25 }, swatch: 'linear-gradient(135deg,#ff5e62,#7b2ff7)' },
  { name: 'Blue Hour', cat: 'Mood', props: { temperature: -35, splitShAmt: 40, splitShHue: 230, exposure: -0.15, vibrance: 15 }, swatch: 'linear-gradient(135deg,#1e3c72,#6a85b6)' },
  { name: 'Dreamy', cat: 'Mood', props: { brightness: 108, contrast: 88, saturation: 110, tint: 15, glow: 35, fade: 10 }, swatch: 'linear-gradient(135deg,#f9c5d1,#9795ef)' },
  { name: 'Pastel', cat: 'Mood', props: { saturation: 70, exposure: 0.3, fade: 22, contrast: 85, tint: 8 }, swatch: 'linear-gradient(135deg,#ffd1dc,#b5ead7)' },
  { name: 'Summer', cat: 'Mood', props: { temperature: 25, vibrance: 40, exposure: 0.15, contrast: 108 }, swatch: 'linear-gradient(135deg,#ffe259,#4facfe)' },
  { name: 'Autumn', cat: 'Mood', props: { temperature: 30, hue: -10, saturation: 115, splitHiAmt: 30, splitHiHue: 25, contrast: 110 }, swatch: 'linear-gradient(135deg,#d35400,#7e5109)' },
  { name: 'Winter', cat: 'Mood', props: { temperature: -40, saturation: 65, highlights: 20, fade: 10 }, swatch: 'linear-gradient(135deg,#dfe9f3,#8ea9c1)' },
  { name: 'Forest', cat: 'Mood', props: { tint: -25, splitShAmt: 35, splitShHue: 140, saturation: 90, contrast: 112 }, swatch: 'linear-gradient(135deg,#134e2a,#7fb069)' },
  { name: 'Horror', cat: 'Mood', props: { saturation: 40, tint: -30, exposure: -0.4, contrast: 135, vignette: 70, grain: 20 }, swatch: 'linear-gradient(135deg,#1b2e1b,#4b5d43)' },

  { name: 'Cyberpunk', cat: 'Stylized', props: { splitShAmt: 60, splitShHue: 270, splitHiAmt: 55, splitHiHue: 185, contrast: 120, vibrance: 40, glow: 20 }, swatch: 'linear-gradient(135deg,#ff00c8,#00f0ff)' },
  { name: 'Neon Night', cat: 'Stylized', props: { exposure: -0.3, glow: 45, vibrance: 55, contrast: 120, splitShAmt: 40, splitShHue: 250 }, swatch: 'linear-gradient(135deg,#3a0ca3,#f72585)' },
  { name: 'Vaporwave', cat: 'Stylized', props: { duoAmt: 70, duoDarkHue: 265, duoLightHue: 320, chroma: 4, scanlines: 25, glow: 15 }, swatch: 'linear-gradient(135deg,#7f00ff,#ff6ec7)' },
  { name: 'Retro VHS', cat: 'Stylized', props: { chroma: 6, scanlines: 45, grain: 30, saturation: 115, fade: 12, blur: 0.6 }, swatch: 'linear-gradient(135deg,#ff004c,#00c3ff)' },
  { name: 'Glitch', cat: 'Stylized', props: { chroma: 14, scanlines: 30, contrast: 125, vibrance: 30 }, swatch: 'linear-gradient(135deg,#00ff9f,#ff006e)' },
  { name: 'Comic', cat: 'Stylized', props: { posterize: 6, contrast: 135, saturation: 140, sharpen: 60 }, swatch: 'linear-gradient(135deg,#ffde03,#ff0266)' },
  { name: 'Pop Art', cat: 'Stylized', props: { posterize: 4, saturation: 180, contrast: 140 }, swatch: 'linear-gradient(135deg,#ff1744,#2979ff)' },
  { name: 'Duotone Purple', cat: 'Stylized', props: { duoAmt: 100, duoDarkHue: 260, duoLightHue: 45, contrast: 110 }, swatch: 'linear-gradient(135deg,#2d0b59,#ffcf70)' },
  { name: 'Duotone Ocean', cat: 'Stylized', props: { duoAmt: 100, duoDarkHue: 220, duoLightHue: 170, contrast: 110 }, swatch: 'linear-gradient(135deg,#0b1f59,#7fffd4)' },
  { name: 'Duotone Fire', cat: 'Stylized', props: { duoAmt: 100, duoDarkHue: 350, duoLightHue: 50, contrast: 115 }, swatch: 'linear-gradient(135deg,#5c0011,#ffd166)' },
  { name: 'Infrared', cat: 'Stylized', props: { hue: 180, saturation: 140, contrast: 115, invert: 0, splitHiAmt: 30, splitHiHue: 330 }, swatch: 'linear-gradient(135deg,#ff4fa3,#f6f6f6)' },
  { name: 'Matrix', cat: 'Stylized', props: { tint: -60, saturation: 120, contrast: 120, brightness: 92, scanlines: 15 }, swatch: 'linear-gradient(135deg,#0a0,#031)' },
  { name: 'Color Pop Red', cat: 'Stylized', props: { popAmt: 100, popHue: 0, popRange: 22, contrast: 115 }, swatch: 'linear-gradient(135deg,#555,#e00)' },
  { name: 'Color Pop Blue', cat: 'Stylized', props: { popAmt: 100, popHue: 215, popRange: 30, contrast: 115 }, swatch: 'linear-gradient(135deg,#555,#1e6fff)' },

  { name: 'Black & White', cat: 'Black & White', props: { grayscale: 100, contrast: 115 }, swatch: 'linear-gradient(135deg,#eee,#222)' },
  { name: 'Noir', cat: 'Black & White', props: { grayscale: 100, contrast: 160, brightness: 90, vignette: 60 }, swatch: 'linear-gradient(135deg,#777,#000)' },
  { name: 'Silver', cat: 'Black & White', props: { grayscale: 100, highlights: 20, shadows: 15, contrast: 105, sharpen: 25 }, swatch: 'linear-gradient(135deg,#dfe3e6,#6c757d)' },
  { name: 'High Key B&W', cat: 'Black & White', props: { grayscale: 100, exposure: 0.6, contrast: 90, fade: 10 }, swatch: 'linear-gradient(135deg,#fff,#aaa)' },
  { name: 'Grit', cat: 'Black & White', props: { grayscale: 100, contrast: 150, sharpen: 55, grain: 40, vignette: 45 }, swatch: 'linear-gradient(135deg,#555,#0d0d0d)' },
  { name: 'Selenium', cat: 'Black & White', props: { grayscale: 100, duoAmt: 35, duoDarkHue: 280, duoLightHue: 30, contrast: 115 }, swatch: 'linear-gradient(135deg,#3b2c3f,#e8ddd0)' },
];

export const LOOK_CATEGORIES: LookCategory[] = ['Basic', 'Cinematic', 'Film', 'Mood', 'Stylized', 'Black & White'];

/** Replaces a clip's color settings with a look (mutates). */
export function applyLook(c: Clip, look: { props: Record<string, number> }) {
  for (const k of [...COLOR_KEYS, 'blur']) {
    delete c.props[k];
    delete c.keys[k];
  }
  Object.assign(c.props, look.props);
}

export type TransitionCategory = 'Basic' | 'Motion' | 'Wipe & Shape' | 'Stylized' | 'Text';
export const TRANSITION_CATEGORIES: TransitionCategory[] = ['Basic', 'Motion', 'Wipe & Shape', 'Stylized', 'Text'];

export const TRANSITIONS: { type: TransitionType; name: string; cat: TransitionCategory; textOnly?: boolean }[] = [
  { type: 'none', name: 'None', cat: 'Basic' },
  { type: 'fade', name: 'Fade', cat: 'Basic' },
  { type: 'crossDissolve', name: 'Cross Dissolve', cat: 'Basic' },
  { type: 'dipBlack', name: 'Dip to Black', cat: 'Basic' },
  { type: 'dipWhite', name: 'Dip to White', cat: 'Basic' },
  { type: 'flash', name: 'Flash', cat: 'Basic' },
  { type: 'blur', name: 'Blur', cat: 'Basic' },
  { type: 'slideLeft', name: 'Slide Left', cat: 'Motion' },
  { type: 'slideRight', name: 'Slide Right', cat: 'Motion' },
  { type: 'slideUp', name: 'Slide Up', cat: 'Motion' },
  { type: 'slideDown', name: 'Slide Down', cat: 'Motion' },
  { type: 'whipLeft', name: 'Whip Pan Left', cat: 'Motion' },
  { type: 'whipRight', name: 'Whip Pan Right', cat: 'Motion' },
  { type: 'zoomIn', name: 'Zoom In', cat: 'Motion' },
  { type: 'zoomOut', name: 'Zoom Out', cat: 'Motion' },
  { type: 'zoomBlur', name: 'Zoom Blur', cat: 'Motion' },
  { type: 'spin', name: 'Spin', cat: 'Motion' },
  { type: 'swirl', name: 'Swirl', cat: 'Motion' },
  { type: 'rotateIn', name: 'Rotate', cat: 'Motion' },
  { type: 'flipX', name: 'Flip Horizontal', cat: 'Motion' },
  { type: 'flipY', name: 'Flip Vertical', cat: 'Motion' },
  { type: 'squeezeH', name: 'Squeeze', cat: 'Motion' },
  { type: 'squeezeV', name: 'Squeeze Vertical', cat: 'Motion' },
  { type: 'stretch', name: 'Stretch', cat: 'Motion' },
  { type: 'bounce', name: 'Bounce', cat: 'Motion' },
  { type: 'dropIn', name: 'Drop In', cat: 'Motion' },
  { type: 'elastic', name: 'Pop (Elastic)', cat: 'Motion' },
  { type: 'shake', name: 'Shake', cat: 'Motion' },
  { type: 'wipeLeft', name: 'Wipe Left', cat: 'Wipe & Shape' },
  { type: 'wipeRight', name: 'Wipe Right', cat: 'Wipe & Shape' },
  { type: 'wipeUp', name: 'Wipe Up', cat: 'Wipe & Shape' },
  { type: 'wipeDown', name: 'Wipe Down', cat: 'Wipe & Shape' },
  { type: 'wipeDiag', name: 'Diagonal Wipe', cat: 'Wipe & Shape' },
  { type: 'clockWipe', name: 'Clock Wipe', cat: 'Wipe & Shape' },
  { type: 'barnDoor', name: 'Barn Doors', cat: 'Wipe & Shape' },
  { type: 'barnDoorV', name: 'Barn Doors Vertical', cat: 'Wipe & Shape' },
  { type: 'blinds', name: 'Blinds', cat: 'Wipe & Shape' },
  { type: 'iris', name: 'Iris Round', cat: 'Wipe & Shape' },
  { type: 'diamond', name: 'Diamond', cat: 'Wipe & Shape' },
  { type: 'circleCorner', name: 'Corner Circle', cat: 'Wipe & Shape' },
  { type: 'glitch', name: 'Glitch', cat: 'Stylized' },
  { type: 'pixelate', name: 'Pixelate', cat: 'Stylized' },
  { type: 'lightLeak', name: 'Light Leak', cat: 'Stylized' },
  { type: 'typewriter', name: 'Typewriter', cat: 'Text', textOnly: true },
  { type: 'wordByWord', name: 'Word by Word', cat: 'Text', textOnly: true },
  { type: 'rise', name: 'Rise', cat: 'Text' },
  { type: 'tracking', name: 'Tracking', cat: 'Text', textOnly: true },
  { type: 'flicker', name: 'Neon Flicker', cat: 'Text' },
];

export const BLEND_MODES: { v: BlendMode; name: string }[] = [
  { v: 'source-over', name: 'Normal' },
  { v: 'multiply', name: 'Multiply' },
  { v: 'screen', name: 'Screen' },
  { v: 'overlay', name: 'Overlay' },
  { v: 'darken', name: 'Darken' },
  { v: 'lighten', name: 'Lighten' },
  { v: 'color-dodge', name: 'Color Dodge' },
  { v: 'color-burn', name: 'Color Burn' },
  { v: 'hard-light', name: 'Hard Light' },
  { v: 'soft-light', name: 'Soft Light' },
  { v: 'difference', name: 'Difference' },
  { v: 'exclusion', name: 'Exclusion' },
  { v: 'hue', name: 'Hue' },
  { v: 'saturation', name: 'Saturation' },
  { v: 'color', name: 'Color' },
  { v: 'luminosity', name: 'Luminosity' },
];

export const FONTS = ['Inter', 'Montserrat', 'Poppins', 'Bebas Neue', 'Anton', 'Oswald', 'Playfair Display', 'Roboto Mono', 'Pacifico', 'Permanent Marker', 'Arial', 'Georgia', 'Impact', 'Courier New'];

export interface TextPreset {
  name: string;
  style: Partial<TextStyle>;
  props?: Record<string, number>;
  transIn?: TransitionType;
  transOut?: TransitionType;
}

export const TEXT_PRESETS: TextPreset[] = [
  { name: 'Title', style: { content: 'Big Title', size: 150, weight: 800 }, transIn: 'fade', transOut: 'fade' },
  { name: 'Subtitle', style: { content: 'Subtitle text', size: 64, weight: 500 }, props: { y: 380 }, transIn: 'fade', transOut: 'fade' },
  {
    name: 'Lower Third',
    style: { content: 'Daniel Dziubek\nFozmu Studios', size: 54, weight: 700, align: 'left', boxEnabled: true, boxColor: 'rgba(19,212,124,0.92)', boxRadius: 8, boxPadding: 22 },
    props: { x: -560, y: 330 },
    transIn: 'slideRight',
    transOut: 'slideLeft',
  },
  { name: 'Caption', style: { content: 'This is a caption', size: 58, weight: 700, boxEnabled: true, boxColor: 'rgba(0,0,0,0.7)', boxRadius: 10, boxPadding: 18 }, props: { y: 400 } },
  { name: 'Outline', style: { content: 'OUTLINE', font: 'Anton', size: 180, weight: 400, color: 'rgba(0,0,0,0)', strokeColor: '#ffffff', strokeWidth: 3 }, transIn: 'zoomOut' },
  { name: 'Neon', style: { content: 'NEON', font: 'Montserrat', size: 160, weight: 900, color: '#ffffff', shadowColor: '#ff2bd6', shadowBlur: 40, shadowY: 0 }, transIn: 'blur' },
  { name: 'Cinematic', style: { content: 'C I N E M A T I C', font: 'Oswald', size: 90, weight: 400, letterSpacing: 18 }, transIn: 'fade', transOut: 'fade' },
  { name: 'Impact Meme', style: { content: 'WHEN THE EDIT HITS', font: 'Anton', size: 120, weight: 400, strokeWidth: 6, strokeColor: '#000', uppercase: true }, props: { y: -400 } },
  { name: 'Handwritten', style: { content: 'with love', font: 'Pacifico', size: 120, weight: 400 }, transIn: 'wipeRight' },
  { name: 'Typewriter', style: { content: 'Once upon a time...', font: 'Roboto Mono', size: 72, weight: 400 }, transIn: 'typewriter' },
  { name: 'Bold Social', style: { content: 'WAIT FOR IT', font: 'Poppins', size: 110, weight: 900, color: '#ffe14d', strokeWidth: 5, strokeColor: '#000', shadowBlur: 0, shadowX: 6, shadowY: 6, shadowColor: '#000' }, transIn: 'zoomIn' },
  { name: 'Serif Elegant', style: { content: 'Chapter One', font: 'Playfair Display', size: 120, weight: 400, italic: true }, transIn: 'fade', transOut: 'fade' },
  { name: 'Word Reveal', style: { content: 'One word at a time', font: 'Montserrat', size: 96, weight: 800 }, transIn: 'wordByWord', transOut: 'fade' },
  { name: 'Neon Flicker', style: { content: 'OPEN LATE', font: 'Montserrat', size: 150, weight: 900, color: '#ffffff', shadowColor: '#00e5ff', shadowBlur: 45, shadowY: 0 }, transIn: 'flicker', transOut: 'flicker' },
  { name: 'Bounce Title', style: { content: 'BOOM!', font: 'Anton', size: 200, weight: 400, color: '#ffe14d', strokeWidth: 6, strokeColor: '#000' }, transIn: 'bounce', transOut: 'zoomOut' },
  { name: 'Glitch Title', style: { content: 'SYSTEM ERROR', font: 'Roboto Mono', size: 110, weight: 700, color: '#00ff9f' }, transIn: 'glitch', transOut: 'glitch' },
  { name: 'Tracking In', style: { content: 'S T O R Y', font: 'Oswald', size: 110, weight: 400 }, transIn: 'tracking', transOut: 'fade' },
  { name: 'Rise Caption', style: { content: 'Smooth rising caption', size: 64, weight: 600, boxEnabled: true, boxColor: 'rgba(0,0,0,0.6)', boxPadding: 18, boxRadius: 12 }, props: { y: 380 }, transIn: 'rise', transOut: 'rise' },
  { name: 'Pop Sticker', style: { content: 'NEW!', font: 'Poppins', size: 130, weight: 900, color: '#03160c', boxEnabled: true, boxColor: '#2aff98', boxPadding: 26, boxRadius: 40 }, props: { rotation: -8, x: 520, y: -300 }, transIn: 'elastic', transOut: 'elastic' },
  { name: 'Whip Title', style: { content: 'NEXT UP', font: 'Bebas Neue', size: 220, weight: 400 }, transIn: 'whipLeft', transOut: 'whipRight' },
  { name: 'Drop Title', style: { content: 'Drop It', font: 'Poppins', size: 160, weight: 900 }, transIn: 'dropIn', transOut: 'slideDown' },
  { name: 'Flip Card', style: { content: 'Chapter 2', font: 'Playfair Display', size: 130, weight: 700, boxEnabled: true, boxColor: 'rgba(255,255,255,0.92)', color: '#111', boxPadding: 30, boxRadius: 16 }, transIn: 'flipY', transOut: 'flipX' },
  { name: 'Shake Alert', style: { content: '⚠ WARNING', font: 'Anton', size: 140, weight: 400, color: '#ff3b3b', strokeWidth: 4, strokeColor: '#000' }, transIn: 'shake', transOut: 'fade' },
  { name: 'Zoom Blur', style: { content: 'IMPACT', font: 'Anton', size: 240, weight: 400 }, transIn: 'zoomBlur', transOut: 'zoomBlur' },
  { name: 'Spin In', style: { content: 'Spin!', font: 'Pacifico', size: 160, weight: 400 }, transIn: 'swirl', transOut: 'spin' },
  { name: 'Lower Third Wipe', style: { content: 'Fozmu Studios\nVideo Editor', size: 54, weight: 700, align: 'left', boxEnabled: true, boxColor: 'rgba(19,212,124,0.92)', color: '#03160c', boxRadius: 8, boxPadding: 22 }, props: { x: -560, y: 330 }, transIn: 'wipeRight', transOut: 'wipeLeft' },
];

export const textStyle = (s: Partial<TextStyle>): TextStyle => ({ ...DEFAULT_TEXT, ...s });

export const RESOLUTIONS: { name: string; w: number; h: number }[] = [
  { name: '4K UHD (3840×2160)', w: 3840, h: 2160 },
  { name: '1440p (2560×1440)', w: 2560, h: 1440 },
  { name: '1080p HD (1920×1080)', w: 1920, h: 1080 },
  { name: '720p HD (1280×720)', w: 1280, h: 720 },
  { name: 'Vertical 9:16 (1080×1920)', w: 1080, h: 1920 },
  { name: 'Square 1:1 (1080×1080)', w: 1080, h: 1080 },
  { name: 'Portrait 4:5 (1080×1350)', w: 1080, h: 1350 },
  { name: 'Cinema 2.39:1 (1920×804)', w: 1920, h: 804 },
];

export const FPS_OPTIONS = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];
