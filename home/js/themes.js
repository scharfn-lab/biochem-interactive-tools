// themes.js — seasonal themes, chosen from today's date in America/New_York.
//
//  ┌─ EDIT HERE ─────────────────────────────────────────────────────────────┐
//  │ THEME_RANGES: which theme runs when. Dates are "MM-DD" (inclusive).      │
//  │ "memorialDay-4" means four days before Memorial Day (the last Monday of  │
//  │ May), worked out for each year, so no year is ever hard-coded.           │
//  │ A range may wrap past New Year (Dec 27 → Jan 31).                        │
//  └─────────────────────────────────────────────────────────────────────────┘
//
// Each theme has a palette (custom properties, applied to <html>), a decoration recipe
// (shapes drifting in #decor, behind every card and button), a strip under the top bar,
// and an emblem beside the Home clock. tests/themes.cases.js checks every date boundary and
// every palette's contrast. The birthday themes are generic here: whose birthday each one
// is, and the banner name, come from the private settings.json (people[].theme).

import { todayISO, addDays, weekday, daysBetween, ymd } from './schema.js';

export const THEME_RANGES = [
  { id: 'christmas',    label: 'Christmas',        start: '12-01',         end: '12-26' },
  { id: 'newYear',      label: 'New Year',         start: '12-27',         end: '01-31' },
  { id: 'valentines',   label: 'Valentine’s',      start: '02-01',         end: '02-29' },
  { id: 'stPatricks',   label: 'St. Patrick’s',    start: '03-01',         end: '03-31' },
  { id: 'birthdayA',    label: 'Birthday (April)', start: '04-01',         end: '04-30' },
  { id: 'birthdayB',    label: 'Birthday (May)',   start: '05-01',         end: 'memorialDay-4' }, // through the Thursday before
  { id: 'summer',       label: 'Summer',           start: 'memorialDay-3', end: '08-31' },         // from the Friday before
  { id: 'halloween',    label: 'Halloween',        start: '09-01',         end: '10-31' },
  { id: 'thanksgiving', label: 'Thanksgiving',     start: '11-01',         end: '11-30' },
];

export const THEME_IDS = THEME_RANGES.map((r) => r.id);

// ── Date logic (pure) ────────────────────────────────────────────────────────

/** Memorial Day: the last Monday of May, as "YYYY-MM-DD". */
export function memorialDay(year) {
  const may31 = ymd(year, 5, 31);
  return addDays(may31, -((weekday(may31) + 6) % 7)); // back to Monday
}

/** "MM-DD" for a range endpoint in a given year. */
export function resolvePoint(point, year) {
  const m = point.match(/^memorialDay([+-]\d+)?$/);
  if (m) return addDays(memorialDay(year), Number(m[1] || 0)).slice(5);
  return point;
}

/** The theme id for a "YYYY-MM-DD" date. */
export function pickTheme(iso) {
  const md = iso.slice(5);
  const year = Number(iso.slice(0, 4));
  for (const r of THEME_RANGES) {
    const start = resolvePoint(r.start, year);
    const end = resolvePoint(r.end, year);
    const inside = start <= end ? md >= start && md <= end : md >= start || md <= end;
    if (inside) return r.id;
  }
  return 'default';
}

/** The theme for right now, in New York time. */
export function themeForNow(now = new Date()) {
  return pickTheme(todayISO(now));
}

/** The theme to show: the settings override, or the date's theme. */
export function activeThemeId(settings, iso = todayISO()) {
  const o = settings?.theme?.override;
  return o && o !== 'auto' && THEME_IDS.includes(o) ? o : pickTheme(iso);
}

