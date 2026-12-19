// ui.js — small DOM helpers shared by the views: element builder, toasts with Undo,
// confirm sheets, steppers and the touch-keyboard fix.
//
// Views build DOM with h() rather than innerHTML, so text from the data files (which phones
// edit) is always treated as text, never as HTML.

/**
 * h('button', { class: 'btn', onclick: fn }, 'Save')
 * Props starting with "on" become listeners; `class`, `style` (string) and `dataset` are
 * handled; true/false booleans set or omit attributes. Children may be strings, nodes,
 * arrays or null.
 */
export function h(tag, props = {}, ...children) {
  const el = tag === 'svg' || props?.svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false || k === 'svg') continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value' && 'value' in el) el.value = v;
    else if (k === 'checked' && 'checked' in el) el.checked = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** An icon from the sprite in index.html, e.g. icon('check'). */
export function icon(name, extraClass = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `icon ${extraClass}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

// ── Toasts ───────────────────────────────────────────────────────────────────

/**
 * Shows a message at the bottom. With `undo`, shows an Undo button for `ms` milliseconds.
 * toast('Removed 3 items', { undo: () => restore() })
 */
export function toast(message, { undo, ms = undo ? 7000 : 3500 } = {}) {
  const host = document.getElementById('toasts');
  const box = h('div', { class: 'toast', role: 'status' }, h('span', {}, message));
  let timer;
  const close = () => { clearTimeout(timer); box.remove(); };
  if (undo) {
    box.append(h('button', { class: 'btn', type: 'button', onclick: () => { close(); undo(); } }, 'Undo'));
  }
  host.append(box);
  while (host.children.length > 3) host.firstElementChild.remove();
  timer = setTimeout(close, ms);
  return close;
}

// ── Sheets (modal dialogs) ───────────────────────────────────────────────────

/**
 * Opens a modal sheet. `build(close)` returns its content.
 * Resolves with whatever is passed to close(value) (undefined if dismissed).
 */
export function sheet(build, { label = 'Dialog' } = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'sheet', 'aria-label': label });
    let result;
    const close = (value) => { result = value; dlg.close(); };
    dlg.append(h('div', { class: 'sheet-body' }, build(close)));
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    // Tapping the dimmed backdrop closes it.
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(undefined); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** A yes/no confirmation. Resolves true only if the confirm button is tapped. */
export function confirmSheet({ title, body = '', confirm = 'Confirm', danger = false }) {
  return sheet((close) => [
    h('h2', {}, title),
    body && h('p', { class: 'muted' }, body),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(false) }, 'Cancel'),
      h('button', { class: `btn ${danger ? 'btn-danger' : ''}`, type: 'button', onclick: () => close(true) }, confirm)),
  ], { label: title }).then(Boolean);
}

// ── Stepper ──────────────────────────────────────────────────────────────────

/** − value + control. onChange(newValue) runs on each tap. */
export function stepper({ value = 1, min = 0, max = 99, step = 1, format = String, label = 'Amount', onChange }) {
  const out = h('output', { 'aria-live': 'polite' }, format(value));
  const set = (v) => {
    value = Math.min(max, Math.max(min, Math.round(v * 100) / 100));
    out.textContent = format(value);
    onChange?.(value);
  };
  return h('div', { class: 'stepper', role: 'group', 'aria-label': label },
    h('button', { type: 'button', 'aria-label': `Less ${label}`, onclick: () => set(value - step) }, icon('minus')),
    out,
    h('button', { type: 'button', 'aria-label': `More ${label}`, onclick: () => set(value + step) }, icon('plus')));
}

// ── Touch keyboard ───────────────────────────────────────────────────────────

/**
 * The Windows touch keyboard covers the bottom of the screen. When a text field gets focus,
 * scroll it toward the middle of whatever scrolls around it, after the keyboard has opened.
 */
export function keepFocusedFieldVisible() {
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!el.matches?.('input, textarea, select')) return;
    setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
  });
}

export function isTouchScreen() {
  return matchMedia('(pointer: coarse)').matches;
}
