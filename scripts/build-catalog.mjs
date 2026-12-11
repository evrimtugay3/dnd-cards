import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildSrdCatalog } from '../src/lib/five-tools.js';
import { buildReferenceCatalog } from '../src/lib/five-tools-reference.js';

const { values } = parseArgs({
  options: {
    origin: { type: 'string', default: 'https://5etools.evrimmutlu.io/' },
    data: { type: 'string' },
    output: { type: 'string' },
    full: { type: 'boolean' },
    baseline: { type: 'string' },
    'source-url': { type: 'string', default: 'https://5etools.evrimmutlu.io/' },
  },
});
const upstream = new URL('data/', new URL(values.origin.replace(/\/?$/, '/')));
const filename = values.output
  ? resolve(values.output)
  : fileURLToPath(new URL('../public/catalog.json', import.meta.url));
const linkOrigin = new URL(values['source-url'].replace(/\/?$/, '/')).href;

const classes = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];
const files = [
  'spells/spells-phb.json',
  'spells/spells-xphb.json',
  'generated/gendata-spell-source-lookup.json',
  'conditionsdiseases.json',
  'feats.json',
  'items.json',
  'items-base.json',
  'magicvariants.json',
  'optionalfeatures.json',
  ...classes.map(name => `class/class-${name}.json`),
];

async function readDocument(name) {
  if (values.data) return JSON.parse(await readFile(resolve(values.data, name), 'utf8'));
  const url = new URL(name, upstream);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

async function readSourceIndex(directory) {
  const index = await readDocument(`${directory}/index.json`);
  const candidates = Object.values(index);
  if (!candidates.length || !candidates.every(path => typeof path === 'string' && /^[\w.-]+\.json$/.test(path))) {
    throw new Error(`Unexpected ${directory} index contents`);
  }
  return candidates.map(path => `${directory}/${path}`);
}

async function readDocuments() {
  if (!values.full) return Promise.all(files.map(readDocument));
  const indexed = await Promise.all(['spells', 'class', 'bestiary'].map(readSourceIndex));
  const extras = ['backgrounds', 'races', 'actions', 'books', 'adventures', 'languages', 'trapshazards', 'vehicles',
    'objects', 'rewards', 'cultsboons', 'variantrules', 'psionics', 'charcreationoptions', 'bastions', 'deities'];
  const allFiles = [...new Set([...files, ...indexed.flat(), ...extras.map(name => `${name}.json`)])];
  const documents = new Array(allFiles.length);
  let next = 0;
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (next < allFiles.length) {
      const i = next++;
      documents[i] = await readDocument(allFiles[i]);
    }
  }));
  return documents;
}

async function readBaseline() {
  const prior = values.baseline ? resolve(values.baseline) : fileURLToPath(new URL('../public/catalog.json', import.meta.url));
  try {
    return JSON.parse(await readFile(prior, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT' || values.baseline) throw error;
    return null;
  }
}

const documents = await readDocuments();
const catalog = values.full ? buildReferenceCatalog(documents, { baseline: await readBaseline(), origin: linkOrigin }) : buildSrdCatalog(documents);
const counts = {};
for (const card of catalog.cards) {
  const key = `${card.edition} ${card.type}`;
  counts[key] = (counts[key] ?? 0) + 1;
}
for (const edition of ['2014', '2024']) {
  const requiredTypes = ['spell', 'condition', 'feat', 'classFeature', 'subclassFeature', 'item'];
  if (values.full) requiredTypes.push('subclass', 'optionalFeature', 'background', 'species', 'action', 'monster');
  for (const type of requiredTypes) {
    if (!counts[`${edition} ${type}`]) throw new Error(`Empty category: ${edition} ${type}`);
  }
}
const unassignedSpells = catalog.cards.filter(card => card.type === 'spell' && card.contentMode !== 'reference' && !card.classes?.length);
if (unassignedSpells.length) {
  throw new Error(`Missing spell classes: ${unassignedSpells.map(card => card.name).join(', ')}`);
}

await mkdir(dirname(filename), { recursive: true });
const staging = `${filename}.${process.pid}.tmp`;
await writeFile(staging, `${JSON.stringify(catalog)}\n`, 'utf8');
await rename(staging, filename);
console.log(`Built ${catalog.cards.length} cards from ${values.data || upstream.href}`);
console.table(Object.fromEntries(Object.entries(counts).sort()));
