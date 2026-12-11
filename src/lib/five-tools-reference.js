import {
  abilityNames, availableData, buildSrdCatalog, collectionTypes, identity, itemMetadata, schools, spellMetadata,
} from './five-tools.js';

const extraTypes = {
  class: 'class', subclass: 'subclass', background: 'background', race: 'species', subrace: 'species', action: 'action', monster: 'monster',
  language: 'language', trap: 'trap', hazard: 'trap', vehicle: 'vehicle', vehicleUpgrade: 'vehicle', object: 'object',
  reward: 'reward', cult: 'reward', boon: 'reward', variantrule: 'rule', psionic: 'psionic', charoption: 'characterOption',
  facility: 'facility', deity: 'deity',
};
const referenceTypes = { ...collectionTypes, ...extraTypes, optionalfeature: 'optionalFeature' };
const pages = {
  spell: 'spells', condition: 'conditionsdiseases', disease: 'conditionsdiseases', status: 'conditionsdiseases',
  feat: 'feats', optionalfeature: 'optionalfeatures', item: 'items', baseitem: 'items', itemGroup: 'items', magicvariant: 'items',
  background: 'backgrounds', race: 'races', subrace: 'races', action: 'actions', monster: 'bestiary',
  class: 'classes', language: 'languages', trap: 'trapshazards', hazard: 'trapshazards', vehicle: 'vehicles', vehicleUpgrade: 'vehicles',
  object: 'objects', reward: 'rewards', cult: 'cultsboons', boon: 'cultsboons', variantrule: 'variantrules', psionic: 'psionics',
  charoption: 'charcreationoptions', facility: 'bastions', deity: 'deities',
};
const sizes = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan', V: 'Varies' };
const options = {
  AI: ['Artificer', 'Infusion'], AS: ['Artificer', 'Artificer Specialist'], EI: ['Warlock', 'Eldritch Invocation'],
  MM: ['Sorcerer', 'Metamagic'], PB: ['Warlock', 'Pact Boon'], ED: ['Monk', 'Elemental Discipline'],
  'MV:B': ['Fighter', 'Maneuver'], 'MV:C2-UA': ['Fighter', 'Maneuver'], 'FS:F': ['Fighter', 'Fighting Style'],
  'FS:B': ['Bard', 'Fighting Style'], 'FS:P': ['Paladin', 'Fighting Style'], 'FS:R': ['Ranger', 'Fighting Style'],
};
const featGroups = { O: 'Origin', G: 'General', FS: 'Fighting Style', EB: 'Epic Boon' };
const standard2024 = new Set(['XPHB', 'XDMG', 'XMM', 'SRD52', 'FRAiF', 'FRHoF', 'FRAV', 'EFA', 'DrDe', 'DrDe-TFV', 'UtHftLH', 'ABH', 'AuF', 'AVtT']);
const mechanicsFields = new Set(['ability', 'ac', 'alignment', 'armor', 'baseItem', 'className', 'classSource', 'classes', 'components',
  'cr', 'dmg1', 'dmg2', 'dmgType', 'duration', 'hp', 'mastery', 'property', 'range', 'rarity', 'school',
  'size', 'speed', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'type', 'time', 'value', 'weaponCategory', 'weight']);

const rows = value => Array.isArray(value) ? value : [];
const unique = values => [...new Set(values.filter(Boolean))];
const cap = value => typeof value === 'string' && value ? value[0].toUpperCase() + value.slice(1) : '';
const nameFromUid = value => typeof value === 'string' ? value.split('|')[0] : '';
const hash = (...values) => values.map(value => encodeURIComponent(String(value).toLowerCase()).toLowerCase()).join('_');
const byName = (a, b) => a.localeCompare(b, 'en');

function metadata(raw) {
  return raw.filter(([, value]) => value != null && value !== false && value !== '')
    .map(([label, value]) => ({ label, value: String(value) }));
}

function sourceCatalog(documents) {
  const sources = new Map();
  for (const document of documents) {
    for (const source of [...rows(document.book), ...rows(document.adventure)]) {
      const id = source.source || source.id;
      if (id) sources.set(id, { name: source.name, published: source.published });
    }
  }
  return sources;
}

