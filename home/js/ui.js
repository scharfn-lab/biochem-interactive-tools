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
    let done = false;
    // Finish straight away rather than waiting for the dialog's "close" event, which isn't
    // always delivered (seen in headless Edge). The event still covers the Esc key.
    const finish = (value) => {
      if (done) return;
      done = true;
      dlg.remove();
      resolve(value);
    };
    const close = (value) => { if (dlg.open) dlg.close(); finish(value); };
    dlg.append(h('div', { class: 'sheet-body' }, build(close)));
    dlg.addEventListener('close', () => finish(undefined));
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
  setUpTouchKeyboard();
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!el.matches?.('input, textarea, select')) return;
    setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
  });
}

export function isTouchScreen() {
  return matchMedia('(pointer: coarse)').matches;
}

// ── Segmented buttons (one choice from a few) ────────────────────────────────

/**
 * A row of big buttons where exactly one is selected.
 * options: [{ value, label, color? }]. onChange(value) runs on each tap.
 */
export function segmented({ options, value, label, onChange }) {
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
  const buttons = options.map((o) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(o.value === value),
    style: o.color ? `--who:${o.color}` : null,
    class: o.color ? 'has-color' : null,
    onclick: () => {
      value = o.value;
      for (const b of buttons) b.setAttribute('aria-checked', String(b === buttons[options.indexOf(o)]));
      onChange?.(value);
    },
  }, o.color ? h('span', { class: 'dot', 'aria-hidden': 'true' }) : null, o.label));
  group.append(...buttons);
  return group;
}

// ── Text box with tap-to-fill suggestions ────────────────────────────────────

/**
 * An input plus a row of suggestion chips that match what's typed (from history), so a few
 * letters and one tap usually do. onSubmit(text) runs on Enter, the Add button or a chip tap.
 */
export function suggestInput({ placeholder, label, suggestions, onSubmit, buttonLabel = 'Add', max = 8, key, showWhenEmpty = false }) {
  const input = h('input', {
    class: 'input', type: 'text', placeholder, 'aria-label': label, 'data-focus-key': key || label,
    autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', spellcheck: 'true',
  });
  const chips = h('div', { class: 'chips suggest-chips', 'aria-label': 'Suggestions' });
  const submit = (text) => {
    const t = String(text).trim();
    if (!t) return;
    onSubmit(t);
    input.value = '';
    refresh();
  };
  const refresh = () => {
    const q = input.value.trim().toLowerCase();
    const all = q || showWhenEmpty ? suggestions() : [];
    const starts = all.filter((s) => !q || s.toLowerCase().startsWith(q));
    const contains = q ? all.filter((s) => !s.toLowerCase().startsWith(q) && s.toLowerCase().includes(q)) : [];
    const shown = [...starts, ...contains].filter((s) => s.toLowerCase() !== q).slice(0, max);
    chips.replaceChildren(...shown.map((s) => h('button', { class: 'chip chip-suggest', type: 'button', onclick: () => submit(s) }, s)));
    chips.hidden = shown.length === 0;
  };
  input.addEventListener('input', refresh);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(input.value); } });
  const wrap = h('div', { class: 'suggest' },
    h('div', { class: 'input-row' }, input,
      h('button', { class: 'btn', type: 'button', onclick: () => submit(input.value) }, icon('plus'), buttonLabel)),
    chips);
  refresh();
  wrap.input = input;
  wrap.refresh = refresh;
  return wrap;
}

// ── Swipe right to complete ──────────────────────────────────────────────────

/**
 * Lets a row be swiped right to complete it (tap still works too). Vertical scrolling is
 * left alone: the row only moves once the finger travels sideways more than up/down.
 */
export function swipeToComplete(row, onComplete) {
  let startX = 0, startY = 0, dx = 0, active = false, decided = false, horizontal = false, id = null;
  const threshold = () => Math.min(160, row.offsetWidth * 0.3);
  row.classList.add('swipeable');
  row.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // The row's main area is itself a button (tap to edit), so a swipe may start on it.
    // Only the other controls in the row (the checkbox, links, inputs) opt out.
    const control = e.target.closest('button, a, input');
    if (control && !control.classList.contains('row-main')) return;
    active = true; decided = false; horizontal = false; dx = 0;
    startX = e.clientX; startY = e.clientY; id = e.pointerId;
  });
  row.addEventListener('pointermove', (e) => {
    if (!active || e.pointerId !== id) return;
    const mx = e.clientX - startX, my = e.clientY - startY;
    if (!decided && Math.hypot(mx, my) > 10) {
      decided = true;
      horizontal = Math.abs(mx) > Math.abs(my) * 1.3 && mx > 0;
      if (horizontal) { try { row.setPointerCapture(id); } catch { /* pointer already gone */ } }
      else active = false;
    }
    if (!horizontal) return;
    dx = Math.max(0, mx);
    row.style.transform = `translateX(${dx}px)`;
    row.classList.toggle('swipe-ready', dx > threshold());
  });
  const end = () => {
    if (!active) return;
    active = false;
    const done = horizontal && dx > threshold();
    row.style.transform = '';
    row.classList.remove('swipe-ready');
    if (horizontal) swallowNextClick = true; // a sideways drag is never also a tap
    if (done) onComplete();
  };
  let swallowNextClick = false;
  row.addEventListener('click', (e) => {
    if (!swallowNextClick) return;
    swallowNextClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
  row.addEventListener('pointerdown', () => { swallowNextClick = false; }, true);
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
}

// ── Fit a list into a fixed-height card ──────────────────────────────────────

/**
 * Hides the list items that don't fit in `list`'s box and fills `more` with "+N more".
 * Used on the home screen, which must never scroll. Re-runs on resize.
 */
export function fitList(list, more, moreText = (n) => (n ? `+${n} more` : '')) {
  const fit = () => {
    const items = [...list.children];
    for (const li of items) li.hidden = false;
    more.textContent = '';
    const limit = list.getBoundingClientRect().bottom;
    let hidden = 0;
    for (const li of items) {
      if (hidden || li.getBoundingClientRect().bottom > limit + 1) { li.hidden = true; hidden++; }
    }
    more.textContent = moreText(hidden) || '';
  };
  requestAnimationFrame(fit);
  const ro = new ResizeObserver(() => fit());
  ro.observe(list);
  return () => ro.disconnect();
}

// ── Windows touch keyboard ───────────────────────────────────────────────────

/**
 * In Edge/Chrome on Windows the VirtualKeyboard API reports the touch keyboard's height,
 * exposed to CSS as env(keyboard-inset-height). base.css pads the view by that much, so the
 * focused field can always be scrolled above the keyboard instead of hidden behind it.
 */
export function setUpTouchKeyboard() {
  if (!('virtualKeyboard' in navigator)) return;
  navigator.virtualKeyboard.overlaysContent = true;
  navigator.virtualKeyboard.addEventListener('geometrychange', () => {
    const el = document.activeElement;
    if (el?.matches?.('input, textarea')) el.scrollIntoView({ block: 'center' });
  });
}
