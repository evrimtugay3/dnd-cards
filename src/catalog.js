export const types = {
  spell: 'Spells',
  condition: 'Conditions',
  feat: 'Feats',
  classFeature: 'Class Features',
  subclassFeature: 'Subclass Features',
  item: 'Items',
  subclass: 'Subclasses',
  optionalFeature: 'Optional Features',
  background: 'Backgrounds',
  species: 'Species',
  action: 'Actions',
  monster: 'Monsters',
  class: 'Classes',
  characterOption: 'Character Options',
  language: 'Languages',
  trap: 'Traps & Hazards',
  vehicle: 'Vehicles',
  object: 'Objects',
  reward: 'Rewards',
  rule: 'Rules',
  psionic: 'Psionics',
  facility: 'Bastion Facilities',
  deity: 'Deities',
};

export const typeLabels = {
  spell: 'Spell', condition: 'Condition', feat: 'Feat', classFeature: 'Class Feature',
  subclassFeature: 'Subclass Feature', item: 'Item',
  subclass: 'Subclass', optionalFeature: 'Optional Feature', background: 'Background',
  species: 'Species', action: 'Action', monster: 'Monster',
  class: 'Class', characterOption: 'Character Option', language: 'Language', trap: 'Trap or Hazard',
  vehicle: 'Vehicle', object: 'Object', reward: 'Reward', rule: 'Rule', psionic: 'Psionic',
  facility: 'Bastion Facility', deity: 'Deity',
};

const quickStart = ['Fire Bolt', 'Mage Hand', 'Shield', 'Magic Missile', 'Healing Word', 'Fireball', 'Cure Wounds', 'Misty Step', 'Counterspell'];

const featureStarters = {
  condition: ['Blinded', 'Charmed', 'Frightened', 'Grappled', 'Poisoned', 'Prone'],
  feat: ['Alert', 'Tough', 'Magic Initiate', 'Grappler', 'Savage Attacker'],
  classFeature: ['Rage', 'Second Wind', 'Sneak Attack', 'Divine Sense', 'Action Surge', 'Wild Shape'],
  subclassFeature: ['Improved Critical', 'Awakened Mind', 'Fast Hands', 'Combat Superiority', 'Arcane Ward'],
  item: ['Potion of Healing', 'Longsword', 'Dagger', 'Shield', 'Bag of Holding', 'Rope'],
};

export const levelLabel = level => level === 0 ? 'Cantrip' : `Level ${level}`;

export function cardSubtitle(card) {
  if (card.type === 'spell') return [levelLabel(card.level), card.school].filter(Boolean).join(' · ');
  if (['classFeature', 'subclassFeature', 'subclass'].includes(card.type)) {
    return [card.subclass || card.classes?.join(', '), card.level != null ? levelLabel(card.level) : ''].filter(Boolean).join(' · ');
  }
  return card.metadata?.[0]?.value || typeLabels[card.type];
}

export function orderCards(cards, sort, type) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'en') || b.edition.localeCompare(a.edition) || Number(a.contentMode === 'reference') - Number(b.contentMode === 'reference');
  if (sort === 'name') return cards.toSorted(byName);
  if (sort === 'level') return cards.toSorted((a, b) => (a.level ?? 99) - (b.level ?? 99) || byName(a, b));
  const order = type === 'spell' ? quickStart : featureStarters[type] || [];
  const ranks = new Map(order.map((name, index) => [name, index]));
  return cards.toSorted((a, b) => (ranks.get(a.name) ?? 99) - (ranks.get(b.name) ?? 99) || byName(a, b));
}

const deckKey = 'grimoire-deck-v1';
const maxStoredQuantity = 999;

export function loadDeck() {
  try {
    const entries = JSON.parse(localStorage.getItem(deckKey));
    return Object.fromEntries(Object.entries(entries || {}).filter(([id, quantity]) =>
      id && Number.isInteger(quantity) && quantity > 0 && quantity <= maxStoredQuantity));
  } catch {
    return {};
  }
}

export function saveDeck(deck) {
  try { localStorage.setItem(deckKey, JSON.stringify(deck)); } catch { /* Deck remains usable in memory. */ }
}

export function remapDeck(deck, cardsById) {
  const quantities = new Map();
  for (const [id, quantity] of Object.entries(deck)) {
    const currentId = cardsById.get(id)?.id ?? id;
    quantities.set(currentId, Math.min(maxStoredQuantity, (quantities.get(currentId) ?? 0) + quantity));
  }
  return Object.fromEntries(quantities);
}

async function importedCards(mode, run) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('grimoire', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('imports', {keyPath: 'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('imports', mode);
      const request = run(transaction.objectStore('imports'));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const getImports = () => importedCards('readonly', store => store.getAll());
export const putImports = cards => importedCards('readwrite', store => cards.forEach(card => store.put(card)));
export const deleteImports = () => importedCards('readwrite', store => store.clear());