function editionOf(record, context) {
  if (record.edition === 'classic' || record.edition === '2014') return '2014';
  if (record.edition === 'one' || record.edition === '2024') return '2024';
  if (record.className && record.classSource) {
    const parent = context.classRows.get(identity([record.className, record.classSource]));
    if (parent && parent !== record) return editionOf(parent, context);
  }
  if (record.srd52 || record.basicRules2024 || standard2024.has(record.source)) return '2024';
  const published = context.sources.get(record.source)?.published;
  return typeof published === 'string' && published >= '2024-09-17' ? '2024' : '2014';
}

function spellAvailability(record, edition, context) {
  const fromDocuments = rows(record.classes?.fromClassList ?? record.classes).map(value => typeof value === 'string' ? value : value?.name);
  const lookups = context.spellLookups.map(lookup => lookup[String(record.source).toLowerCase()]?.[record.name.toLowerCase()]).filter(Boolean);
  const compatible = (className, source) => editionOf(context.classRows.get(identity([className, source])) ?? { source }, context) === edition;
  const fromLookup = lookups.flatMap(scoped => [scoped.class, scoped.classVariant].flatMap(groups =>
    Object.entries(groups ?? {}).flatMap(([source, list]) => Object.keys(list).filter(name => compatible(name, source))),
  ));
  const restricted = lookups.flatMap(scoped => Object.entries(scoped.subclass ?? {}).flatMap(([source, groups]) =>
    Object.entries(groups).filter(([className]) => compatible(className, source)).flatMap(([className, classSources]) =>
      Object.values(classSources).flatMap(group => Object.entries(group).map(([name, details]) => ({ className, name: details?.name || name }))),
    ),
  ));
  const classes = unique([...fromDocuments, ...fromLookup]).sort(byName);
  const subclasses = unique(restricted.map(entry => entry.name)).sort(byName);
  const backgrounds = unique(lookups.flatMap(scoped => Object.values(scoped.background ?? {}).flatMap(Object.keys))).sort(byName);
  const optional = unique(lookups.flatMap(scoped => Object.values(scoped.optionalfeature ?? {}).flatMap(Object.keys))).sort(byName);
  return {
    classes: classes.length ? classes : unique(restricted.map(entry => entry.className)).sort(byName),
    access: classes.length ? [] : [
      ['Subclass Access', subclasses.join(', ')], ['Background Access', backgrounds.join(', ')], ['Optional Feature Access', optional.join(', ')],
    ],
  };
}

function keysFromProficiencies(proficiencies) {
  return unique(rows(proficiencies).flatMap(group => Object.keys(group ?? {}).filter(key => group[key] === true).map(nameFromUid).map(cap))).join(', ');
}

function speedValue(speed) {
  if (Number.isFinite(speed)) return `${speed} ft.`;
  if (!speed || typeof speed !== 'object') return '';
  return Object.entries(speed).map(([mode, speed]) => {
    const length = Number.isFinite(speed) ? speed : speed?.number;
    return length != null ? `${cap(mode)} ${length} ft.` : speed === true ? cap(mode) : '';
  }).filter(Boolean).join(', ');
}

function parentSpeciesName(record) {
  if (!record.name) return record.raceName;
  const closing = /^(.*)\(([^()]*)\)$/.exec(record.raceName || '');
  return closing ? `${closing[1]}(${closing[2]}; ${record.name})` : `${record.raceName} (${record.name})`;
}

function readFeatureUid(value, subclass) {
  const uid = typeof value === 'string' ? value : value?.[subclass ? 'subclassFeature' : 'classFeature'];
  if (!uid) return null;
  const fields = uid.split('|').map(value => value.trim());
  if (subclass) {
    const [name, className, classSource = '', subclassShortName, subclassSource = '', level, source] = fields;
    return { name, className, classSource: classSource || 'PHB', subclassShortName, subclassSource: subclassSource || 'PHB', level: Number(level), source: source || subclassSource || 'PHB' };
  }
  const [name, className, classSource = '', level, source] = fields;
  return { name, className, classSource: classSource || 'PHB', level: Number(level), source: source || classSource || 'PHB', gainedSubclass: Boolean(value?.gainSubclassFeature) };
}

