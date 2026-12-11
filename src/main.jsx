import {useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {
  Anchor, ArrowDownToLine, BookOpen, Castle, Check, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Dices, Ellipsis, ExternalLink, Flame, FolderUp, Gift, GraduationCap, Hand,
  Languages, Layers3, Minus, Package, Plus, Printer, ScanLine, ScrollText, Search, Shield,
  ShieldAlert, Sparkles, Star, Swords, Users, WandSparkles, X, Zap,
} from 'lucide-react';
import '@fontsource-variable/manrope';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import {cardSubtitle, deleteImports, getImports, levelLabel, loadDeck, orderCards, putImports, remapDeck, saveDeck, typeLabels, types} from './catalog.js';
import {mergeRuleText} from './rules-overlay.js';
import './styles.css';

const icons = {
  spell: WandSparkles, condition: Zap, feat: Star, classFeature: Swords, subclassFeature: GraduationCap,
  item: Package, subclass: GraduationCap, optionalFeature: Sparkles, background: BookOpen, species: Users,
  action: Hand, monster: Shield, class: Swords, characterOption: Users, language: Languages, trap: ShieldAlert,
  vehicle: Anchor, object: Package, reward: Gift, rule: ScrollText, psionic: Sparkles, facility: Castle, deity: Star,
};
const primaryTypes = ['spell', 'condition', 'feat', 'classFeature', 'subclassFeature', 'item'];
const extraTypes = Object.keys(types).filter(type => !primaryTypes.includes(type));
const featuredIcons = {'Fire Bolt': Flame, 'Mage Hand': Hand, Shield, 'Magic Missile': Sparkles, 'Healing Word': Star, Fireball: Flame};
const schoolColors = {Evocation: 'ember', Conjuration: 'violet', Abjuration: 'blue', Necromancy: 'green', Transmutation: 'green', Enchantment: 'rose', Illusion: 'violet', Divination: 'blue'};
const typeColors = {spell: 'violet', condition: 'rose', feat: 'gold', classFeature: 'blue', subclassFeature: 'violet', item: 'green'};
const rowsPerPage = 24;
const importHints = {
  spell: 'Choose the spell JSON for this source.',
  subclassFeature: 'Choose the class JSON that contains this subclass feature. Select related files together.',
  classFeature: 'Choose the class JSON that contains this feature. Select related files together.',
  item: 'Choose the item JSON for this source. Include related base-item or variant JSON when needed.',
  condition: 'Choose the 5etools conditions and diseases JSON.',
  feat: 'Choose the 5etools feats JSON.',
  optionalFeature: 'Choose the 5etools optional features JSON.',
};

const canImportRules = card => card.contentMode === 'reference' && Object.hasOwn(importHints, card.type);
const rulesDataFile = /^(?:spells-[\w-]+|class-[\w-]+|gendata-spell-source-lookup|items|items-base|magicvariants|feats|conditionsdiseases|optionalfeatures)\.json$/i;

function CardIcon({card}) {
  const Icon = featuredIcons[card.name] || icons[card.type] || BookOpen;
  return <span className={`card-icon ${schoolColors[card.school] || typeColors[card.type] || 'gold'}`}><Icon size={20} strokeWidth={1.65}/></span>;
}

function CardTile({card, quantity, onSelect, onOpen}) {
  return <article className={`catalog-card${quantity ? ' catalog-card-selected' : ''}`}>
    <button className="catalog-card-main" onClick={onOpen} aria-label={`View ${card.name}`} aria-description={[card.edition, card.sourceTitle || card.source, card.contentMode === 'reference' ? 'Reference' : '', card.contentMode === 'imported' ? 'Local rules' : ''].filter(Boolean).join(' · ')}>
      <div className="card-top"><CardIcon card={card}/><span className="card-source" title={card.sourceTitle}>{card.source}{card.contentMode === 'reference' && <span className="reference-label">Reference</span>}{card.contentMode === 'imported' && <span className="rules-loaded-label">Local rules</span>}</span></div>
      <h3>{card.name}</h3>
      <p>{cardSubtitle(card)}</p>
    </button>
    <button className={`card-add icon-button${quantity ? ' added' : ''}`} onClick={onSelect}
      aria-pressed={Boolean(quantity)} aria-label={`${quantity ? 'Remove' : 'Add'} ${card.name}`}>
      {quantity ? <Check size={18}/> : <Plus size={18}/>}
    </button>
  </article>;
}

function CategoryPicker({type, select, open, toggle}) {
  const extraActive = extraTypes.includes(type);
  return <div className="category-picker" role="group" aria-label="Card category">
    <div className="category-tabs">
      {primaryTypes.map(value => {
        const Icon = icons[value];
        return <button key={value} aria-pressed={type === value} onClick={() => select(value)}><Icon size={16} strokeWidth={1.8}/>{types[value]}</button>;
      })}
    </div>
    <div className="filter more-categories">
      <button className={`filter-button${extraActive ? ' filter-active' : ''}`} aria-expanded={open} aria-label={extraActive ? `More categories, ${types[type]} selected` : 'More categories'} onClick={toggle}>
        <Ellipsis size={18}/><span>{extraActive ? types[type] : 'More'}</span><ChevronDown size={15}/>
      </button>
      {open && <div className="filter-list extra-categories" aria-label="More card categories">
        {extraTypes.map(value => {
          const Icon = icons[value];
          return <button key={value} aria-pressed={type === value} onClick={() => select(value)}><Icon size={16}/>{types[value]}</button>;
        })}
      </div>}
    </div>
  </div>;
}

function Filter({label, options, values, onChange, open, onToggle}) {
  return <div className="filter">
    <button className={`filter-button${values.length ? ' filter-active' : ''}`} type="button" onClick={onToggle} aria-expanded={open}>
      {label}{values.length > 0 && <span className="filter-count">{values.length}</span>}<ChevronDown size={15}/>
    </button>
    {open && <div className="filter-list" aria-label={label}>
      {options.map(option => <label key={option.value}>
        <input type="checkbox" checked={values.includes(option.value)} onChange={() => onChange(option.value)}/>
        <span>{option.label}</span>
      </label>)}
    </div>}
  </div>;
}

function Modal({title, close, children, wide = false}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  return <dialog ref={ref} className={`dialog${wide ? ' dialog-wide' : ''}`} aria-labelledby="dialog-title"
    onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="dialog-body">
      <header className="dialog-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close" onClick={close}><X size={20}/></button></header>
      {children}
    </div>
  </dialog>;
}

function Deck({entries, total, changeQuantity, clear, openPrint, compact = false}) {
  const [confirmClear, setConfirmClear] = useState(false);
  return <div className={`deck${compact ? ' deck-compact' : ''}`}>
    {!compact && <div className="deck-heading"><div className="deck-title-icon"><Layers3 size={20}/></div><div><h2>Your deck</h2><p>{total} {total === 1 ? 'card' : 'cards'} selected</p></div></div>}
    {entries.length ? <>
      <ul className="deck-items" aria-label="Selected cards">
        {entries.map(({card, quantity}) => <li key={card.id}>
          <CardIcon card={card}/>
          <div className="deck-item-text"><span>{card.name}</span><small>{card.edition} · {typeLabels[card.type]}</small></div>
          <div className="quantity">
            <button className="icon-button" aria-label={`Decrease ${card.name} quantity`} onClick={() => changeQuantity(card.id, -1)}><Minus size={14}/></button><span>{quantity}</span>
            <button className="icon-button" aria-label={`Increase ${card.name} quantity`} disabled={quantity >= 99} onClick={() => changeQuantity(card.id, 1)}><Plus size={14}/></button>
          </div>
        </li>)}
      </ul>
      <div className="deck-clear">{confirmClear ? <><span>Clear all {total}?</span><button className="text-button" onClick={() => { clear(); setConfirmClear(false); }}>Clear deck</button><button className="text-button muted" onClick={() => setConfirmClear(false)}>Cancel</button></> : <button className="text-button muted" onClick={() => setConfirmClear(true)}>Clear deck</button>}</div>
    </> : <div className="deck-empty">
      <div className="stack-art" aria-hidden="true"><span/><span/><div><Sparkles size={25} strokeWidth={1.25}/></div></div>
      <h3>Your deck is empty</h3>
      <p>Pick cards from the catalog to build your print sheet.</p>
    </div>}
    <div className="deck-footer">
      <div className="trim"><ScanLine size={17}/><span>Standard sleeve size</span><strong>63 × 88 mm</strong></div>
      <button className="button primary full" onClick={openPrint} disabled={!total}><Printer size={18}/> Preview &amp; export PDF</button>
    </div>
  </div>;
}

function SheetPreview({page, cropMarks, inkSaving}) {
  if (!page) return null;
  const mm = value => `${100 * value / page.width}cqw`;
  const points = value => mm(value * 25.4 / 72);
  return <div className="paper" role="img" aria-label={`Print sheet with ${page.faces.length} ${page.faces.length === 1 ? 'card face' : 'card faces'}`}
    style={{'--paper-ratio': `${page.width} / ${page.height}`, '--paper-inset': mm(3.6)}}>
    {page.faces.map((face, index) => <div className="paper-card" key={index}
      style={{left: mm(face.x), top: mm(face.y), width: mm(face.width), height: mm(face.height), '--card-accent': inkSaving ? '#343b44' : face.color, '--card-tint': inkSaving ? '#fff' : face.tint}}>
      <div className="paper-card-header" style={{height: mm(face.headerBottom)}}/>
      <div className="paper-card-line paper-card-label" style={{top: mm(5.2), fontSize: points(6.6)}}>{face.label}</div>
      {face.titleLines.map((line, lineIndex) => <div key={lineIndex} className="paper-card-line paper-card-title" style={{top: mm(face.titleY + lineIndex * face.titleStep), fontSize: points(face.titleSize)}}>{line}</div>)}
      {face.contextLines.map((line, lineIndex) => <div key={lineIndex} className="paper-card-line paper-card-context" style={{top: mm(face.contextY + lineIndex * 2.8), fontSize: points(7.4)}}>{line}</div>)}
      {face.bodyLines.map((line, lineIndex) => <div key={lineIndex} className={`paper-card-line${line.metadata ? ' paper-card-meta' : ''}`} style={{top: mm(line.y), fontSize: points(line.size)}}>{line.text}</div>)}
      <div className="paper-card-footer" style={{top: mm(face.height - 7.1), fontSize: points(5.35)}}>{face.card.source}{face.parts > 1 && <strong>{face.part} / {face.parts}</strong>}</div>
      {cropMarks && ['tl', 'tr', 'bl', 'br'].map(corner => <i key={corner} className={`crop-mark ${corner}`} aria-hidden="true"/>)}
    </div>)}
  </div>;
}

function RuleFiles({onImport, busy, label = 'Import rules', targetIds = [], allowFolder = false}) {
  const file = useRef(null);
  const folder = useRef(null);
  const [message, setMessage] = useState('');

  async function readFiles(event) {
    const fromFolder = event.currentTarget.webkitdirectory;
    const selected = [...event.currentTarget.files].filter(file => !fromFolder || rulesDataFile.test(file.name));
    event.currentTarget.value = '';
    if (!selected.length) {
      if (fromFolder) setMessage('Choose a 5etools data folder that contains rules JSON.');
      return;
    }
    setMessage('');
    try {
      const {count, matched, stored} = await onImport(selected, targetIds);
      const cardCount = `${count.toLocaleString()} ${count === 1 ? 'card' : 'cards'}`;
      const result = targetIds.length
        ? `${matched} of ${targetIds.length} ${targetIds.length === 1 ? 'card' : 'cards'} received rules.${matched < targetIds.length ? ' Choose the matching JSON and its related files together.' : ''}`
        : `${cardCount} imported.${matched ? ` Rules loaded for ${matched.toLocaleString()} catalog ${matched === 1 ? 'card' : 'cards'}.` : ''}`;
      setMessage(`${result.trim()}${stored ? '' : ' Imports are available for this visit. Browser storage is unavailable.'}`);
    } catch (error) {
      setMessage(error?.message || 'The files could not be imported.');
    }
  }

  return <div className="rule-files">
    <input ref={file} type="file" accept=".json,application/json" multiple onChange={readFiles} className="visually-hidden" tabIndex={-1}/>
    <div className="rule-file-actions">
      <button type="button" className="button secondary" onClick={() => file.current.click()} disabled={busy}><FolderUp size={16}/>{busy ? 'Working…' : label}</button>
      {allowFolder && 'webkitdirectory' in HTMLInputElement.prototype && <>
        <input ref={folder} type="file" webkitdirectory="" multiple onChange={readFiles} className="visually-hidden" tabIndex={-1}/>
        <button type="button" className="button secondary" onClick={() => folder.current.click()} disabled={busy}>Choose data folder</button>
      </>}
    </div>
    {message && <p role="status" className="import-status">{message}</p>}
  </div>;
}

function PrintView({entries, onImport, importBusy}) {
  const [pdf, setPdf] = useState(null);
  const [paper, setPaper] = useState('a4');
  const [inkSaving, setInkSaving] = useState(false);
  const [cropMarks, setCropMarks] = useState(true);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    import('./pdf.js').then(module => { if (active) setPdf(module); }).catch(() => { if (active) setError('The PDF editor could not be loaded. Close the preview and try again.'); });
    return () => { active = false; };
  }, []);

  const plan = useMemo(() => pdf?.planPrint(entries, {paper}), [pdf, entries, paper]);
  const current = Math.min(page, Math.max(0, (plan?.sheetCount ?? 1) - 1));
  const pendingRules = entries.filter(({card}) => canImportRules(card)).map(({card}) => card.id);
  const localRules = entries.filter(({card}) => card.contentMode === 'imported').length;
  async function download() {
    try { await pdf.downloadPrintPdf(entries, {paper, inkSaving, cropMarks}); }
    catch { setError('The PDF could not be saved. Keep your deck open and try the download again.'); }
  }

  return <div className="print-layout">
    <div className={`print-preview${inkSaving ? ' ink' : ''}`}>
      {plan ? <SheetPreview page={plan.pages[current]} cropMarks={cropMarks} inkSaving={inkSaving}/> : <p className="muted">{error ? 'Preview unavailable.' : 'Preparing preview…'}</p>}
      {plan?.sheetCount > 1 && <div className="sheet-nav">
        <button className="icon-button" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="Previous sheet"><ChevronLeft size={18}/></button>
        <span>Sheet {current + 1} of {plan.sheetCount}</span>
        <button className="icon-button" disabled={current + 1 >= plan.sheetCount} onClick={() => setPage(current + 1)} aria-label="Next sheet"><ChevronRight size={18}/></button>
      </div>}
    </div>
    <div className="print-options">
      <label htmlFor="paper-size">Paper size</label><div className="select-wrap"><select id="paper-size" value={paper} onChange={event => { setPaper(event.target.value); setPage(0); }}><option value="a4">A4 (210 × 297 mm)</option><option value="letter">US Letter (8.5 × 11 in)</option></select><ChevronDown size={15}/></div>
      <label className="check-option"><input type="checkbox" checked={cropMarks} onChange={event => setCropMarks(event.target.checked)}/> Cutting guides</label>
      <label className="check-option"><input type="checkbox" checked={inkSaving} onChange={event => setInkSaving(event.target.checked)}/> Ink-saving mode</label>
      {pendingRules.length > 0 && <div className="import-rules-panel">
        <p>Add the rules for {pendingRules.length} selected {pendingRules.length === 1 ? 'reference card' : 'reference cards'} from your 5etools JSON files.</p>
        <RuleFiles onImport={onImport} busy={importBusy} targetIds={pendingRules}/>
      </div>}
      {localRules > 0 && <p className="local-rules-status" role="status"><Check size={16}/>{localRules} {localRules === 1 ? 'card includes' : 'cards include'} local rules.</p>}
      {plan && <p className="print-summary">{plan.faceCount} {plan.faceCount === 1 ? 'card face' : 'card faces'} · {plan.sheetCount} {plan.sheetCount === 1 ? 'sheet' : 'sheets'}{plan.faceCount > plan.cardCount && <span>Includes continuation cards for longer rules.</span>}</p>}
      <p>Print at <strong>100% / Actual size</strong> for 63 × 88 mm cards.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary full" disabled={!plan?.sheetCount || importBusy} onClick={download}><ArrowDownToLine size={18}/> Download PDF</button>
    </div>
  </div>;
}

