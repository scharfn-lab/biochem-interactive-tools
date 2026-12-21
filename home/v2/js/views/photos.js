// views/photos.js (draft v2) — a slideshow of the shared Google Photos album. photos.json is
// written by the data repo's Refresh photos Action (every 6 hours); this page only reads it.
// One big photo (advances every 10 s, ‹ › to step, pause), and a strip of thumbnails to jump.

import { h, icon } from '../../../js/ui.js';

export const title = 'Photos';
export const files = ['photos'];
const ADVANCE_MS = 10 * 1000;
const ui = { index: 0, playing: true, scroll: 0 }; // survives re-renders and tab switches

/** Google's image server sizes on request: "=w1920-h1080" fits a box, "-c" crops to it. */
export function sized(url, w, h, crop = false) {
  return /^https:\/\/lh3\.googleusercontent\.com\//.test(url) ? `${url}=w${w}-h${h}${crop ? '-c' : ''}` : url;
}

/** Newest first when the album says when photos were taken; album order otherwise. */
export function ordered(items) {
  return [...items].sort((a, b) => (b.taken || '').localeCompare(a.taken || ''));
}

export function render(root, { store }) {
  const doc = store.doc('photos') || {};
  const items = ordered(doc.items || []);
  root.classList.add('v2-photos');

  if (!items.length) {
    root.append(h('section', { class: 'card ph-empty' },
      h('h2', {}, 'No photos yet'),
      h('p', {}, 'Photos come from a shared Google Photos album. Once it’s connected (see “Photos” in SETUP.md), they show up here within 6 hours, or right away if you run “Refresh photos” in the data repo’s Actions tab.'),
      doc.error ? h('p', { class: 'muted' }, `Last check: ${doc.error}`) : null));
    return;
  }

  ui.index = Math.min(ui.index, items.length - 1);
  const img = h('img', { class: 'ph-img', alt: '', referrerpolicy: 'no-referrer', decoding: 'async' });
  const counter = h('span', { class: 'ph-count' });
  const playBtn = h('button', { class: 'btn btn-quiet ph-play', type: 'button', onclick: () => { ui.playing = !ui.playing; restart(); paint(); } });
  const strip = h('div', { class: 'ph-strip', role: 'group', 'aria-label': 'All photos' }, items.map((p, i) => h('button', {
    class: 'ph-thumb', type: 'button', 'aria-label': `Photo ${i + 1} of ${items.length}`,
    onclick: () => { go(i); restart(); },
  }, h('img', { src: sized(p.url, 240, 180, true), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))));
  strip.addEventListener('scroll', () => { ui.scroll = strip.scrollLeft; }, { passive: true });

  const preload = new Image();
  preload.referrerPolicy = 'no-referrer';
  function paint() {
    const p = items[ui.index];
    img.src = sized(p.url, 1920, 1080);
    img.alt = `Photo ${ui.index + 1} of ${items.length}`;
    counter.textContent = `${ui.index + 1} / ${items.length}`;
    playBtn.replaceChildren(ui.playing ? 'Pause' : 'Play');
    playBtn.setAttribute('aria-pressed', String(!ui.playing));
    strip.querySelectorAll('.ph-thumb').forEach((b, i) => b.classList.toggle('is-current', i === ui.index));
    preload.src = sized(items[(ui.index + 1) % items.length].url, 1920, 1080);
  }
  function go(i) {
    ui.index = (i + items.length) % items.length;
    paint();
    const cur = strip.children[ui.index];
    if (cur) strip.scrollTo({ left: cur.offsetLeft - strip.clientWidth / 2 + cur.clientWidth / 2, behavior: 'smooth' });
  }
  let timer;
  function restart() {
    clearInterval(timer);
    if (ui.playing && items.length > 1) timer = setInterval(() => go(ui.index + 1), ADVANCE_MS);
  }

  root.append(
    h('div', { class: 'ph-stage' },
      img,
      h('button', { class: 'ph-nav ph-prev', type: 'button', 'aria-label': 'Previous photo', onclick: () => { go(ui.index - 1); restart(); } }, '‹'),
      h('button', { class: 'ph-nav ph-next', type: 'button', 'aria-label': 'Next photo', onclick: () => { go(ui.index + 1); restart(); } }, '›')),
    h('div', { class: 'ph-bar' }, playBtn, counter,
      doc.ok === false && doc.error ? h('span', { class: 'ph-warn' }, icon('cloud'), 'Couldn’t refresh the album; showing the last photos.') : null),
    strip);
  paint();
  restart();
  setTimeout(() => { if (strip.isConnected) strip.scrollLeft = ui.scroll; }, 0);
  return () => clearInterval(timer);
}