function classReferenceUrl(collection, record, context) {
  const { className, classSource, level, subclassShortName, subclassSource } = record;
  const ownerSource = classSource || 'PHB';
  const start = `classes.html#${hash(className, ownerSource)}`;
  if (collection === 'subclass') return `${start},state:${hash('sub', record.shortName || record.name, record.source)}=b1`;
  const subclass = collection === 'subclassFeature';
  const state = subclass ? [`${hash('sub', subclassShortName, subclassSource || 'PHB')}=b1`] : [];
  const owner = context.classRows.get(identity([className, ownerSource]));
  const levelFeatures = rows(owner?.classFeatures).map(value => readFeatureUid(value, false)).filter(feature => feature?.level === level);
  const name = record.name.toLowerCase();
  const featureIndex = levelFeatures.findIndex(feature => subclass ? feature.gainedSubclass : feature.name.toLowerCase() === name && feature.source.toLowerCase() === String(record.source).toLowerCase());
  if (featureIndex >= 0) state.push(`feature=s${level - 1}-${featureIndex}`);
  return state.length ? `${start},state:${state.join('~')}` : start;
}

function sourceLink(collection, record, name, context) {
  const route = collection === 'classFeature' || collection === 'subclassFeature' || collection === 'subclass'
    ? classReferenceUrl(collection, record, context)
    : `${pages[collection]}.html#${collection === 'deity' ? hash(name, record.pantheon, record.source) : hash(name, record.source)}`;
  return new URL(route, context.origin).href;
}

function prereqMetadata(record) {
  const alternatives = rows(record.prerequisite).map(requirement => {
    const { level, ability, spell, pact, spellcasting, spellcasting2020, spellcastingFeature } = requirement;
    return [
      Number.isFinite(level) ? `Level ${level}+` : level?.level && [level.class?.name, `level ${level.level}+`].filter(Boolean).join(' '),
      ...rows(ability).map(abilityChoice => Object.entries(abilityChoice ?? {}).filter(([, score]) => Number.isFinite(score)).map(([ability, score]) => `${abilityNames[ability] || ability} ${score}+`).join(' or ')),
      ...rows(spell).map(nameFromUid).map(value => value.split('#')[0]),
      typeof pact === 'string' && pact,
      (spellcasting || spellcasting2020 || spellcastingFeature) && 'Spellcasting',
    ].filter(Boolean).join(', ');
  });
  return alternatives.filter(Boolean).join(' or ');
}

function safeItemMetadata(record, context) {
  // Attunement is a structured mechanic. Preserve the attunement requirement without copying rule text.
  const item = {
    ...record,
    reqAttune: Boolean(record.reqAttune),
    property: record.property ? rows(record.property).map(value => typeof value === 'string' ? value : value?.uid).filter(Boolean) : undefined,
    mastery: record.mastery ? rows(record.mastery).flatMap(value => typeof value === 'string' ? [value] : rows(value?.choose)).filter(value => typeof value === 'string') : undefined,
    charges: Number.isInteger(record.charges) ? record.charges : undefined,
  };
  return itemMetadata(item, context);
}

function monsterMetadata(record) {
  const size = rows(record.size).map(value => sizes[value] ?? value).join('/');
  const creatureType = cap(typeof record.type === 'string' ? record.type : record.type?.type);
  const scores = Object.keys(abilityNames).filter(key => Number.isFinite(record[key])).map(key => `${key.toUpperCase()} ${record[key]}`).join(' · ');
  const armor = rows(record.ac).map(value => typeof value === 'number' ? value : value?.ac).filter(Number.isFinite).join(' / ');
  const cr = typeof record.cr === 'object' ? record.cr?.cr : record.cr;
  return [
    ['Creature Type', [size, creatureType].filter(Boolean).join(' ')],
    ['Challenge Rating', cr],
    ['Armor Class', armor],
    ['Hit Points', Number.isFinite(record.hp?.average) && [record.hp.average, record.hp.formula && `(${record.hp.formula})`].filter(Boolean).join(' ')],
    ['Speed', speedValue(record.speed)],
    ['Abilities', scores],
    ['Skills', Object.entries(record.skill || {}).filter(([, value]) => /^[+-]?\d+$/.test(value)).map(([name, value]) => `${cap(name)} ${value}`).join(', ')],
    ['Passive Perception', record.passive],
  ];
}