function SourceView({sources, imported, onImport, onDelete, importBusy}) {
  const [deleteMessage, setDeleteMessage] = useState('');
  const [clearing, setClearing] = useState(false);

  async function clearImportedCards() {
    const removed = await onDelete();
    setDeleteMessage(removed ? 'Imported rules removed.' : 'Could not remove rules from browser storage. Try again.');
    setClearing(false);
  }

  return <div className="sources-content">
    <div className="sources-import"><div className="deck-title-icon"><FolderUp size={20}/></div><div><h3>Import 5etools JSON</h3><p>Matching catalog cards gain the rules from your files, including cards already in your deck. Select related files together. Rules are stored in this browser.</p></div>
      <RuleFiles onImport={onImport} busy={importBusy} label="Choose files" allowFolder/>
    </div>
    {deleteMessage && <p role="status" className="import-status">{deleteMessage}</p>}
    {imported > 0 && <div className="import-status">{imported.toLocaleString()} imports · {clearing ? <><button className="text-button" disabled={importBusy} onClick={clearImportedCards}>Confirm removal</button> · <button className="text-button muted" onClick={() => setClearing(false)}>Cancel</button></> : <button className="text-button muted" disabled={importBusy} onClick={() => setClearing(true)}>Remove imports</button>}</div>}
    <div className="attributions"><h3>Built-in rules</h3>
      {sources.map(source => <p key={source.id}>{source.attribution} <a href={source.licenseUrl} target="_blank" rel="noreferrer">CC BY 4.0</a></p>)}
      <p>SRD rules are formatted for cards. Additional reference cards include available game statistics and a link to their source. <a href="https://www.dndbeyond.com/srd" target="_blank" rel="noreferrer">Read the official SRDs</a>. <a href="https://5etools.evrimmutlu.io/" target="_blank" rel="noreferrer">Open 5etools</a>.</p>
    </div>
  </div>;
}

