import { createImportResolver, importReferenceIds, importReferenceInfo } from './five-tools-import.js';

const collectionTypes = {
  spell: 'spell',
  condition: 'condition',
  disease: 'condition',
  status: 'condition',
  feat: 'feat',
  classFeature: 'classFeature',
  subclassFeature: 'subclassFeature',
  optionalfeature: 'classFeature',
  item: 'item',
  baseitem: 'item',
  itemGroup: 'item',
  magicvariant: 'item',
};

const papers = {
  '2014': {
    id: 'SRD 5.1',
    label: 'SRD 5.1',
    url: 'https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf',
    attribution: 'This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  '2024': {
    id: 'SRD 5.2.1',
    label: 'SRD 5.2.1',
    url: 'https://www.dndbeyond.com/srd',
    attribution: 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};

const schools = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', V: 'Evocation',
  I: 'Illusion', N: 'Necromancy', T: 'Transmutation', P: 'Psionic',
};
const abilityNames = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const damageTypes = { A: 'Acid', B: 'Bludgeoning', C: 'Cold', F: 'Fire', O: 'Force', L: 'Lightning', N: 'Necrotic', P: 'Piercing', I: 'Poison', Y: 'Psychic', R: 'Radiant', S: 'Slashing', T: 'Thunder' };
const commonItemTypes = {
  A: 'Ammunition', AT: "Artisan's Tools", G: 'Adventuring Gear', LA: 'Light Armor', MA: 'Medium Armor',
  HA: 'Heavy Armor', M: 'Melee Weapon', R: 'Ranged Weapon', P: 'Potion', S: 'Shield', RG: 'Ring',
  RD: 'Rod', SC: 'Scroll', ST: 'Staff', WD: 'Wand',
};
const commonProperties = { '2H': 'Two-Handed', A: 'Ammunition', F: 'Finesse', H: 'Heavy', L: 'Light', LD: 'Loading', R: 'Reach', S: 'Special', T: 'Thrown', V: 'Versatile' };
const schoolsOfFighting = {
  'FS:F': 'Fighter', 'FS:B': 'Bard', 'FS:P': 'Paladin', 'FS:R': 'Ranger',
  EI: 'Warlock', MM: 'Sorcerer', PB: 'Warlock', ED: 'Monk', MV: 'Fighter',
};
const featCategories = { O: 'Origin', G: 'General', FS: 'Fighting Style', EB: 'Epic Boon' };
const sourceCodes2024 = new Set(['XPHB', 'XDMG', 'XMM', 'FRHoF', 'FRAV', 'EFA', 'DrDe', 'UtHftLH', 'AuF', 'AVtT', 'ABH']);
const featuredReferences = new Set(['refClassFeature', 'refSubclassFeature', 'refOptionalfeature', 'refFeat']);
const ignoreEntries = new Set(['image', 'gallery', 'hr', 'dataCreature', 'dataSpell', 'dataTrap', 'flowchart', 'refItemEntry']);
const linkTags = new Set(['action', 'background', 'boon', 'class', 'condition', 'creature', 'deck', 'deity', 'disease', 'feat', 'hazard', 'item', 'itemMastery', 'itemProperty', 'language', 'monster', 'object', 'optfeature', 'race', 'reward', 'sense', 'skill', 'spell', 'status', 'subclass', 'table', 'trap', 'variantrule']);
const progressionColumns = {
  Rage: ['Rages', 'Rage Damage'],
  'Bardic Inspiration': ['Bardic Die'],
  Ki: ['Ki Points'],
  "Monk's Focus": ['Focus Points'],
  'Font of Magic': ['Sorcery Points'],
  'Eldritch Invocations': ['Invocations', 'Invocations Known'],
  'Pact Magic': ['Spell Slots', 'Slot Level'],
};

const list = value => Array.isArray(value) ? value : value == null ? [] : [value];
const title = value => value ? value[0].toUpperCase() + value.slice(1) : '';
const names = values => [...new Set(values.filter(Boolean))];
const identity = values => values.map(value => String(value ?? '').toLowerCase()).join('|');
const lower = value => String(value ?? '').trim().toLowerCase();
const money = copper => copper >= 100 && copper % 100 === 0 ? `${copper / 100} GP` : copper >= 10 && copper % 10 === 0 ? `${copper / 10} SP` : `${copper} CP`;