function entityMetadata(collection, type, raw, context, availability) {
  if (type === 'spell') {
    const { components = {} } = raw;
    const cost = components.m?.cost;
    const price = Number.isFinite(cost) && cost > 0
      ? cost >= 100 && cost % 100 === 0 ? `${cost / 100} GP` : cost >= 10 && cost % 10 === 0 ? `${cost / 10} SP` : `${cost} CP`
      : '';
    return [
      ...spellMetadata(raw),
      ['Material Cost', price],
      ['Consumes Material', components.m?.consume === true && 'Yes'],
      ['Spell Attack', rows(raw.spellAttack).map(value => ({ M: 'Melee', R: 'Ranged', O: 'Other' })[value]).filter(Boolean).join(', ')],
      ['Saving Throw', rows(raw.savingThrow).map(cap).join(', ')],
      ['Damage Types', rows(raw.damageInflict).map(cap).join(', ')],
      ...availability.access,
    ];
  }
  if (type === 'item') return safeItemMetadata(raw, context);
  if (type === 'monster') return monsterMetadata(raw);
  if (type === 'background') return [
    ['Skill Proficiencies', keysFromProficiencies(raw.skillProficiencies)],
    ['Tool Proficiencies', keysFromProficiencies(raw.toolProficiencies)],
    ['Languages', keysFromProficiencies(raw.languageProficiencies)],
    ['Feat', keysFromProficiencies(raw.feats)],
  ];
  if (type === 'species') return [
    ['Size', rows(raw.size).map(value => sizes[value] ?? value).join(', ')],
    ['Speed', speedValue(raw.speed)],
    ['Languages', keysFromProficiencies(raw.languageProficiencies)],
    ['Skill Proficiencies', keysFromProficiencies(raw.skillProficiencies)],
  ];
  if (type === 'action') {
    const timings = rows(raw.time);
    const cost = timings.filter(value => typeof value === 'string').join(' / ')
      || spellMetadata({ time: timings.filter(value => typeof value === 'object' && Number.isFinite(value?.number) && value?.unit) })[0][1];
    return [['Action Cost', cost]];
  }
  if (type === 'feat' || type === 'optionalFeature') return [
    ['Category', featGroups[raw.category] || unique(rows(raw.featureType).map(code => options[code]?.[1])).join(', ')],
    ['Prerequisite', prereqMetadata(raw)],
  ];
  if (type === 'condition') return [['Category', collection === 'disease' ? 'Disease' : collection === 'status' ? 'Status' : 'Condition']];
  if (type === 'class') return [
    ['Hit Die', Number.isFinite(raw.hd?.faces) && `${raw.hd.number ?? 1}d${raw.hd.faces}`],
    ['Saving Throw Proficiencies', rows(raw.proficiency).map(value => abilityNames[value]).filter(Boolean).join(', ')],
    ['Spellcasting Ability', abilityNames[raw.spellcastingAbility]],
  ];
  if (type === 'language') return [
    ['Type', typeof raw.type === 'string' && cap(raw.type)],
    ['Script', typeof raw.script === 'string' && raw.script],
  ];
  if (type === 'trap') return [
    ['Category', collection === 'hazard' ? 'Hazard' : 'Trap'],
    ['Tier and Threat', rows(raw.rating).map(({ tier, threat }) => [Number.isFinite(tier) && `Tier ${tier}`, cap(threat)].filter(Boolean).join(' · ')).filter(Boolean).join(' / ')],
  ];
  if (type === 'vehicle' || type === 'object') return [
    ['Category', collection === 'vehicleUpgrade' ? 'Upgrade' : type === 'vehicle' ? 'Vehicle' : 'Object'],
    ['Size', rows(raw.size).map(value => sizes[value] ?? value).join(', ')],
    ['Armor Class', Number.isFinite(raw.ac) && raw.ac],
    ['Hit Points', Number.isFinite(raw.hp) && raw.hp],
    ['Speed', speedValue(raw.speed)],
    ['Crew', Number.isFinite(raw.capCrew) && raw.capCrew],
    ['Passengers', Number.isFinite(raw.capPassenger) && raw.capPassenger],
  ];
  if (type === 'reward') return [['Category', typeof raw.type === 'string' ? raw.type : collection === 'cult' ? 'Cult' : collection === 'boon' ? 'Boon' : 'Reward']];
  if (type === 'psionic') return [['Category', raw.type === 'D' ? 'Discipline' : raw.type === 'T' ? 'Talent' : ''], ['Order', raw.order]];
  if (type === 'facility') return [['Type', cap(raw.facilityType)], ['Space', rows(raw.space).map(cap).join(', ')], ['Orders', rows(raw.orders).map(cap).join(', ')]];
  if (type === 'deity') return [['Pantheon', raw.pantheon], ['Domains', rows(raw.domains).join(', ')]];
  return [];
}