function App() {
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState(false);
  const [imported, setImported] = useState([]);
  const [importBusy, setImportBusy] = useState(false);
  const [importsReady, setImportsReady] = useState(false);
  const [deck, setDeck] = useState(loadDeck);
  const [type, setType] = useState('spell');
  const [edition, setEdition] = useState('all');
  const [search, setSearch] = useState('');
  const [classes, setClasses] = useState([]);
  const [levels, setLevels] = useState([]);
  const [sourceFilter, setSourceFilter] = useState([]);
  const [subclasses, setSubclasses] = useState([]);
  const [sort, setSort] = useState('featured');
  const [filter, setFilter] = useState('');
  const [visibleCount, setVisibleCount] = useState(rowsPerPage);
  const [dialog, setDialog] = useState(null);
  const searchRef = useRef(null);
  const filtersRef = useRef(null);
  const [notice, setNotice] = useState('');
  const recoveryImports = useRef(new Set());

  useEffect(() => {
    const controller = new AbortController();
    fetch('/catalog.json', {signal: controller.signal}).then(response => {
      if (!response.ok) throw new Error('Catalog not available');
      return response.json();
    }).then(result => {
      if (!Array.isArray(result.cards)) throw new Error('Invalid catalog');
      setCatalog(result);
    }).catch(error => { if (error.name !== 'AbortError') setCatalogError(true); });
    getImports().then(setImported).catch(() => {}).finally(() => setImportsReady(true));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') setFilter('');
      if (event.key === '/' && !dialog && !event.target.closest('input, textarea, select, [contenteditable]')) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    const onPointer = event => { if (!filtersRef.current?.contains(event.target)) setFilter(''); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [dialog]);

  function resetFilters() {
    setClasses([]);
    setLevels([]);
    setSourceFilter([]);
    setSubclasses([]);
    setFilter('');
    setSearch('');
    setVisibleCount(rowsPerPage);
  }

  const {cards: allCards, byId: cardsById} = useMemo(() => mergeRuleText(catalog?.cards ?? [], imported), [catalog, imported]);
  const quantities = useMemo(() => remapDeck(deck, cardsById), [deck, cardsById]);
  useEffect(() => { saveDeck(quantities); }, [quantities]);
  const editionCards = useMemo(() => edition === 'all' ? allCards : allCards.filter(card => card.edition === edition), [allCards, edition]);
  const categoryCards = useMemo(() => editionCards.filter(card => card.type === type), [editionCards, type]);
  const entries = useMemo(() => Object.entries(quantities).flatMap(([id, quantity]) => cardsById.has(id) ? [{card: cardsById.get(id), quantity}] : []), [cardsById, quantities]);
  const total = entries.reduce((sum, {quantity}) => sum + quantity, 0);
  const classOptions = useMemo(() => [...new Set(categoryCards.flatMap(card => card.classes || []))].sort().map(value => ({value, label: value})), [categoryCards]);
  const levelOptions = useMemo(() => [...new Set(categoryCards.flatMap(card => card.level != null ? [card.level] : []))].sort((a, b) => a - b).map(value => ({value, label: levelLabel(value)})), [categoryCards]);
  const subclassOptions = useMemo(() => [...new Set(categoryCards.flatMap(card => card.subclass || []))].sort().map(value => ({value, label: value})), [categoryCards]);
  const sourceOptions = useMemo(() => [...new Map(categoryCards.map(card => [card.source, {value: card.source, label: card.sourceTitle || card.source}])).values()]
    .sort((a, b) => a.label.localeCompare(b.label, 'en')), [categoryCards]);
  const filtered = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = categoryCards.filter(card => {
      if (classes.length && !classes.some(name => card.classes?.includes(name))) return false;
      if (levels.length && !levels.includes(card.level)) return false;
      if (sourceFilter.length && !sourceFilter.includes(card.source)) return false;
      if (subclasses.length && !subclasses.includes(card.subclass)) return false;
      if (!words.length) return true;
      const fields = [card.name, card.school, card.subclass, card.source, card.sourceTitle, ...(card.aliases ?? []), ...(card.classes ?? [])].join(' ').toLowerCase();
      return words.every(word => fields.includes(word));
    });
    return orderCards(matches, sort, type);
  }, [categoryCards, classes, levels, sourceFilter, subclasses, search, sort, type]);

  function selectCategory(value) {
    if (value !== type) {
      setType(value);
      resetFilters();
      setSort('featured');
    } else setFilter('');
  }

  function toggleFilter(setter, value) {
    setter(previous => previous.includes(value) ? previous.filter(item => item !== value) : [...previous, value]);
    setVisibleCount(rowsPerPage);
  }

  function changeQuantity(id, amount) {
    setDeck(previous => {
      const next = remapDeck(previous, cardsById);
      const quantity = (next[id] || 0) + amount;
      if (amount > 0 && quantity > 99) return previous;
      if (quantity > 0) next[id] = quantity;
      else delete next[id];
      return next;
    });
  }

  function selectCard(card) {
    const quantity = quantities[card.id];
    changeQuantity(card.id, quantity ? -quantity : 1);
    setNotice(`${card.name} ${quantity ? 'removed from' : 'added to'} your deck`);
  }

  async function addImports(files, targetIds) {
    setImportBusy(true);
    try {
      const [{importFiveTools}, documents] = await Promise.all([
        import('./lib/five-tools.js'),
        Promise.all(files.map(async file => {
          const text = (await file.text()).replace(/^\uFEFF/, '');
          try { return JSON.parse(text); }
          catch { throw new Error(`${file.name} does not contain valid JSON.`); }
        })),
      ]);
      const cards = importFiveTools(documents);
      if (!cards.length) throw new Error('These files did not contain supported cards.');
      const combined = new Map(imported.map(card => [card.id, card]));
      for (const card of cards) {
        const previous = combined.get(card.id);
        if (!previous?.description || (card.description && (!card.rulesIncomplete || previous.rulesIncomplete))) combined.set(card.id, card);
      }
      const updated = cards.map(({id}) => combined.get(id));
      let stored = true;
      try {
        await putImports(updated);
        for (const {id} of updated) recoveryImports.current.delete(id);
      } catch {
        stored = false;
        const existingIds = new Set(imported.map(card => card.id));
        for (const {id} of updated) if (!existingIds.has(id)) recoveryImports.current.add(id);
      }
      const next = [...combined.values()];
      const {byId} = mergeRuleText(catalog?.cards ?? [], next);
      const matches = new Set(updated.flatMap(card => {
        const resolved = byId.get(card.id);
        return card.description && resolved?.id !== card.id && resolved?.contentMode === 'imported' ? [resolved.id] : [];
      }));
      setImported(next);
      return {count: cards.length, matched: targetIds.length ? targetIds.filter(id => matches.has(id)).length : matches.size, stored};
    } finally {
      setImportBusy(false);
    }
  }

  async function removeImports() {
    setImportBusy(true);
    try {
      try { await deleteImports(); }
      catch { if (imported.some(card => !recoveryImports.current.has(card.id))) return false; }
      setDeck(previous => Object.fromEntries(Object.entries(remapDeck(previous, cardsById)).filter(([id]) => !id.startsWith('import:'))));
      setImported([]);
      recoveryImports.current.clear();
      return true;
    } finally {
      setImportBusy(false);
    }
  }

  const activeCard = cardsById.get(dialog?.cardId);
  const importUnavailable = importBusy || !importsReady;
  const close = () => setDialog(null);
  const openPrint = () => setDialog({name: 'print'});
  const deckProps = {entries, total, changeQuantity, clear: () => setDeck({}), openPrint};
  const hasFilters = search || classes.length > 0 || levels.length > 0 || subclasses.length > 0 || sourceFilter.length > 0;

  return <>
    <header className="site-header">
      <div className="header-inner">
        <a href="#top" className="brand" aria-label="Grimoire home"><img src="/deck-mark.svg" alt="" width="38" height="38"/><span><strong>Grimoire</strong><small>D&amp;D 5E CARD WORKSHOP</small></span></a>
        <nav aria-label="Main navigation"><a className="nav-link current" href="#catalog"><BookOpen size={16}/> Catalog</a><button className="nav-link" onClick={() => setDialog({name: 'sources'})}><FolderUp size={16}/> Sources</button></nav>
        <div className="header-actions"><button className="nav-link guide-link" onClick={() => setDialog({name: 'guide'})}><CircleHelp size={16}/> Print guide</button>
          <button className="header-deck button secondary" onClick={() => setDialog({name: 'deck'})}><Layers3 size={17}/><span>My deck</span><b>{total}</b></button></div>
      </div>
    </header>

    <main className="shell" id="top">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content"><p className="eyebrow"><Dices size={17}/> THE TABLETOP CARD WORKSHOP</p>
          <h1 id="hero-title">Your rules, <em>in hand.</em></h1>
          <p className="hero-intro">Build a deck of D&amp;D 5e reference cards, then print, cut, and sleeve them for your next session.</p>
          <div className="hero-spec"><span><ScanLine size={16}/> 63 × 88 mm</span><span><Printer size={15}/> A4 &amp; US Letter</span></div>
        </div>
      </section>

      <div className="workspace">
        <section className="catalog" id="catalog" aria-labelledby="catalog-title">
          <div className="catalog-heading">
            <div><h2 id="catalog-title">Card catalog</h2><p>Find the rules you want at your table.</p></div>
            <div className="edition" role="group" aria-label="Rules edition">{['all', '2024', '2014'].map(year => <button key={year} aria-pressed={edition === year} onClick={() => { if (edition !== year) { setEdition(year); resetFilters(); } }}>{year === 'all' ? 'All' : year}</button>)}</div>
          </div>
          <div ref={filtersRef}>
            <CategoryPicker type={type} select={selectCategory} open={filter === 'categories'} toggle={() => setFilter(filter === 'categories' ? '' : 'categories')}/>
            <div className="catalog-controls">
              <div className="search"><Search size={19}/><input ref={searchRef} type="search" aria-label={`Search ${types[type].toLowerCase()}`} placeholder={`Search ${types[type].toLowerCase()}…`} value={search}
                onFocus={() => setFilter('')} onChange={event => { setSearch(event.target.value); setVisibleCount(rowsPerPage); }}/>
                {search ? <button className="icon-button" aria-label="Clear search" onClick={() => { setSearch(''); setVisibleCount(rowsPerPage); searchRef.current.focus(); }}><X size={16}/></button> : <kbd>/</kbd>}
              </div>
              <div className="filters">
                {classOptions.length > 0 && <Filter label="Classes" options={classOptions} values={classes} onChange={value => toggleFilter(setClasses, value)} open={filter === 'classes'} onToggle={() => setFilter(filter === 'classes' ? '' : 'classes')}/>}
                {subclassOptions.length > 0 ? <Filter label="Subclass" options={subclassOptions} values={subclasses} onChange={value => toggleFilter(setSubclasses, value)} open={filter === 'subclasses'} onToggle={() => setFilter(filter === 'subclasses' ? '' : 'subclasses')}/>
                  : levelOptions.length > 0 && <Filter label="Levels" options={levelOptions} values={levels} onChange={value => toggleFilter(setLevels, value)} open={filter === 'levels'} onToggle={() => setFilter(filter === 'levels' ? '' : 'levels')}/>}
                {sourceOptions.length > 1 && <Filter label="Source" options={sourceOptions} values={sourceFilter} onChange={value => toggleFilter(setSourceFilter, value)} open={filter === 'source'} onToggle={() => setFilter(filter === 'source' ? '' : 'source')}/>}
              </div>
            </div>
          </div>
          <div className="result-bar"><div className="result-number" aria-live="polite">{catalog ? `${filtered.length.toLocaleString()} ${filtered.length === 1 ? 'result' : 'results'}` : catalogError ? 'Catalog unavailable' : 'Loading catalog…'}
            {hasFilters && <button className="text-button" onClick={resetFilters}>Clear filters</button>}</div>
            <label className="sort"><span>Sort by</span><div className="select-wrap"><select aria-label="Sort results" value={sort} onChange={event => { setSort(event.target.value); setVisibleCount(rowsPerPage); }}><option value="featured">Featured</option><option value="name">Name A–Z</option>{levelOptions.length > 0 && <option value="level">Level</option>}</select><ChevronDown size={14}/></div></label>
          </div>
          {catalogError && <div className="catalog-empty"><CircleHelp size={27}/><h3>Couldn’t load the built-in catalog</h3><button className="button secondary" onClick={() => location.reload()}>Retry</button></div>}
          {catalog && !filtered.length && <div className="catalog-empty"><Search size={27}/><h3>No matching cards</h3><p>Try another search or clear your filters.</p>{hasFilters && <button className="button secondary" onClick={resetFilters}>Clear filters</button>}</div>}
          <div className="cards-grid">{filtered.slice(0, visibleCount).map(card => <CardTile key={card.id} card={card} quantity={quantities[card.id]} onSelect={() => selectCard(card)} onOpen={() => setDialog({name: 'card', cardId: card.id})}/>)}</div>
          {visibleCount < filtered.length && <div className="load-more"><button className="button secondary" onClick={() => setVisibleCount(previous => previous + rowsPerPage)}>Show more cards <ChevronDown size={16}/></button></div>}
        </section>
        <aside className="desktop-deck" aria-label="Your deck"><Deck {...deckProps}/></aside>
      </div>
      <footer className="site-footer"><span>Grimoire · D&amp;D 5e Card Workshop</span><button className="text-button muted" onClick={() => setDialog({name: 'sources'})}>Rules &amp; attribution</button></footer>
    </main>

    <div className="mobile-deck"><button className="button primary full" onClick={() => setDialog({name: 'deck'})}><Layers3 size={19}/> My deck <span>{total}</span></button></div>
    <div className="visually-hidden" role="status">{notice}</div>

    {dialog?.name === 'deck' && <Modal title={`Your deck · ${total}`} close={close}><Deck {...deckProps} compact/></Modal>}
    {dialog?.name === 'guide' && <Modal title="Print guide" close={close}>
      <ol className="guide-steps"><li><strong>Build your deck.</strong> Add references from any category or rules edition. Use the quantity controls for copies.</li><li><strong>Export a PDF.</strong> Choose A4 or US Letter. Longer rules can span continuation cards.</li><li><strong>Print at 100%.</strong> Choose “Actual size” in your print dialog. Cut along the guides to get 63 × 88 mm cards, then slide them into standard-size sleeves.</li></ol>
    </Modal>}
    {dialog?.name === 'sources' && <Modal title="Sources & imports" close={close}><SourceView sources={catalog?.sources ?? []} imported={imported.length} onImport={addImports} onDelete={removeImports} importBusy={importUnavailable}/></Modal>}
    {dialog?.name === 'print' && <Modal title="Print preview" close={close} wide><PrintView entries={entries} onImport={addImports} importBusy={importUnavailable}/></Modal>}
    {activeCard && <Modal title={activeCard.name} close={close}>
      <div className="card-detail">
        <div className="detail-top"><CardIcon card={activeCard}/><div><strong>{cardSubtitle(activeCard)}</strong><p>{[typeLabels[activeCard.type], activeCard.edition, activeCard.sourceTitle || activeCard.source, activeCard.page ? `p. ${activeCard.page}` : ''].filter(Boolean).join(' · ')}</p></div></div>
        {activeCard.metadata?.length > 0 && <dl>{activeCard.metadata.map(({label, value}, index) => <div key={`${label}-${index}`}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {activeCard.classes?.length > 0 && <p className="card-classes">{activeCard.classes.join(' · ')}</p>}
        {activeCard.contentMode === 'imported' && <p className="local-rules-status"><Check size={16}/> Local rules included in PDF</p>}
        {activeCard.rulesIncomplete && <p className="card-classes">Import the related JSON files together to resolve the rest of this card.</p>}
        {activeCard.description && <div className="rules-description">{activeCard.description}</div>}
        {canImportRules(activeCard) && <div className="import-rules-panel"><p>{importHints[activeCard.type]} Rules are stored in this browser and included in the PDF.</p><RuleFiles onImport={addImports} busy={importUnavailable} targetIds={[activeCard.id]}/></div>}
        <div className="detail-footer">
          {activeCard.sourceUrl && <a className="button secondary" href={activeCard.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={16}/> Open in 5etools</a>}
          <button className={`button ${quantities[activeCard.id] ? 'secondary' : 'primary'}`} onClick={() => selectCard(activeCard)}>{quantities[activeCard.id] ? <><Check size={17}/> In deck · remove</> : <><Plus size={17}/> Add to deck</>}</button>
        </div>
      </div>
    </Modal>}
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