/** "Dec 27 – Jan 31", "May 1 – May 21" for this year's dates. */
export function rangeText(id, year) {
  const r = THEME_RANGES.find((x) => x.id === id);
  const fmt = (md) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${year}-${md === '02-29' && !isLeap(year) ? '02-28' : md}T12:00:00Z`));
  return `${fmt(resolvePoint(r.start, year))} – ${fmt(resolvePoint(r.end, year))}`;
}

function isLeap(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** A theme's display name; birthday themes use the person's name from settings. */
export function themeLabel(id, settings) {
  const who = (settings?.people || []).find((p) => p.theme === id);
  if (who) return `${who.name}’s birthday`;
  return THEME_RANGES.find((r) => r.id === id)?.label || 'Default';
}

/** The name to put in "Happy Birthday …!" today, or null. Feb 29 birthdays use Feb 28 in other years. */
export function birthdayToday(settings, iso) {
  const year = Number(iso.slice(0, 4));
  for (const p of settings?.people || []) {
    const b = p.birthday;
    if (!b) continue;
    const day = b.month === 2 && b.day === 29 && !isLeap(year) ? 28 : b.day;
    if (ymd(year, b.month, day) === iso) return p.name;
  }
  return null;
}

/** 0 → 1 across Sep 1 … Oct 31, so Halloween gets spookier as it nears. */
export function halloweenIntensity(iso) {
  const start = `${iso.slice(0, 4)}-09-01`;
  return Math.min(1, Math.max(0, daysBetween(start, iso) / 60));
}

// ── Palettes ─────────────────────────────────────────────────────────────────
// Cards stay light in every theme so lists read the same all year. Color lives in the
// background, the top and bottom bars, the accent and the decorations. Text that sits
// directly on the background uses onBg / onBgMuted (and base.css gives it a solid backing,
// so decorations never pass behind it).

const VARS = {
  bg: '--bg', onBg: '--on-bg', onBgMuted: '--on-bg-muted',
  surface: '--surface', surface2: '--surface-2', text: '--text', textMuted: '--text-muted', border: '--border',
  accent: '--accent', accentText: '--accent-text', accentSoft: '--accent-soft',
  topbarBg: '--topbar-bg', topbarText: '--topbar-text',
  navBg: '--nav-bg', navText: '--nav-text', navActiveBg: '--nav-active-bg', navActiveText: '--nav-active-text',
};

const frame = (bar, barText, activeBg, activeText, navText = barText) => ({
  topbarBg: bar, topbarText: barText, navBg: bar, navText, navActiveBg: activeBg, navActiveText: activeText,
});

export const PALETTES = {
  default: {
    bg: '#F6F2EA', onBg: '#1F1B16', onBgMuted: '#5A5249', surface: '#FFFFFF', surface2: '#F8F5EF',
    text: '#1F1B16', textMuted: '#5A5249', border: '#D9D0C1', accent: '#2F6F5E', accentText: '#FFFFFF', accentSoft: '#DCEBE5',
    ...frame('#F6F2EA', '#1F1B16', '#DCEBE5', '#22594A', '#5A5249'),
  },
  christmas: {
    bg: '#163A29', onBg: '#FFFFFF', onBgMuted: '#D5E6DA', surface: '#FFFFFF', surface2: '#F3F7F3',
    text: '#17231C', textMuted: '#4A5A50', border: '#CFDCD2', accent: '#B3202A', accentText: '#FFFFFF', accentSoft: '#FBE3E4',
    ...frame('#0F2A1D', '#FFFFFF', '#E9C46A', '#1A1A1A', '#D5E6DA'),
  },
  newYear: {
    bg: '#0E1B33', onBg: '#FFFFFF', onBgMuted: '#C9D3E6', surface: '#FFFFFF', surface2: '#F2F4F8',
    text: '#121A2B', textMuted: '#4A5568', border: '#D3D9E4', accent: '#22407A', accentText: '#FFFFFF', accentSoft: '#E4E9F3',
    ...frame('#08111F', '#FFFFFF', '#D4AF37', '#111111', '#C9D3E6'),
  },
  valentines: {
    bg: '#FBE9EE', onBg: '#3A0F1C', onBgMuted: '#6E2A3D', surface: '#FFFFFF', surface2: '#FFF5F7',
    text: '#2A1018', textMuted: '#6B3A47', border: '#F0CBD5', accent: '#A8123A', accentText: '#FFFFFF', accentSoft: '#FAD9E2',
    ...frame('#7E0F2E', '#FFFFFF', '#FAD9E2', '#7E0F2E', '#FBE3EA'),
  },
  stPatricks: {
    bg: '#EAF5EA', onBg: '#0F3B1F', onBgMuted: '#2F5E3C', surface: '#FFFFFF', surface2: '#F3FAF3',
    text: '#10261A', textMuted: '#3F5A49', border: '#C9E2CD', accent: '#1B7A3E', accentText: '#FFFFFF', accentSoft: '#D5EEDB',
    ...frame('#145C2E', '#FFFFFF', '#F4D35E', '#10261A', '#E3F3E6'),
  },
  birthdayA: {
    bg: '#F6EEFB', onBg: '#3B1F4F', onBgMuted: '#5E4470', surface: '#FFFFFF', surface2: '#FBF6FE',
    text: '#24142F', textMuted: '#5E4470', border: '#E3D2EF', accent: '#8E3FB5', accentText: '#FFFFFF', accentSoft: '#EBDDF5',
    ...frame('#6B2C8E', '#FFFFFF', '#FFD3E2', '#4A1E66', '#F3E8FA'),
  },
  birthdayB: {
    bg: '#E8F4F5', onBg: '#0D3B44', onBgMuted: '#2C5A63', surface: '#FFFFFF', surface2: '#F3FAFB',
    text: '#0E2429', textMuted: '#3D5A60', border: '#C7E0E3', accent: '#0F6E7A', accentText: '#FFFFFF', accentSoft: '#D3ECEF',
    ...frame('#0B4F5A', '#FFFFFF', '#F6C445', '#1B1B1B', '#DDF1F3'),
  },
  summer: {
    bg: '#E6F6FB', onBg: '#063A4F', onBgMuted: '#2A5B6E', surface: '#FFFFFF', surface2: '#F2FBFE',
    text: '#0B2530', textMuted: '#3B5966', border: '#C3E5F0', accent: '#0B6E99', accentText: '#FFFFFF', accentSoft: '#D2EEF8',
    ...frame('#0A5C80', '#FFFFFF', '#FFB703', '#1B1B1B', '#DDF3FB'),
  },
  halloween: {
    bg: '#2A1B3D', onBg: '#FFFFFF', onBgMuted: '#E3D5F2', surface: '#FFFFFF', surface2: '#F7F2FB',
    text: '#1E1428', textMuted: '#54456A', border: '#DDD0EA', accent: '#C2410C', accentText: '#FFFFFF', accentSoft: '#FFE4D1',
    ...frame('#140C1E', '#FFFFFF', '#F97316', '#140C1E', '#E3D5F2'),
  },
  thanksgiving: {
    bg: '#F7EBDD', onBg: '#4A2412', onBgMuted: '#6E3B1F', surface: '#FFFFFF', surface2: '#FFF8F0',
    text: '#2B170C', textMuted: '#6A4A36', border: '#EAD5BF', accent: '#A3441A', accentText: '#FFFFFF', accentSoft: '#F6DCC8',
    ...frame('#7A3414', '#FFFFFF', '#F2C14E', '#2B170C', '#F8E6D6'),
  },
};

/** WCAG contrast ratio between two "#RRGGBB" colors. */
export function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ── Decorations (pure recipe → list of shapes) ───────────────────────────────
// anim: fall | rise | drift (across) | twinkle (in place) | still

function recipe(id, intensity) {
  switch (id) {
    case 'christmas': return [{ shape: 'snow', count: 24, anim: 'fall', colors: ['#FFFFFF'], size: [10, 26], opacity: [0.45, 0.9], dur: [16, 30] }];
    case 'newYear': return [
      { shape: 'sparkle', count: 14, anim: 'twinkle', colors: ['#E8C766', '#F4E3A1', '#D9DEE7'], size: [10, 26], opacity: [0.6, 1], dur: [2.5, 5] },
      { shape: 'confetti', count: 12, anim: 'fall', colors: ['#E8C766', '#D9DEE7', '#FFFFFF'], size: [8, 14], opacity: [0.5, 0.85], dur: [18, 30], spin: 720 },
    ];
    case 'valentines': return [{ shape: 'heart', count: 16, anim: 'rise', colors: ['#E8798F', '#C9184A', '#FF8FAB'], size: [14, 34], opacity: [0.35, 0.6], dur: [18, 32] }];
    case 'stPatricks': return [
      { shape: 'shamrock', count: 14, anim: 'fall', colors: ['#3DA35D', '#2E8B4A', '#7CC48F'], size: [16, 32], opacity: [0.4, 0.7], dur: [20, 34], spin: 180 },
      { shape: 'sparkle', count: 5, anim: 'twinkle', colors: ['#E0B12E'], size: [12, 20], opacity: [0.6, 0.9], dur: [3, 5] },
    ];
    case 'birthdayA': return [
      { shape: 'balloon', count: 10, anim: 'rise', colors: ['#F28AB2', '#B990E0', '#FF9E80', '#F4C95D'], size: [30, 52], opacity: [0.55, 0.85], dur: [26, 42] },
      { shape: 'confetti', count: 14, anim: 'fall', colors: ['#F28AB2', '#B990E0', '#F4C95D', '#FF9E80'], size: [7, 12], opacity: [0.6, 0.9], dur: [14, 24], spin: 720 },
    ];
    case 'birthdayB': return [
      { shape: 'confetti', count: 18, anim: 'fall', colors: ['#2BB3C0', '#F6C445', '#F07167', '#1D3557'], size: [7, 13], opacity: [0.6, 0.9], dur: [14, 24], spin: 720 },
      { shape: 'star', count: 8, anim: 'twinkle', colors: ['#F6C445', '#2BB3C0'], size: [14, 26], opacity: [0.6, 0.95], dur: [2.5, 5] },
    ];
    case 'summer': return [
      { shape: 'sun', count: 1, anim: 'still', at: [88, 6], colors: ['#FFB703'], size: [150, 150], opacity: [0.45, 0.45] },
      { shape: 'bubble', count: 12, anim: 'rise', colors: ['#5BBFE0', '#8FD3EA'], size: [12, 30], opacity: [0.45, 0.75], dur: [16, 28] },
      { shape: 'citrus', count: 5, anim: 'fall', colors: ['#FFB703', '#FB8500', '#9ACD32'], size: [20, 32], opacity: [0.55, 0.8], dur: [26, 38], spin: 360 },
    ];
    case 'halloween': return [
      { shape: 'moon', count: 1, anim: 'still', at: [86, 8], colors: ['#F3E3B3'], size: [110, 110], opacity: [0.55 + 0.35 * intensity, 0.55 + 0.35 * intensity] },
      { shape: 'leaf', count: Math.round(11 - 5 * intensity), anim: 'fall', colors: ['#E8742A', '#C2571A', '#D99A2B'], size: [16, 28], opacity: [0.45, 0.75], dur: [20, 32], spin: 360 },
      { shape: 'bat', count: Math.round(2 + 10 * intensity), anim: 'drift', colors: ['#0D0714'], size: [26, 46], opacity: [0.75, 0.95], dur: [16, 30] },
      ...(intensity >= 0.8 ? [{ shape: 'web', count: 2, anim: 'still', at: [[0, 9], [93, 72]], colors: ['#D8CCE6'], size: [130, 130], opacity: [0.5, 0.5] }] : []),
    ];
    case 'thanksgiving': return [{ shape: 'leaf', count: 20, anim: 'fall', colors: ['#C2571A', '#D99A2B', '#8C3B12', '#E0A030'], size: [16, 32], opacity: [0.45, 0.8], dur: [18, 32], spin: 540 }];
    default: return [];
  }
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The shapes to draw for a theme: [{ shape, anim, x, y, size, color, opacity, dur, delay, sway, spin }].
 * x/y are percentages of the screen. The same seed always gives the same picture.
 */
export function decorFor(id, { intensity = 0.5, seed = 1 } = {}) {
  const rand = seeded(seed);
  const between = ([lo, hi]) => lo + (hi - lo) * rand();
  const out = [];
  for (const r of recipe(id, intensity)) {
    for (let i = 0; i < r.count; i++) {
      const at = Array.isArray(r.at?.[0]) ? r.at[i % r.at.length] : r.at;
      const dur = r.dur ? between(r.dur) : 0;
      out.push({
        shape: r.shape,
        anim: r.anim,
        x: at ? at[0] : Math.round(between([0, 96]) * 10) / 10,
        y: at ? at[1] : Math.round(between([0, 92]) * 10) / 10,
        size: Math.round(between(r.size)),
        color: r.colors[Math.floor(rand() * r.colors.length)],
        opacity: Math.round(between(r.opacity) * 100) / 100,
        dur: Math.round(dur * 10) / 10,
        delay: Math.round(-rand() * dur * 10) / 10, // negative: start mid-flight, already scattered
        sway: Math.round(between([-6, 6]) * 10) / 10,
        spin: Math.round((r.spin || 40) * (rand() < 0.5 ? -1 : 1)),
      });
    }
  }
  return out;
}

// ── Emblems beside the Home clock (our own fixed SVG, not data) ──────────────

const HEART = 'M50 88S12 64 8 38C5 20 18 10 30 10c9 0 15 5 20 13 5-8 11-13 20-13 12 0 25 10 22 28-4 26-42 50-42 50z';
const FLUTE = (dx) => `<path d="M${28 + dx} 14h20l-2 30a8 8 0 0 1-16 0z" fill="#F4E3A1"/><path d="M${29 + dx} 26h18l-1.2 18a8 8 0 0 1-15.6 0z" fill="#E2B84A"/><path d="M${38 + dx} 52v30M${29 + dx} 84h18" stroke="#8C96A8" stroke-width="4" stroke-linecap="round"/>`;

export const EMBLEMS = {
  christmas: `<path d="M50 12L72 42H62L80 64H66L86 88H14L34 64H20L38 42H28Z" fill="#1E6B45"/><rect x="44" y="88" width="12" height="9" rx="2" fill="#7A4A26"/><path d="M50 1l3.5 7.2 7.9 1.1-5.7 5.6 1.3 7.8L50 19l-7 3.7 1.3-7.8-5.7-5.6 7.9-1.1z" fill="#E9B824"/><circle cx="44" cy="48" r="4" fill="#D62839"/><circle cx="60" cy="58" r="4" fill="#E9B824"/><circle cx="38" cy="73" r="4" fill="#E9B824"/><circle cx="63" cy="79" r="4.5" fill="#D62839"/><circle cx="50" cy="66" r="3.5" fill="#FFFFFF" stroke="#C9D3CC"/>`,
  newYear: `<g transform="rotate(-14 38 60)">${FLUTE(0)}</g><g transform="rotate(14 62 60)">${FLUTE(24)}</g><circle cx="50" cy="9" r="3" fill="#E2B84A"/><circle cx="58" cy="3" r="2" fill="#8C96A8"/><circle cx="42" cy="4" r="2" fill="#E2B84A"/>`,
  valentines: `<path d="${HEART}" fill="#C9184A"/><path d="${HEART}" fill="#FF8FAB" transform="translate(64 0) scale(.36)"/>`,
  stPatricks: `<g fill="#2E9E4F">${[0, 120, 240].map((a) => `<path d="${HEART}" transform="rotate(${a} 50 46) translate(29 4) scale(.42)"/>`).join('')}</g><path d="M50 50q4 22 16 40" stroke="#1F7A3A" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="22" cy="84" r="9" fill="#E9B824"/><circle cx="22" cy="84" r="5.5" fill="none" stroke="#B8860B" stroke-width="1.5"/>`,
  birthdayA: `<path d="M30 60q5 14-2 36M54 53q-5 18 4 43M74 63q4 12-4 33" stroke="#8A7A99" stroke-width="1.6" fill="none"/><ellipse cx="30" cy="38" rx="17" ry="21" fill="#F28AB2"/><ellipse cx="54" cy="30" rx="18" ry="22" fill="#B990E0"/><ellipse cx="74" cy="44" rx="15" ry="19" fill="#F4C95D"/><ellipse cx="24" cy="30" rx="4" ry="7" fill="#fff" opacity=".45"/><ellipse cx="48" cy="21" rx="4" ry="7" fill="#fff" opacity=".45"/><ellipse cx="69" cy="37" rx="3.5" ry="6" fill="#fff" opacity=".45"/>`,
  birthdayB: `<rect x="14" y="42" width="72" height="50" rx="5" fill="#0F6E7A"/><rect x="8" y="31" width="84" height="15" rx="4" fill="#139AA8"/><rect x="45" y="31" width="10" height="61" fill="#F6C445"/><path d="M50 31c-8-14-26-16-24-4 2 8 16 6 24 4zM50 31c8-14 26-16 24-4-2 8-16 6-24 4z" fill="#F6C445"/><rect x="6" y="8" width="5" height="10" rx="1" fill="#F07167" transform="rotate(25 8 13)"/><rect x="86" y="12" width="5" height="10" rx="1" fill="#1D3557" transform="rotate(-30 88 17)"/><rect x="80" y="2" width="4" height="8" rx="1" fill="#2BB3C0" transform="rotate(15 82 6)"/>`,
  summer: `<circle cx="50" cy="42" r="19" fill="#FFB703"/><path d="M50 8v9M50 67v9M16 42h9M75 42h9M26 18l6 6M68 60l6 6M26 66l6-6M68 24l6-6" stroke="#FB8500" stroke-width="5" stroke-linecap="round"/><path d="M2 86c8-8 16-8 24 0s16 8 24 0 16-8 24 0 16 8 24 0v14H2z" fill="#0B8BC2"/><path d="M2 80c8-6 16-6 24 0s16 6 24 0 16-6 24 0 16 6 24 0" stroke="#8FD3EA" stroke-width="3" fill="none"/>`,
  halloween: `<path d="M50 24c-3-8-1-14 5-17" stroke="#3F6B2A" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="33" cy="58" rx="22" ry="30" fill="#E86A17"/><ellipse cx="67" cy="58" rx="22" ry="30" fill="#E86A17"/><ellipse cx="50" cy="58" rx="20" ry="32" fill="#F7882F"/><path d="M33 50l8-9 7 9zM52 50l8-9 7 9z" fill="#2A1B3D"/><path d="M31 66q19 18 38 0l-6 3-3-4-4 5-4-5-4 5-4-5-3 4z" fill="#2A1B3D"/>`,
  thanksgiving: `<path d="M50 6l7 16 12-6-3 16 16-2-9 13 13 6-18 8 4 12-16-6-4 14h-4l-4-14-16 6 4-12-18-8 13-6-9-13 16 2-3-16 12 6z" fill="#C2571A"/><path d="M50 30v66" stroke="#7A3414" stroke-width="3.5" stroke-linecap="round"/><path d="M50 50l-14-10M50 50l14-10M50 64l-16-4M50 64l16-4" stroke="#8C3B12" stroke-width="2" stroke-linecap="round"/>`,
};

// ── Applying a theme to the page ─────────────────────────────────────────────

let shown = { id: null, decorKey: null };

/** The theme currently on screen (Home's emblem asks for it). */
export function shownTheme() {
  return shown.id || 'default';
}

/** Fills an element with the emblem for the theme on screen (empty for the default theme). */
export function fillEmblem(el, id = shownTheme()) {
  el.dataset.themeEmblem = '';
  el.innerHTML = EMBLEMS[id] ? `<svg viewBox="0 0 100 100" aria-hidden="true">${EMBLEMS[id]}</svg>` : '';
}

/**
 * Puts a theme on screen: palette, data-theme (for the strip under the top bar),
 * decorations, Home emblem, birthday banner and the reduce-motion switch.
 * @param {object} o { id, settings, iso, preview }
 */
export function renderTheme({ id, settings, iso = todayISO(), preview = false }) {
  const root = document.documentElement;
  const palette = PALETTES[id] || PALETTES.default;
  for (const [key, value] of Object.entries(palette)) root.style.setProperty(VARS[key], value);
  root.dataset.theme = id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.topbarBg);

  const reduce = Boolean(settings?.display?.reduceMotion);
  document.body.classList.toggle('reduce-motion', reduce);

  // Decorations: rebuilt only when the theme (or Halloween's spookiness step) changes.
  const intensity = id === 'halloween' ? (preview ? 1 : halloweenIntensity(iso)) : 0.5;
  const decorKey = `${id}:${Math.round(intensity * 10)}`;
  if (decorKey !== shown.decorKey) {
    const host = document.getElementById('decor');
    if (host) host.replaceChildren(...decorFor(id, { intensity, seed: Number(iso.replaceAll('-', '')) }).map(decorElement));
    shown.decorKey = decorKey;
  }

  shown.id = id;
  for (const el of document.querySelectorAll('[data-theme-emblem]')) fillEmblem(el, id);

  // Birthday banner: on the day itself, or while previewing that person's theme.
  const banner = document.getElementById('banner');
  if (banner) {
    const previewName = preview ? (settings?.people || []).find((p) => p.theme === id)?.name : null;
    const name = previewName || (preview ? null : birthdayToday(settings, iso));
    banner.hidden = !name && !(preview && id.startsWith('birthday'));
    banner.textContent = name ? `🎂 Happy Birthday ${name}! 🎉` : '🎂 Happy Birthday! 🎉';
  }
}

function decorElement(d) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `d ${d.anim}`);
  svg.setAttribute('style', [
    `--l:${d.x}%`, `--t:${d.y}%`, `--x:${d.x}vw`, `--y:${d.y}vh`, `--s:${d.size}px`, `--c:${d.color}`, `--o:${d.opacity}`,
    `--dur:${d.dur}s`, `--delay:${d.delay}s`, `--sway:${d.sway}vw`, `--spin:${d.spin}deg`,
  ].join(';'));
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#d-${d.shape}`);
  svg.append(use);
  return svg;
}

