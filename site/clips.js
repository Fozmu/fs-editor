// Test footage: "Cappadocia 4K" by yasin ilcebay, CC BY 3.0, https://commons.wikimedia.org/wiki/File:Cappadocia_4K_-_TURKEY.webm (cut into shots, sound removed).
// The balloon in front of the green screen is rendered from this page's own 3D world.
const c = (id, name, dur, more) => ({ id, name, dur, src: `/media/${id}-1.mp4`, small: `/media/${id}-1-s.mp4`, strip: `/media/${id}-strip-1.jpg`, thumb: `/media/${id}-1.webp`, ...more });
export const CLIPS = [
  c('balloons', 'Balloons', 5.12, { card: [1.6, 2.8] }),        // card: where the test card sits that the tutorial asks you to cut out
  c('morning', 'Morning sky', 4.68), c('camel', 'Camel', 3.36), c('clouds', 'Clouds', 4.48),
  c('bazaar', 'Bazaar', 2.88), c('potter', 'Potter', 2.16), c('river', 'River', 2.28), c('town', 'Town', 6.4),
];
export const DAWN = c('dawn', 'Balloons', 3.92), CAVE = c('cave', 'Cave', 13.12), GREEN = c('green', 'Balloon', 5);
export const WALL = Array.from({ length: 24 }, (_, i) => `/media/wall/${String(i + 1).padStart(2, '0')}-1.webp`);
