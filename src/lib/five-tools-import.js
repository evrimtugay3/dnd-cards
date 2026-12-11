const items = ['item', 'baseitem', 'magicvariant', 'itemGroup'];
const referenceCollections = {
  refClassFeature: 'classFeature',
  refSubclassFeature: 'subclassFeature',
  refOptionalfeature: 'optionalfeature',
  refFeat: 'feat',
  refItemEntry: 'itemEntry',
};
const supportedCollections = new Set([...items, ...Object.values(referenceCollections), 'spell']);
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const array = value => Array.isArray(value) ? value : value == null ? [] : [value];
const normalize = value => String(value ?? '').trim().toLowerCase();
const keyFor = (...parts) => parts.map(normalize).join('|');
const sourceOf = record => record.source ?? record.inherits?.source;

function entityKey(collection, record) {
  return keyFor(
    collection, record.name, sourceOf(record),
    ...(collection === 'classFeature' || collection === 'subclassFeature' ? [record.className, record.classSource || 'PHB', record.level] : []),
    ...(collection === 'subclassFeature' ? [record.subclassShortName, record.subclassSource || 'PHB'] : []),
  );
}

function replaceText(value, { replace, with: substitute, flags, props }) {
  if (typeof replace !== 'string' || !replace || typeof substitute !== 'string') return value;
  const selected = Array.isArray(props) ? props.filter(prop => prop == null || typeof prop === 'string') : [];
  const regexSafeLiteral = replace.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(regexSafeLiteral, typeof flags === 'string' && flags.includes('i') ? 'gi' : 'g');
  function visit(value, field) {
    if (typeof value === 'string') return !selected.length || selected.includes(field) ? value.replace(pattern, () => substitute) : value;
    if (Array.isArray(value)) return value.map(item => visit(item, field));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item, key)]));
    return value;
  }
  return visit(value, null);
}

function arraySelector(entries, selector) {
  if (typeof selector === 'string') return entries.findIndex(entry => entry === selector || entry?.name === selector);
  if (Number.isInteger(selector?.index)) return selector.index;
  if (typeof selector?.regex !== 'string') return -1;
  // The common exact and anchored selectors can be handled without executing a pattern from a file.
  const raw = selector.regex;
  const start = raw.startsWith('^');
  const end = raw.endsWith('$');
  const literal = raw.slice(start ? 1 : 0, end ? -1 : undefined);
  return entries.findIndex(entry => {
    const text = typeof entry === 'string' ? entry : entry?.name;
    if (typeof text !== 'string') return false;
    if (start && end) return text === literal;
    if (start) return text.startsWith(literal);
    if (end) return text.endsWith(literal);
    return text.includes(literal);
  });
}