function entityName(name, aliases) {
  const normalized = lower(name);
  const alias = aliases?.get(normalized);
  if (!alias) return String(name ?? '');
  return normalized === name ? alias.toLowerCase() : alias;
}

function importTemplateValue(record, key) {
  const parts = key.replace(/^item\./, '').split('.');
  const value = parts.reduce((parent, part) => parent && Object.hasOwn(parent, part) ? parent[part] : undefined, record);
  return list(value).map(part => typeof part === 'string' || typeof part === 'number' ? String(part) : part?.name || '').filter(Boolean).join(', ');
}

function inlineText(value, context = {}) {
  const { aliases, record } = context;
  let text = String(value ?? '');
  while (/\{@[\w]+ [^{}]*}/.test(text)) {
    text = text.replace(/\{@([\w]+) ([^{}]*)}/g, (_, tag, content) => {
      const [first, second, third, fourth, fifth] = content.split('|');
      if (linkTags.has(tag)) return entityName(third || first, aliases);
      if (tag === 'quickref') return fifth || first;
      if (tag === 'classFeature') return content.split('|')[5] || first;
      if (tag === 'subclassFeature') return content.split('|')[7] || first;
      if (tag === 'dc') return `DC ${second || first}`;
      if (tag === 'hit' || tag === 'd20') return third || (Number(first) > 0 ? `+${first}` : first);
      if (tag === 'chance') return second || `${first}%`;
      if (tag === 'dice' || tag === 'damage') return second || first;
      if (tag === 'unit') return third || second || first;
      return first;
    });
  }
  text = text.replaceAll('{@h}', 'Hit:')
    .replace(/\{=([\w.]+)(?:\/[^}]*)?}/g, (_, key) => context.importer ? importTemplateValue(record, key) : record?.[key] ?? '')
    .replace(/\{\{(?:item\.)?([\w]+)}}/g, (_, key) => context.importer ? importTemplateValue(record, key) : record?.[key] ?? '')
    .replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  return record?.originalName && record.originalName !== record.name ? text.replaceAll(record.originalName, record.name) : text;
}

function referenceTitle(value, context) {
  const [name] = String(value ?? '').split('|');
  return inlineText(name, context);
}

function expandImportedReference(collection, uid, context) {
  const fallback = referenceTitle(uid, context);
  const target = context.importer.reference(collection, uid, context.record);
  if (!target) {
    context.ruleStatus.incomplete = true;
    return fallback;
  }
  if (context.referenceStack.has(target.key)) return fallback;
  if (target.record._copy || context.referenceStack.size >= 40) {
    context.ruleStatus.incomplete = true;
    return fallback;
  }
  const isItemTemplate = collection === 'itemEntry';
  const record = isItemTemplate ? context.record : target.record;
  const referenceStack = new Set([...context.referenceStack, target.key]);
  const content = entryText(target.record.entriesTemplate ?? target.record.entries ?? target.record.entry, { ...context, record, referenceStack });
  if (isItemTemplate) return content || fallback;
  return [target.record.name || fallback, content].filter(Boolean).join('.\n');
}

