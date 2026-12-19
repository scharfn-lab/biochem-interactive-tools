// merge.js — pure functions for combining this laptop's pending changes with the copy on GitHub.
//
// The model: what the screen shows is always
//
//      view = applyOps(remoteDoc, pendingOps)
//
// where remoteDoc is the last copy read from GitHub and pendingOps are this laptop's changes
// that haven't been committed yet. When a write hits a conflict (a phone changed the file),
// store.js re-reads remoteDoc and calls applyOps again: phone edits to other items survive
// untouched, and for the same item the newer updatedAt wins. That's "merge by item id".
//
// Op shapes:
//   { op: 'put', item }                   add or replace the item with item.id
//   { op: 'del', id, at }                 remove the item (unless edited on GitHub after `at`)
//   { op: 'set', key, value, at }         settings.json: replace one top-level key
// Each op may carry `label: { verb, name }`, used only for the commit message.

/** Returns a new doc with the ops applied. Never mutates its inputs. */
export function applyOps(doc, ops) {
  if (!ops.length) return doc;
  const out = structuredClone(doc ?? {});

  for (const o of ops) {
    if (o.op === 'set') {
      out[o.key] = structuredClone(o.value);
      out.updatedAt = o.at;
      continue;
    }

    if (!Array.isArray(out.items)) out.items = [];
    const i = out.items.findIndex((it) => it.id === (o.op === 'put' ? o.item.id : o.id));
    const current = i >= 0 ? out.items[i] : null;

    if (o.op === 'put') {
      // Someone edited this item on GitHub after our change was made: theirs wins.
      if (current && newer(current.updatedAt, o.item.updatedAt)) continue;
      if (current) out.items[i] = structuredClone(o.item);
      else out.items.push(structuredClone(o.item));
    } else if (o.op === 'del') {
      if (!current) continue;
      if (newer(current.updatedAt, o.at)) continue; // edited after we deleted it: keep it
      out.items.splice(i, 1);
    }
  }
  return out;
}

function newer(a, b) {
  return Boolean(a && b && a > b); // ISO strings compare correctly as text
}

/**
 * A readable commit message for a batch of ops on one file, e.g.
 *   "groceries: checked milk, eggs; added bread (laptop)"
 */
export function commitMessage(file, ops, device = 'laptop') {
  const byVerb = new Map();
  for (const o of ops) {
    const verb = o.label?.verb || (o.op === 'del' ? 'removed' : 'updated');
    const name = o.label?.name || o.item?.title || o.item?.item || o.item?.name || o.key || o.id || '';
    if (!byVerb.has(verb)) byVerb.set(verb, []);
    const names = byVerb.get(verb);
    if (name && !names.includes(name)) names.push(name);
  }
  const parts = [...byVerb].map(([verb, names]) => {
    const shown = names.slice(0, 5).join(', ');
    const more = names.length > 5 ? ` +${names.length - 5} more` : '';
    return names.length ? `${verb} ${shown}${more}` : verb;
  });
  return `${file}: ${parts.join('; ')} (${device})`;
}

