const textKey = value => String(value ?? '').normalize('NFC').trim().toLowerCase();

function referenceKey(card, type = card.type) {
  return JSON.stringify([type, textKey(card.source), textKey(card.name)]);
}

function compatibleTypes(card) {
  // Older browser imports grouped optional features under Class Features.
  return card.type === 'classFeature' && card.level == null ? [card.type, 'optionalFeature'] : [card.type];
}

function metadataValue(card, label) {
  return textKey(card.metadata?.find(entry => entry.label === label)?.value);
}

function compatibleValue(first, second) {
  return first == null || first === '' || second == null || second === '' || first === second;
}

function decode(value) {
  try { return decodeURIComponent(value); }
  catch { return value; }
}

function featureReferenceParts(reference) {
  const [, , , , , , classSource, , subclassSource] = reference.id.split(':');
  const subclassState = /(?:,state:|~)sub_(.+)_([^=~]+)=b1(?:~|$)/.exec(reference.sourceUrl ?? '');
  return {
    classSource: /^\d+$/.test(classSource) ? '' : textKey(classSource),
    subclassSource: subclassState ? textKey(decode(subclassState[2])) : /^\d+$/.test(subclassSource) ? '' : textKey(subclassSource),
    subclassShortName: subclassState ? textKey(decode(subclassState[1])) : '',
  };
}

function sameVariant(local, reference) {
  if (reference.type === 'spell') {
    return compatibleValue(local.level, reference.level) && compatibleValue(textKey(local.school), textKey(reference.school));
  }
  if (reference.type === 'item') {
    return compatibleValue(metadataValue(local, 'Rarity'), metadataValue(reference, 'Rarity'));
  }
  if (reference.type !== 'classFeature' && reference.type !== 'subclassFeature') return true;

  if (local.level !== reference.level || reference.level == null) return false;
  const owner = textKey(reference.classes?.[0]);
  if (!owner || !local.classes?.some(name => textKey(name) === owner)) return false;

  const parts = featureReferenceParts(reference);
  if (!compatibleValue(textKey(local.classSource), parts.classSource)) return false;
  if (reference.type === 'classFeature') return true;

  const names = [local.subclass, local.subclassShortName].map(textKey).filter(Boolean);
  return names.some(name => name === textKey(reference.subclass) || name === parts.subclassShortName)
    && compatibleValue(textKey(local.subclassSource), parts.subclassSource);
}

function preferEdition(candidates, edition) {
  if (candidates.length === 1) return candidates[0];
  const matches = candidates.filter(candidate => candidate.edition === edition);
  return matches.length === 1 ? matches[0] : undefined;
}

function matchReference(local, references, referencesByKey) {
  const types = compatibleTypes(local);
  const direct = [...new Set(local.referenceIds ?? [])].map(id => references.get(id)).filter(reference =>
    reference && types.includes(reference.type)
    && textKey(reference.source) === textKey(local.source)
    && textKey(reference.name) === textKey(local.name)
    && sameVariant(local, reference));
  if (direct.length) return { reference: preferEdition(direct, local.edition), direct: true };

  const related = types.flatMap(type => referencesByKey.get(referenceKey(local, type)) ?? [])
    .filter(reference => sameVariant(local, reference));
  return { reference: preferEdition(related, local.edition), direct: false };
}

function combineValues(publicValues, importedValues) {
  return [...new Map([...(importedValues ?? []), ...(publicValues ?? [])].map(value => [textKey(value), value])).values()];
}

function applyLocalRules(reference, local) {
  const metadata = new Map((reference.metadata ?? []).map(entry => [textKey(entry.label), entry]));
  for (const entry of local.metadata ?? []) {
    if (entry.value != null && entry.value !== '') metadata.set(textKey(entry.label), entry);
  }
  return {
    ...reference,
    description: local.description,
    contentMode: 'imported',
    classes: combineValues(reference.classes, local.classes),
    aliases: combineValues(reference.aliases, local.aliases),
    metadata: [...metadata.values()],
  };
}

/** Keep catalog IDs stable while making local text available to the catalog, deck, and PDF. */
export function mergeRuleText(publicCards, importedCards) {
  const references = new Map();
  const referencesByKey = new Map();
  if (importedCards.length) {
    for (const card of publicCards) {
      if (card.contentMode !== 'reference') continue;
      const key = referenceKey(card);
      references.set(card.id, card);
      if (!referencesByKey.has(key)) referencesByKey.set(key, []);
      referencesByKey.get(key).push(card);
    }
  }

  const applied = new Map();
  const standalone = [];
  const aliases = new Map();
  for (const local of importedCards) {
    const hasRules = typeof local.description === 'string' && local.description.trim() !== '';
    const { reference, direct } = matchReference(local, references, referencesByKey);
    const canonical = reference?.id ?? local.id;
    for (const id of [local.id, ...(local.legacyIds ?? [])]) {
      const previous = aliases.get(id);
      aliases.set(id, previous === undefined || previous === canonical ? canonical : null);
    }
    if (!reference) {
      standalone.push(local);
      continue;
    }
    if (!hasRules || local.rulesIncomplete) continue;

    const previous = applied.get(canonical);
    if (!previous || (direct && !previous.direct) || (direct === previous.direct && local.description.length > previous.local.description.length)) {
      applied.set(canonical, { local, direct });
    }
  }

  const cards = [...publicCards.map(card => applied.has(card.id) ? applyLocalRules(card, applied.get(card.id).local) : card), ...standalone];
  const byId = new Map(cards.map(card => [card.id, card]));
  for (const [id, canonical] of aliases) {
    if (canonical && !byId.has(id)) byId.set(id, byId.get(canonical));
  }
  return { cards, byId };
}