function entryText(entries, context = {}) {
  return list(entries).map(entry => {
    if (entry == null) return '';
    if (typeof entry === 'string' || typeof entry === 'number') {
      const expanded = context.importer && typeof entry === 'string'
        ? entry.replace(/\{#(itemEntry|classFeature|subclassFeature|optionalfeature|feat) ([^{}]+)}/g, (_, collection, uid) => expandImportedReference(collection, uid, context))
        : entry;
      return inlineText(expanded, context);
    }
    if (Array.isArray(entry)) return entryText(entry, context);
    if (context.importer) {
      const reference = importReferenceInfo(entry);
      if (reference) return expandImportedReference(reference.collection, reference.uid, context);
    }
    if (ignoreEntries.has(entry.type)) return '';
    if (featuredReferences.has(entry.type)) {
      const referenceKey = Object.keys(entry).find(key => key !== 'type' && typeof entry[key] === 'string');
      const name = context.aliases?.get(lower(referenceTitle(entry[referenceKey], context))) || referenceTitle(entry[referenceKey], context);
      return name;
    }
    if (entry.type === 'abilityDc' || entry.type === 'abilityAttackMod') {
      const ability = list(entry.attributes).map(attribute => abilityNames[attribute] || attribute).join(' or ');
      const formula = `proficiency bonus + ${ability} modifier`;
      return entry.type === 'abilityDc' ? `${entry.name} save DC = 8 + ${formula}` : `${entry.name} attack modifier = ${formula}`;
    }
    if (entry.type === 'table') {
      if (context.open && entry.srd52 === false) return '';
      return [
        inlineText(entry.caption, context),
        list(entry.colLabels).map(cell => inlineText(cell, context)).join(' | '),
        ...list(entry.rows).map(row => list(row.row || row).map(cell => entryText(cell, context)).join(' | ')),
        entryText(entry.footnotes, context),
      ].filter(Boolean).join('\n');
    }
    if (entry.type === 'cell') {
      const { roll = {} } = entry;
      const rolled = roll.exact ?? (roll.min != null && roll.max != null ? `${roll.min}–${roll.max}` : '');
      return entry.entry == null ? String(rolled) : entryText(entry.entry, context);
    }
    const body = entryText(entry.entries ?? entry.items ?? entry.entry ?? entry.tables, context);
    const heading = inlineText(entry.name, context);
    if (entry.type === 'options' && entry.count) {
      if (context.importer) return [`Choose ${entry.count}:`, body].filter(Boolean).join('\n');
      return `Choose ${entry.count}: ${body.split('\n').join(', ')}.`;
    }
    if (heading && body) return `${heading.replace(/[:.]$/, '')}. ${body}`;
    return heading || body;
  }).filter(Boolean).join('\n');
}

function spellClassNames(record, { spellLookups, open }) {
  const canonicalSource = record.source === 'XPHB' ? 'XPHB' : 'PHB';
  const byLookup = spellLookups.map(lookup => lookup[lower(record.source)]?.[lower(record.name)]?.class).filter(Boolean);
  const fromLookup = byLookup.flatMap(classes => open ? Object.keys(classes[canonicalSource] ?? {}) : Object.values(classes).flatMap(Object.keys));
  const directClasses = list(record.classes?.fromClassList ?? record.classes).map(entry => typeof entry === 'string' ? entry : entry?.name);
  return names([...fromLookup, ...directClasses]).sort();
}

function spellRange(range) {
  if (!range) return '';
  if (range.type === 'special') return 'Special';
  const { type, amount } = range.distance ?? {};
  if (amount != null) {
    const distance = type === 'feet' ? `${amount} ft.` : `${amount} ${type === 'miles' && amount === 1 ? 'mile' : type}`;
    return range.type === 'point' ? distance : `Self (${distance.replace(' ft.', '-foot')} ${range.type})`;
  }
  return title(type);
}

function spellDuration(duration) {
  if (duration.type === 'instant') return 'Instantaneous';
  if (duration.type === 'permanent') {
    const ends = { dispel: 'dispelled', trigger: 'triggered', discharge: 'discharged' };
    const until = list(duration.ends).map(end => ends[end] || end).join(' or ');
    return until ? `Until ${until}` : 'Permanent';
  }
  if (!duration.duration) return title(duration.type);
  const { amount, type } = duration.duration;
  const length = `${amount} ${type}${amount === 1 ? '' : 's'}`;
  return duration.concentration ? `Concentration, up to ${length}` : duration.duration.upTo ? `Up to ${length}` : length;
}

function spellMetadata(record) {
  const { v, s, m, r } = record.components ?? {};
  const units = { bonus: 'Bonus Action', action: 'Action', reaction: 'Reaction' };
  const time = list(record.time).map(({ number, unit }) => {
    const formatted = units[unit] ?? unit;
    return number === 1 ? `1 ${formatted}` : `${number} ${formatted}s`;
  }).join(' / ');
  const components = [v && 'V', s && 'S', m && 'M', r && 'R'].filter(Boolean).join(', ');
  return [
    ['Casting Time', time],
    ['Range', spellRange(record.range)],
    ['Duration', list(record.duration).map(spellDuration).join(' / ')],
    ['Components', components],
    ['Ritual', record.meta?.ritual && 'Yes'],
  ];
}

function spellBody(record, context) {
  const material = typeof record.components?.m === 'string' ? record.components.m : record.components?.m?.text;
  const triggers = list(record.time).map(time => time.condition).filter(Boolean);
  return [
    triggers.length && `Trigger. ${triggers.map(value => inlineText(value, context)).join(' / ')}`,
    material && `Material. ${inlineText(material, context)}`,
    entryText(record.entries, context),
    entryText(record.entriesHigherLevel, context),
  ].filter(Boolean).join('\n');
}

function progressionValue(value, context) {
  if (typeof value !== 'object' || !value) return inlineText(value, context);
  if (value.type === 'bonus') return `+${value.value}`;
  if (value.type === 'bonusSpeed') return `+${value.value} ft.`;
  if (value.type === 'dice') return list(value.toRoll).map(dice => `${dice.number}d${dice.faces}`).join(' + ');
  return '';
}

function featureProgression(record, context) {
  const classData = context.classRows.get(identity([record.className, record.classSource || record.source]));
  const columns = progressionColumns[record.name] || [record.name];
  return list(classData?.classTableGroups).flatMap(group => list(group.colLabels).map((label, index) => {
    const heading = inlineText(label, context);
    if (!columns.includes(heading) || !group.rows?.length) return '';
    const runs = [];
    for (let level = record.level; level <= group.rows.length; level++) {
      const value = progressionValue(group.rows[level - 1]?.[index], context);
      if (!value) continue;
      const previous = runs.at(-1);
      if (previous?.value === value && previous.end === level - 1) previous.end = level;
      else runs.push({ start: level, end: level, value });
    }
    const levels = runs.map(({ start, end, value }) => `L${start === end ? start : `${start}–${end}`}: ${value}`);
    return levels.length > 1 ? `${heading} by level. ${levels.join(', ')}.` : '';
  })).filter(Boolean).join('\n');
}

function requirementText(prerequisite, context) {
  return list(prerequisite).map(group => {
    const { ability, level, spell, pact, optionalfeature, feature, spellcasting, spellcasting2020, spellcastingFeature, proficiency, other } = group;
    const requiredLevel = typeof level === 'number' ? `Level ${level}+` : level?.level && [level.class?.name, level.subclass?.name, `level ${level.level}+`].filter(Boolean).join(' ');
    const spells = list(spell).map(value => typeof value === 'string' ? value.split(/[|#]/)[0] : value.entrySummary || value.entry).filter(Boolean);
    const scores = list(ability).map(options => Object.entries(options ?? {}).map(([stat, score]) => `${abilityNames[stat] || stat} ${score}+`).join(' or '));
    const proficiencies = list(proficiency).flatMap(value => Object.values(value ?? {}));
    return [
      requiredLevel, ...list(pact), ...list(optionalfeature).map(value => referenceTitle(value, context)),
      ...list(feature), ...spells, ...scores,
      (spellcasting || spellcasting2020 || spellcastingFeature) && 'Spellcasting or Pact Magic feature',
      ...proficiencies, other,
    ].filter(Boolean).map(value => inlineText(value, context)).join(', ');
  }).filter(Boolean).join(' or ');
}

function itemMetadata(record, context) {
  const { type, rarity, value, reqAttune, weight, dmg1, dmg2, dmgType, ac, range, speed, charges, strength, stealth, vehAc, vehHp, vehSpeed, crew, capPassenger, capCargo } = record;
  const base = record.baseItem && (context.importer?.item(record.baseItem, record) ?? context.items.get(lower(record.baseItem)));
  const [baseType, typeSource] = String(type ?? (context.importer ? base?.type : '') ?? '').split('|');
  const types = context.itemTypes;
  const typeName = types.get(lower(type)) || types.get(`${lower(baseType)}|phb`) || types.get(`${lower(baseType)}|dmg`) || types.get(lower(baseType)) || commonItemTypes[baseType] || (baseType && !/^[A-Z$]+$/.test(baseType) ? baseType : '');
  const dexterity = baseType === 'LA' ? ' + Dex modifier' : baseType === 'MA' ? ' + Dex modifier (max 2)' : '';
  const propertyNames = list(record.property ?? base?.property).map(property => {
    const code = typeof property === 'string' ? property : property?.uid;
    if (!code) return '';
    const propertyName = context.itemProperties.get(lower(code)) || context.itemProperties.get(`${lower(code)}|${lower(typeSource || 'PHB')}`) || commonProperties[code.split('|')[0]] || title(code.split('|')[0]);
    return property?.note ? `${propertyName} (${inlineText(property.note, context)})` : propertyName;
  }).filter(Boolean);
  return [
    ['Type', typeName || (record.wondrous && 'Wondrous item')],
    ['Rarity', rarity && !['none', 'unknown', 'unknown (magic)', 'varies'].includes(rarity) && title(rarity)],
    ['Damage', (dmg1 ?? base?.dmg1) && [dmg1 ?? base?.dmg1, damageTypes[dmgType ?? base?.dmgType]].filter(Boolean).join(' ')],
    ['Two-Handed', (dmg2 ?? base?.dmg2) && [dmg2 ?? base?.dmg2, damageTypes[dmgType ?? base?.dmgType]].filter(Boolean).join(' ')],
    ['Armor Class', (ac ?? base?.ac ?? vehAc) != null && `${baseType === 'S' ? '+' : ''}${ac ?? base?.ac ?? vehAc}${dexterity}`],
    ['Properties', propertyNames.join(', ')],
    ['Mastery', list(record.mastery ?? base?.mastery).map(mastery => referenceTitle(mastery, context)).join(', ')],
    ['Range', (range ?? base?.range) && `${range ?? base?.range} ft.`],
    ['Attunement', reqAttune && (typeof reqAttune === 'string' ? inlineText(`Required ${reqAttune}`, context) : 'Required')],
    ['Strength', strength != null && `${strength}+`],
    ['Stealth', stealth && 'Disadvantage'],
    ['Price', Number.isFinite(value) && money(value)],
    ['Weight', Number.isFinite(weight) && `${weight} lb.`],
    ['Speed', Number.isFinite(speed) && `${speed} ft.`],
    ['Travel Speed', Number.isFinite(vehSpeed) && `${vehSpeed} mph`],
    ['Hit Points', vehHp],
    ['Crew', crew],
    ['Passengers', capPassenger],
    ['Cargo', capCargo != null && `${capCargo} ton${capCargo === 1 ? '' : 's'}`],
    ['Charges', charges != null && inlineText(charges, context)],
  ];
}

function equipmentBody(record, context) {
  const openEntries = entryText(record.entries ?? record.inherits?.entries, context);
  if (context.importer) {
    const parts = names([openEntries, entryText(record.inherits?.entries, context), entryText(record.additionalEntries, context)]);
    if (record.baseItem) {
      const rawBase = context.importer.item(record.baseItem, record);
      if (!rawBase || rawBase._copy) context.ruleStatus.incomplete = true;
      if (rawBase && identity([rawBase.name, rawBase.source ?? rawBase.inherits?.source]) !== identity([record.name, record.source])) {
        const base = unwrapRecord(rawBase);
        const baseContext = { ...context, record: base };
        const baseParts = names([entryText(base.entries, baseContext), entryText(base.additionalEntries, baseContext)]).filter(text => !parts.includes(text));
        if (baseParts.length) parts.push([`Base item: ${base.name}`, ...baseParts].join('\n'));
      }
    }
    if (parts.length) return parts.join('\n');
  }
  if (openEntries) return openEntries;
  const packContents = record.packContents ?? record.atomicPackContents;
  const contents = list(packContents).map(part => {
    const amount = part?.quantity ?? part?.count;
    const name = referenceTitle(typeof part === 'string' ? part : part?.item ?? part?.name, context);
    return name && [amount, name].filter(Boolean).join(' × ');
  }).filter(Boolean);
  if (contents.length) return `Contents. ${contents.join(', ')}.`;
  const selections = list(record.items).map(part => referenceTitle(typeof part === 'string' ? part : part?.item, context)).filter(Boolean);
  return selections.length ? `Options. ${selections.join(', ')}.` : '';
}

function unwrapRecord(record) {
  return record.inherits ? { ...record.inherits, ...record, source: record.source ?? record.inherits.source } : record;
}

function determineEdition(record) {
  if (record._metaEdition === 'one' || record.edition === 'one' || record.edition === '2024' || record.srd52 || record.basicRules2024 || sourceCodes2024.has(record.classSource || record.source)) return '2024';
  return '2014';
}

function availableData(documents) {
  const full = documents.filter(document => document && typeof document === 'object' && !Array.isArray(document));
  const rows = [];
  const spellLookups = [];
  const items = new Map();
  const itemTypes = new Map();
  const itemProperties = new Map();
  const classRows = new Map();
  const subclassNames = new Map();
  const aliases = { '2014': new Map(), '2024': new Map() };

  for (const document of full) {
    const entries = Object.entries(document);
    const hasLookup = entries.some(([key, value]) => /^[a-z]/.test(key) && value && !Array.isArray(value) && typeof value === 'object' && Object.values(value).some(spell => spell?.class || spell?.subclass || spell?.classVariant));
    if (hasLookup) spellLookups.push(document);
    for (const [collection, records] of entries) {
      if (!Array.isArray(records)) continue;
      for (const raw of records) {
        if (!raw || typeof raw !== 'object') continue;
        const record = unwrapRecord(raw);
        if (collection === 'class') classRows.set(identity([record.name, record.source]), record);
        if (collection === 'subclass') subclassNames.set(identity([record.className, record.classSource, record.shortName, record.source]), record.name);
        if (collection === 'itemType') itemTypes.set(identity([record.abbreviation, record.source]).replace(/\|$/, ''), record.name);
        if (collection === 'itemProperty') itemProperties.set(identity([record.abbreviation, record.source]).replace(/\|$/, ''), record.name || record.entries?.[0]?.name);
        if (!Object.hasOwn(collectionTypes, collection) || typeof record.name !== 'string' || !record.name.trim()) continue;
        if (collection === 'item' || collection === 'baseitem') items.set(identity([record.name, record.source]), record);
        if (typeof record.srd === 'string') aliases['2014'].set(lower(record.name), record.srd);
        if (typeof record.srd52 === 'string') aliases['2024'].set(lower(record.name), record.srd52);
        rows.push({ collection, record, inputRecord: raw });
      }
    }
  }
  return { rows, spellLookups, items, itemTypes, itemProperties, classRows, subclassNames, aliases };
}

function cardFromRecord(collection, raw, context) {
  const { edition, open, aliases } = context;
  const type = collectionTypes[collection];
  const name = open ? entityName(raw.name.trim(), aliases) : raw.name.trim();
  const level = raw.level;
  const tag = `srd${edition === '2024' ? '52' : ''}`;
  const source = open ? papers[edition].id : String(raw.source || 'Imported');
  const { className, classSource, subclassShortName, subclassSource } = raw;
  const subclass = subclassShortName && (context.subclassNames.get(identity([className, classSource, subclassShortName, subclassSource])) || subclassShortName);
  const classes = type === 'spell' ? spellClassNames(raw, context) : names([className, ...list(raw.featureType).map(feature => schoolsOfFighting[feature])]).sort();
  const idRecord = context.originalRecord ?? raw;
  const key = [edition, type, source, name, idRecord.className, subclass, idRecord.level ?? level, collection === 'optionalfeature' && (idRecord.featureType ?? raw.featureType)?.join('+')].filter(value => value !== undefined && value !== false);
  const id = `${open ? 'srd' : 'import'}:${key.map(value => encodeURIComponent(String(value).toLowerCase())).join(':')}`;
  const school = type === 'spell' ? schools[raw.school] || raw.school : undefined;
  const record = { ...raw, name, originalName: raw.name };
  const ruleStatus = { incomplete: Boolean(context.importer && raw._copy) };
  const referenceStack = new Set(context.importer ? [context.importer.key(collection, raw)] : []);
  const textContext = { ...context, record, ruleStatus, referenceStack };
  let properties = [];
  let description;
  if (type === 'spell') {
    properties = spellMetadata(record);
    description = spellBody(record, textContext);
  } else if (type === 'item') {
    properties = itemMetadata(record, textContext);
    description = equipmentBody(record, textContext);
  } else {
    const requirement = requirementText(record.prerequisite, textContext);
    properties = [
      ['Category', featCategories[record.category] || (collection === 'disease' && 'Disease') || (collection === 'status' && 'Status')],
      ['Prerequisite', requirement],
    ];
    const progression = collection === 'classFeature' ? featureProgression(record, textContext) : '';
    description = [entryText(record.entries, textContext), progression].filter(Boolean).join('\n');
  }
  const metadata = properties.filter(([, value]) => value !== '' && value != null && value !== false).map(([label, value]) => ({ label, value: String(value) }));
  if (!description && !metadata.length && !ruleStatus.incomplete) return null;
  const searchAliases = names([
    open && typeof raw[tag] === 'string' && raw.name !== name && raw.name,
    ...(!open ? list(raw.alias) : []),
  ]);
  const referenceIds = open ? [] : importReferenceIds(collection, type, raw, name, subclass, edition);
  return {
    id, name, type, edition, source, description: description || '',
    ...(Number.isFinite(level) ? { level } : {}),
    ...(classes.length ? { classes } : {}),
    ...(subclass ? { subclass } : {}),
    ...(school ? { school } : {}),
    ...(metadata.length ? { metadata } : {}),
    ...(searchAliases.length ? { aliases: searchAliases } : {}),
    ...(referenceIds.length ? { referenceIds } : {}),
    ...(!open && classSource ? { classSource } : {}),
    ...(!open && subclassSource ? { subclassSource } : {}),
    ...(!open && subclassShortName ? { subclassShortName } : {}),
    ...(ruleStatus.incomplete ? { rulesIncomplete: true } : {}),
  };
}

function buildCards(documents, open) {
  const available = availableData(documents);
  const importer = open ? null : createImportResolver(documents);
  const cards = new Map();
  for (const { collection, record: originalRecord, inputRecord } of available.rows) {
    const record = importer ? unwrapRecord(importer.resolve(collection, inputRecord)) : originalRecord;
    const editions = open ? [
      record.srd && '2014', record.srd52 && '2024',
    ].filter(Boolean) : [determineEdition(originalRecord)];
    if (open && record._copy && !record.entries) continue;
    for (const edition of editions) {
      const aliases = open ? available.aliases[edition] : undefined;
      const card = cardFromRecord(collection, record, { ...available, edition, open, aliases, importer, originalRecord });
      if (!card) continue;
      const group = cards.get(card.id) || [];
      const existing = group.findIndex(previous => !card.referenceIds || !previous.referenceIds || card.referenceIds.some(id => previous.referenceIds.includes(id)));
      if (existing < 0) {
        group.push(card);
      } else {
        const previous = group[existing];
        const sameCompleteness = Boolean(previous.rulesIncomplete) === Boolean(card.rulesIncomplete);
        const improved = previous.rulesIncomplete && !card.rulesIncomplete;
        if (improved || (sameCompleteness && card.description.length > previous.description.length)) group[existing] = card;
      }
      cards.set(card.id, group);
    }
  }
  return Array.from(cards.values()).flatMap(group => group.length < 2 ? group : group.map(card => ({
    ...card,
    id: `${card.id}:variant:${encodeURIComponent(card.referenceIds[0])}`,
    legacyIds: [card.id],
  }))).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'));
}

/** Converts supported entity collections in user-provided 5etools files locally. */
export function importFiveTools(documents) {
  return buildCards(documents, false);
}

/** Builds the bundled catalog using only rows expressly marked for the SRD. */
export function buildSrdCatalog(documents) {
  return { cards: buildCards(documents, true), sources: Object.values(papers) };
}

// Share formatters with the offline reference indexer.
export { abilityNames, availableData, identity, itemMetadata, spellMetadata, collectionTypes, schools };