function subclassOverview(record, context) {
  const levels = new Map();
  const copy = record._copy;
  const ownKey = identity([record.className, record.classSource, record.shortName || record.name, record.source]);
  const copyKey = copy && identity([copy.className || record.className, copy.classSource || record.classSource, copy.shortName || record.shortName || record.name, copy.source || record.source]);
  const features = context.subclassFeatures.get(ownKey) ?? context.subclassFeatures.get(copyKey) ?? [];
  for (const feature of features) {
    if (!Number.isFinite(feature.level) || feature.name === record.name) continue;
    const atLevel = levels.get(feature.level) || new Set();
    atLevel.add(feature.name);
    levels.set(feature.level, atLevel);
  }
  const ordered = [...levels.entries()].sort(([left], [right]) => left - right);
  return ordered.map(([level, features]) => `Level ${level}: ${[...features].join(', ')}`).join('\n');
}

function mergedRecord(record, collection, context, stack = new Set()) {
  const copy = record._copy;
  const key = identity([collection, copy?.name, copy?.source]);
  if (!copy?.name || !copy?.source || stack.has(key)) return record;
  const ancestor = context.byEntity.get(key);
  if (!ancestor) return record;
  const upstream = mergedRecord(ancestor, collection, context, new Set([...stack, key]));
  const inherited = Object.fromEntries(Object.entries(upstream).filter(([field]) => mechanicsFields.has(field) && !Object.hasOwn(copy._mod ?? {}, field)));
  return { ...inherited, ...record };
}

function referenceCard(collection, row, context) {
  const type = referenceTypes[collection];
  const parent = collection === 'subrace' ? context.byEntity.get(identity(['race', row.raceName, row.raceSource])) : null;
  const inherited = parent && Object.fromEntries(Object.entries(mergedRecord(parent, 'race', context)).filter(([key]) => mechanicsFields.has(key)));
  const raw = { ...inherited, ...mergedRecord(row, collection, context) };
  const name = collection === 'subrace' ? parentSpeciesName(row) : raw.name;
  const edition = editionOf(raw, context);
  const availability = type === 'spell' ? spellAvailability(raw, edition, context) : null;
  const classes = availability?.classes ?? unique([raw.className, ...rows(raw.featureType).map(code => options[code]?.[0])]);
  const subclass = collection === 'subclassFeature'
    ? context.subclassNames.get(identity([raw.className, raw.classSource, raw.subclassShortName, raw.subclassSource])) || raw.subclassShortName
    : undefined;
  const source = raw.source;
  const sourceUrl = sourceLink(collection, raw, name, context);
  const sourceTitle = context.sources.get(source)?.name;
  const subclassCopy = type === 'subclass' && row._copy && context.bySubclass.get(identity([
    row._copy.className || row.className, row._copy.classSource || row.classSource, row._copy.shortName || row.shortName || row.name, row._copy.source || row.source,
  ]));
  const level = collection === 'subclass'
    ? rows(raw.subclassFeatures ?? subclassCopy?.subclassFeatures).map(value => readFeatureUid(value, true)?.level).filter(Number.isFinite).sort((a, b) => a - b)[0]
    : raw.level;
  const description = collection === 'subclass' ? subclassOverview(raw, context) : '';
  const page = raw.page ?? subclassCopy?.page;
  const properties = metadata(entityMetadata(collection, type, raw, context, availability));
  const identifiers = [edition, type, source, name, raw.className, raw.classSource, subclass, raw.subclassSource, raw.pantheon, level].filter(value => value != null);
  const id = `5etools:${identifiers.map(value => encodeURIComponent(String(value).toLowerCase())).join(':')}`;
  const aliases = rows(raw.alias).filter(value => typeof value === 'string' && value !== name);
  return {
    id, name, type, edition, source, sourceUrl, description, contentMode: 'reference',
    ...(sourceTitle ? { sourceTitle } : {}),
    ...(Number.isInteger(page) && page > 0 ? { page } : {}),
    ...(Number.isFinite(level) ? { level } : {}),
    ...(classes.length ? { classes } : {}),
    ...(subclass ? { subclass } : {}),
    ...(type === 'spell' && raw.school ? { school: schools[raw.school] || raw.school } : {}),
    ...(properties.length ? { metadata: properties } : {}),
    ...(aliases.length ? { aliases } : {}),
  };
}

