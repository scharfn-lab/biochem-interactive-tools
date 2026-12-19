// people.js — who lives here, from settings.json → people. Nothing about the household is
// hard-coded in this public repo: names, colors and ids all come from the private data.

const FALLBACK_COLORS = ['#B8336A', '#1F6FB2'];
const FALLBACK_BOTH = '#6A4C9C';

/** [{ id, name, color }] for each person, in settings order. */
export function people(settings) {
  return (settings?.people || []).map((p, i) => ({ ...p, color: p.color || FALLBACK_COLORS[i % 2] }));
}

/** Everyone plus the shared "both" option, for assignee pickers and filters. */
export function assignees(settings) {
  return [...people(settings), { id: 'both', name: 'Both', color: settings?.bothColor || FALLBACK_BOTH }];
}

export function person(settings, id) {
  return assignees(settings).find((p) => p.id === id) || { id, name: id || 'Anyone', color: '#6B6B6B' };
}

export function personName(settings, id) {
  return person(settings, id).name;
}

export function personColor(settings, id) {
  return person(settings, id).color;
}