function applyArrayEdit(value, edit) {
  const entries = Array.isArray(value) ? value : [];
  const items = array(edit.items);
  if (edit.mode === 'prependArr') return [...items, ...entries];
  if (edit.mode === 'appendArr') return [...entries, ...items];
  if (edit.mode === 'appendIfNotExistsArr') {
    const seen = new Set(entries.map(entry => JSON.stringify(entry)));
    return [...entries, ...items.filter(item => {
      const key = JSON.stringify(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })];
  }
  if (edit.mode === 'insertArr') {
    const index = Number.isInteger(edit.index) ? edit.index : entries.length;
    return [...entries.slice(0, index), ...items, ...entries.slice(index)];
  }
  if (edit.mode === 'removeArr') {
    const targets = array(edit.names ?? edit.items);
    return entries.filter(entry => !targets.some(target => target === entry || target === entry?.name));
  }
  if (edit.mode === 'replaceArr' || edit.mode === 'replaceOrAppendArr') {
    const index = arraySelector(entries, edit.replace);
    if (index < 0 || index >= entries.length) return edit.mode === 'replaceOrAppendArr' ? [...entries, ...items] : value;
    return [...entries.slice(0, index), ...items, ...entries.slice(index + 1)];
  }
  return value;
}

function applyCopyEdit(record, path, edit) {
  if (edit?.mode === 'setProp' && typeof edit.prop === 'string') path = [path, edit.prop].filter(part => part && part !== '_').join('.');
  const fields = path.split('.');
  if (fields.some(field => unsafeKeys.has(field))) return;
  if (path === '*' && edit?.mode === 'replaceTxt') {
    for (const field of ['entries', 'entriesHigherLevel', 'additionalEntries']) record[field] = replaceText(record[field], edit);
    return;
  }
  if (!path || path === '_' || path === '*') return;
  let owner = record;
  for (const field of fields.slice(0, -1)) {
    if (!owner[field] || typeof owner[field] !== 'object') {
      if (edit?.mode !== 'setProp') return;
      owner[field] = {};
    }
    owner = owner[field];
  }
  const field = fields.at(-1);
  if (edit === 'remove' || edit?.mode === 'remove') delete owner[field];
  else if (edit?.mode === 'setProp') owner[field] = edit.value;
  else if (edit?.mode === 'replaceTxt') owner[field] = replaceText(owner[field], edit);
  else if (edit && typeof edit === 'object') owner[field] = applyArrayEdit(owner[field], edit);
}

function featureRefRecord(collection, uid) {
  const [name, className, classSourceValue, fourth, fifth, sixth, seventh] = uid.split('|').map(part => part.trim());
  const classSource = classSourceValue || 'PHB';
  if (collection === 'classFeature') return { name, className, classSource, level: Number(fourth), source: fifth || classSource };
  const subclassSource = fifth || 'PHB';
  return { name, className, classSource, subclassShortName: fourth, subclassSource, level: Number(sixth), source: seventh || subclassSource };
}

/** Resolve content exclusively from records supplied in the same file selection. */
export function createImportResolver(documents) {
  const byKey = new Map();
  const byName = new Map();
  const memo = new WeakMap();
  for (const document of documents) {
    if (!document || typeof document !== 'object') continue;
    for (const [collection, records] of Object.entries(document)) {
      if (!supportedCollections.has(collection) || !Array.isArray(records)) continue;
      for (const row of records) {
        if (!row || typeof row.name !== 'string') continue;
        const key = entityKey(collection, row);
        const candidate = byKey.get(key);
        if (!candidate || (!candidate.entries && row.entries)) byKey.set(key, row);
        const label = keyFor(collection, row.name);
        const matches = byName.get(label) || new Map();
        matches.set(key, row);
        byName.set(label, matches);
      }
    }
  }

  function findRecord(collection, name, source, owner, explicitSource) {
    if (!name) return undefined;
    const lookup = byName.get(keyFor(collection, name));
    if (explicitSource) return byKey.get(entityKey(collection, { name, source }));
    for (const candidate of [source, sourceOf(owner ?? {}), 'PHB', 'DMG']) {
      if (!candidate) continue;
      const record = byKey.get(entityKey(collection, { name, source: candidate }));
      if (record) return record;
    }
    return lookup?.size === 1 ? lookup.values().next().value : undefined;
  }

  function resolve(collection, record, visiting = new Set()) {
    if (!record?._copy) return record;
    if (memo.has(record)) return memo.get(record);
    if (visiting.has(record) || visiting.size >= 40) return record;
    const copy = record._copy;
    const targetKey = entityKey(collection, { ...record, ...copy, source: copy.source ?? sourceOf(record) });
    let target = byKey.get(targetKey);
    if (!target && items.includes(collection)) {
      target = items.map(item => byKey.get(entityKey(item, { ...record, ...copy, source: copy.source ?? sourceOf(record) }))).find(Boolean);
    }
    if (!target || target === record) return record;
    visiting.add(record);
    const inherited = resolve(collection, target, visiting);
    visiting.delete(record);
    if (inherited._copy) return record;
    const merged = { ...structuredClone(inherited), ...structuredClone(record) };
    if (inherited.inherits && record.inherits) merged.inherits = { ...structuredClone(inherited.inherits), ...structuredClone(record.inherits) };
    for (const [path, edits] of Object.entries(structuredClone(copy._mod ?? {}))) {
      for (const edit of array(edits)) applyCopyEdit(merged, path, edit);
    }
    delete merged._copy;
    memo.set(record, merged);
    return merged;
  }

  function item(uid, owner) {
    const [name, source] = String(uid ?? '').split('|').map(part => part.trim());
    for (const collection of items) {
      const record = findRecord(collection, name, source, owner, Boolean(source));
      if (record) return resolve(collection, record);
    }
    return undefined;
  }

  function reference(collection, uid, owner) {
    if (typeof uid !== 'string' || !uid.trim()) return undefined;
    if (collection === 'classFeature' || collection === 'subclassFeature') {
      const identity = featureRefRecord(collection, uid);
      const record = byKey.get(entityKey(collection, identity));
      return record ? { key: entityKey(collection, record), record: resolve(collection, record) } : undefined;
    }
    const [name, source] = uid.split('|').map(part => part.trim());
    const record = findRecord(collection, name, source, owner, Boolean(source));
    return record ? { key: entityKey(collection, record), record: resolve(collection, record) } : undefined;
  }

  return { resolve, reference, item, key: entityKey };
}

export function importReferenceInfo(entry) {
  const collection = referenceCollections[entry?.type];
  if (!collection) return null;
  const uid = entry[collection] ?? (collection === 'optionalfeature' ? entry.optionalFeature : undefined);
  return typeof uid === 'string' ? { collection, uid } : null;
}

export function importReferenceIds(collection, type, raw, name, subclass, edition) {
  if (!raw.source) return [];
  const publicType = collection === 'optionalfeature' ? 'optionalFeature' : type;
  // A standalone source file may omit the edition metadata present in the full public index.
  const editions = [edition, edition === '2024' ? '2014' : '2024'];
  const subclassNames = new Set([subclass, raw.subclassShortName].filter(Boolean));
  if (!subclassNames.size) subclassNames.add(undefined);
  return editions.flatMap(year => [...subclassNames].map(subclassName => {
    const values = [year, publicType, raw.source, name, raw.className, raw.classSource, subclassName, raw.subclassSource, raw.pantheon, raw.level]
      .filter(value => value != null);
    return `5etools:${values.map(value => encodeURIComponent(String(value).toLowerCase())).join(':')}`;
  }));
}