function findSrdIds(collection, record, card) {
  if (!Object.hasOwn(collectionTypes, collection)) return [];
  return [['2014', 'srd', 'SRD 5.1'], ['2024', 'srd52', 'SRD 5.2.1']].filter(([, flag]) => record[flag]).map(([edition, flag, source]) => {
    const name = typeof record[flag] === 'string' ? record[flag] : record.name;
    const key = [edition, collectionTypes[collection], source, name, record.className, card.subclass, record.level, collection === 'optionalfeature' && record.featureType?.join('+')]
      .filter(value => value !== undefined && value !== false);
    return `srd:${key.map(value => encodeURIComponent(String(value).toLowerCase())).join(':')}`;
  });
}

function gatherReferenceRows(documents, context) {
  const results = [...context.rows];
  for (const document of documents) {
    for (const collection of Object.keys(extraTypes)) {
      for (const record of rows(document[collection])) {
        if (!record?.source || !record.name && collection !== 'subrace') continue;
        if (collection === 'subrace' && !record.raceName) continue;
        results.push({ collection, record });
        for (const version of rows(record._versions)) {
          if (!version?.name || version.name.includes('{{')) continue;
          results.push({ collection, record: { ...record, ...version } });
        }
      }
    }
  }
  return results;
}

export function buildReferenceCatalog(documents, { baseline, origin }) {
  const openCatalog = buildSrdCatalog(documents);
  const cards = new Map(
    [...rows(baseline?.cards).filter(card => card.id?.startsWith('srd:')), ...openCatalog.cards].map(card => [card.id, card]),
  );
  const context = { ...availableData(documents), sources: sourceCatalog(documents), origin };
  const entries = gatherReferenceRows(documents, context);
  context.byEntity = new Map();
  context.bySubclass = new Map();
  context.subclassFeatures = new Map();
  for (const { collection, record } of entries) {
    context.byEntity.set(identity([collection, record.name, record.source]), record);
    if (collection === 'subclass') context.bySubclass.set(identity([record.className, record.classSource, record.shortName || record.name, record.source]), record);
    if (collection !== 'subclassFeature') continue;
    const key = identity([record.className, record.classSource, record.subclassShortName, record.subclassSource]);
    const features = context.subclassFeatures.get(key) || [];
    features.push(record);
    context.subclassFeatures.set(key, features);
  }
  for (const { collection, record } of entries) {
    if (!record.source || !Object.hasOwn(referenceTypes, collection)) continue;
    const card = referenceCard(collection, record, context);
    const srdMatches = findSrdIds(collection, record, card).filter(id => cards.has(id));
    if (srdMatches.length) {
      for (const id of srdMatches) cards.set(id, { ...cards.get(id), sourceUrl: card.sourceUrl, ...(card.page ? { page: card.page } : {}) });
      if (collection !== 'optionalfeature') continue;
    }
    const existing = cards.get(card.id);
    if (!existing || (card.metadata?.length ?? 0) > (existing.metadata?.length ?? 0)) cards.set(card.id, card);
  }
  return {
    cards: [...cards.values()].sort((a, b) => byName(a.name, b.name) || byName(a.id, b.id)),
    sources: openCatalog.sources,
    upstream: { name: '5etools', url: origin },
  };
}