// ── Keeping the right theme up (app.js calls this once) ──────────────────────

let previewing = null; // { timer, index, store, onStep, onEnd, ms } while "Preview all themes" runs

/** Applies the theme now, after settings changes, and when the date rolls over. */
export function startThemes(store) {
  const apply = () => {
    if (previewing) return;
    const iso = todayISO();
    renderTheme({ id: activeThemeId(store.settings(), iso), settings: store.settings(), iso });
  };
  apply();
  store.subscribe((names) => { if (names.includes('settings')) apply(); });
  let day = todayISO();
  setInterval(() => {
    if (todayISO() !== day) { day = todayISO(); apply(); }
  }, 60_000);
  return apply;
}

/**
 * "Preview all themes": shows each theme for `ms`, then returns to the normal one.
 * onStep(index, id) runs at each change and onEnd() when it finishes or is stopped.
 */
export function previewThemes(store, { ms = 6000, onStep, onEnd } = {}) {
  stopPreview();
  previewing = { timer: null, index: -1, store, onStep, onEnd, ms };
  nextPreview();
}

/** Skips to the next theme in a running preview. */
export function nextPreview() {
  const p = previewing;
  if (!p) return;
  clearTimeout(p.timer);
  p.index += 1;
  if (p.index >= THEME_IDS.length) { stopPreview(); return; }
  const id = THEME_IDS[p.index];
  renderTheme({ id, settings: p.store.settings(), preview: true });
  p.onStep?.(p.index, id);
  p.timer = setTimeout(nextPreview, p.ms);
}

/** Ends a running preview and puts the normal theme back (safe when none is running). */
export function stopPreview() {
  const p = previewing;
  if (!p) return;
  clearTimeout(p.timer);
  previewing = null;
  const iso = todayISO();
  renderTheme({ id: activeThemeId(p.store.settings(), iso), settings: p.store.settings(), iso });
  p.onEnd?.();
}
