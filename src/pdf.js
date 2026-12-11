import { jsPDF } from 'jspdf';
import { typeLabels } from './catalog.js';
import printFonts from './pdf-fonts.json' with { type: 'json' };

const TRIM_WIDTH = 63;
const TRIM_HEIGHT = 88;
const GUTTER = 2;
const GRID_SIZE = 3;
const PER_SHEET = GRID_SIZE ** 2;
const INSET = 3.6;
const CONTENT_WIDTH = TRIM_WIDTH - INSET * 2;
const FOOTER_EDGE = TRIM_HEIGHT - 7.1;
const COLOR = { ink: '#233142', muted: '#526071', rule: '#cdd3db', trim: '#6d7784' };
const GRAYSCALE = { ink: '#202020', muted: '#505050', rule: '#cecece', trim: '#757575', accent: '#343434' };

const PAPER = {
  a4: { width: 210, height: 297, label: 'A4' },
  letter: { width: 215.9, height: 279.4, label: 'US Letter' },
};

const TYPES = {
  spell: { label: 'Spell', color: '#503294', tint: '#f0ebfa' },
  condition: { label: 'Condition', color: '#8c263e', tint: '#faeaf0' },
  feat: { label: 'Feat', color: '#7b4b0c', tint: '#faf1dc' },
  classFeature: { label: 'Class feature', color: '#185c54', tint: '#e7f4ee' },
  subclassFeature: { label: 'Subclass feature', color: '#1c517a', tint: '#e9f3fb' },
  item: { label: 'Item', color: '#79501d', tint: '#f9efe4' },
  subclass: { label: 'Subclass', color: '#1c517a', tint: '#e9f3fb' },
  optionalFeature: { label: 'Optional feature', color: '#185c54', tint: '#e7f4ee' },
  background: { label: 'Background', color: '#7b4b0c', tint: '#faf1dc' },
  species: { label: 'Species', color: '#185c54', tint: '#e7f4ee' },
  action: { label: 'Action', color: '#8c263e', tint: '#faeaf0' },
  monster: { label: 'Monster', color: '#435369', tint: '#eff2f6' },
  other: { label: 'Rules reference', color: '#435369', tint: '#eff2f6' },
};

const SRD = {
  'SRD 5.1': 'https://dnd.wizards.com/resources/systems-reference-document',
  'SRD 5.2.1': 'https://www.dndbeyond.com/srd',
};
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
const POINTS_TO_MM = 25.4 / 72;
const BODY_FONT = 'Noto Sans';
const TITLE_FONT = 'Noto Serif';
let measurementPdf;

function newPdf(paper) {
  const { width, height } = PAPER[paper];
  const doc = new jsPDF({ unit: 'mm', format: [width, height], precision: 4, compress: true, putOnlyUsedFonts: true });
  for (const [key, family, weight] of [
    ['sans', BODY_FONT, 'normal'],
    ['sansBold', BODY_FONT, 'bold'],
    ['serifBold', TITLE_FONT, 'bold'],
  ]) {
    const filename = `${key}.ttf`;
    doc.addFileToVFS(filename, printFonts[key]);
    doc.addFont(filename, family, weight);
  }
  return doc;
}

function printText(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00ad\u200b\u200e\u200f\u2060\ufeff]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/←/g, '<-')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[⅐-⅞]/g, fraction => fraction.normalize('NFKC').replace('⁄', '/'));
}

function wrapped(doc, text, size, font = BODY_FONT, weight = 'normal') {
  doc.setFont(font, weight).setFontSize(size);
  return doc.splitTextToSize(text, CONTENT_WIDTH - 0.3);
}

function longTitle(doc, name) {
  for (const size of [14, 12, 10]) {
    const lines = wrapped(doc, name, size, TITLE_FONT, 'bold');
    if (lines.length <= 3) return { lines, size };
  }

  const lines = wrapped(doc, name, 10, TITLE_FONT, 'bold').slice(0, 3);
  let lastLine = lines[2];
  while (doc.getTextWidth(`${lastLine}...`) > CONTENT_WIDTH - 0.3) lastLine = lastLine.slice(0, -1);
  lines[2] = `${lastLine.trimEnd()}...`;
  return { lines, size: 10, overflow: name };
}

function cardContext(card) {
  if (card.type === 'spell') {
    const level = card.level === 0 ? 'Cantrip' : (card.level ? `Level ${card.level}` : '');
    return [level, card.school].filter(Boolean).join(' · ');
  }
  if (['classFeature', 'subclassFeature', 'subclass', 'optionalFeature'].includes(card.type)) {
    return [card.classes?.join(', '), card.subclass, card.level ? `Level ${card.level}` : '']
      .filter(Boolean)
      .join(' · ');
  }
  return '';
}

function planHeader(doc, card) {
  const type = TYPES[card.type] ?? TYPES.other;
  const name = printText(card.name).replace(/\s+/g, ' ').trim() || 'Untitled';
  const title = longTitle(doc, name);
  const titleY = 12;
  const titleStep = title.size * POINTS_TO_MM * 1.02;
  const titleEnd = titleY + (title.lines.length - 1) * titleStep;
  const context = printText(cardContext(card));
  const contextLines = context ? wrapped(doc, context, 7.4) : [];
  const visibleContext = contextLines.length <= 2 ? contextLines : [];
  const contextY = titleEnd + 3.7;
  const headerBottom = visibleContext.length ? contextY + visibleContext.length * 2.8 : titleEnd + 2.9;

  return {
    label: [(typeLabels[card.type] ?? type.label).toUpperCase(), card.edition, card.contentMode === 'reference' ? 'REF' : ''].filter(Boolean).join(' · '),
    color: type.color,
    tint: type.tint,
    titleLines: title.lines,
    titleSize: title.size,
    titleY,
    titleStep,
    contextLines: visibleContext,
    contextY,
    headerBottom,
    overflow: [title.overflow, contextLines.length > 2 && context].filter(Boolean),
  };
}

function bodyBlocks(card, overflow) {
  const details = (card.metadata ?? [])
    .filter(({ label, value }) => label && value !== null && value !== undefined && value !== '')
    .map(({ label, value }) => ({ text: printText(`${label}: ${value}`), metadata: true, gap: 0.15 }));
  const rules = printText(card.description)
    .split('\n')
    .map(line => line.replace(/[\t ]+/g, ' ').trim())
    .filter(Boolean)
    .map(text => ({ text, metadata: false, gap: 1.1 }));

  return [
    ...overflow.map(text => ({ text, metadata: true, gap: 0.15 })),
    ...details,
    ...rules,
    ...(card.rulesIncomplete ? [{ text: 'Some linked rules were missing from the imported files.', metadata: true, gap: 1.1 }] : []),
    ...(card.contentMode === 'reference' && card.sourceUrl ? [{ text: 'Full rules on 5etools (source link below).', metadata: false, gap: 1.1 }] : []),
  ];
}

function paginateText(doc, blocks, headerBottom, nextHeaderBottom, size) {
  const continuationY = nextHeaderBottom + 4;
  const pages = [[]];
  let page = pages[0];
  let cursor = headerBottom + 4;
  for (const block of blocks) {
    const fontSize = block.metadata ? 7.15 : size;
    const step = fontSize * POINTS_TO_MM * 1.27;
    const lines = wrapped(doc, block.text, fontSize);
    if (page.length) cursor += block.gap;

    const firstLinesHeight = (Math.min(2, lines.length) - 1) * step;
    if (cursor + firstLinesHeight > FOOTER_EDGE - 1.7) {
      page = [];
      pages.push(page);
      cursor = continuationY;
    }

    for (const text of lines) {
      if (cursor > FOOTER_EDGE - 1.7) {
        page = [];
        pages.push(page);
        cursor = continuationY;
      }
      page.push({ text, y: cursor, size: fontSize, metadata: block.metadata });
      cursor += step;
    }
  }
  return pages;
}

function planCard(doc, card) {
  const header = planHeader(doc, card);
  const continuation = {
    ...header,
    label: `${header.label} · CONTINUED`,
    contextLines: [],
    headerBottom: header.titleY + (header.titleLines.length - 1) * header.titleStep + 2.9,
  };
  const blocks = bodyBlocks(card, header.overflow);
  let textPages = paginateText(doc, blocks, header.headerBottom, continuation.headerBottom, 9.35);
  if (textPages.length > 1) textPages = paginateText(doc, blocks, header.headerBottom, continuation.headerBottom, 8.2);
  return textPages.map((bodyLines, index) => ({
    ...(index ? continuation : header),
    card,
    width: TRIM_WIDTH,
    height: TRIM_HEIGHT,
    bodyLines,
    part: index + 1,
    parts: textPages.length,
  }));
}

function makePlan(doc, entries, paper) {
  const { width, height } = PAPER[paper];
  const left = (width - TRIM_WIDTH * GRID_SIZE - GUTTER * (GRID_SIZE - 1)) / 2;
  const top = (height - TRIM_HEIGHT * GRID_SIZE - GUTTER * (GRID_SIZE - 1)) / 2;
  const layouts = new Map();
  const pages = [];
  let cardCount = 0;
  let faceCount = 0;
  for (const entry of entries) {
    const card = entry.card ?? entry;
    const quantity = entry.quantity ?? 1;
    if (!Number.isSafeInteger(quantity) || quantity < 1) continue;
    if (!layouts.has(card)) layouts.set(card, planCard(doc, card));
    const layout = layouts.get(card);
    cardCount += quantity;

    for (let copy = 0; copy < quantity; copy += 1) {
      for (const face of layout) {
        const slot = faceCount % PER_SHEET;
        if (slot === 0) pages.push({ width, height, faces: [] });
        const x = left + (slot % GRID_SIZE) * (TRIM_WIDTH + GUTTER);
        const y = top + Math.floor(slot / GRID_SIZE) * (TRIM_HEIGHT + GUTTER);
        pages.at(-1).faces.push({ ...face, x, y });
        faceCount += 1;
      }
    }
  }

  return { pages, paper, cardCount, faceCount, sheetCount: pages.length, trimWidth: TRIM_WIDTH, trimHeight: TRIM_HEIGHT };
}

export function planPrint(entries, { paper = 'a4' } = {}) {
  const paperKey = paper === 'letter' ? 'letter' : 'a4';
  measurementPdf ??= newPdf('a4');
  return makePlan(measurementPdf, entries, paperKey);
}

function drawCropMarks(doc, face) {
  const { x, y, width, height } = face;
  const offset = 0.16;
  const reach = 1.2;
  doc.setDrawColor('#383838').setLineWidth(0.17);
  for (const cornerX of [x, x + width]) {
    for (const cornerY of [y, y + height]) {
      const dx = cornerX === x ? -1 : 1;
      const dy = cornerY === y ? -1 : 1;
      doc.line(cornerX + dx * offset, cornerY, cornerX + dx * reach, cornerY);
      doc.line(cornerX, cornerY + dy * offset, cornerX, cornerY + dy * reach);
    }
  }
}

function safeLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function drawFooter(doc, face, palette, accent) {
  const { card, x, y, part, parts } = face;
  const source = printText(card.source ?? '').replace(/\s+/g, ' ');
  const baseline = y + TRIM_HEIGHT - 3.3;
  let cursor = x + INSET;
  doc.setDrawColor(palette.rule).setLineWidth(0.17).line(cursor, y + FOOTER_EDGE, x + TRIM_WIDTH - INSET, y + FOOTER_EDGE);
  doc.setFont(BODY_FONT, 'normal').setFontSize(5.8).setTextColor(palette.muted);

  if (Object.hasOwn(SRD, source)) {
    const creditedSource = `Wizards of the Coast · ${source}`;
    const creditedWidth = doc.getTextWidth(creditedSource);
    doc.text(creditedSource, cursor, baseline);
    doc.link(cursor, baseline - 1.8, creditedWidth, 2.1, { url: SRD[source] });
    cursor += creditedWidth + 1.1;
    const label = '· CC BY 4.0';
    doc.text(label, cursor, baseline);
    doc.link(cursor, baseline - 1.8, doc.getTextWidth(label), 2.1, { url: CC_BY });
  } else if (source) {
    const sourceLabel = [source, card.page ? `p. ${card.page}` : '', card.contentMode === 'reference' ? '5etools' : ''].filter(Boolean).join(' · ');
    const label = doc.splitTextToSize(printText(sourceLabel), CONTENT_WIDTH - 12)[0];
    doc.text(label, cursor, baseline);
    const url = safeLink(card.sourceUrl);
    if (url) doc.link(cursor, baseline - 1.8, doc.getTextWidth(label), 2.1, { url });
  }

  if (parts > 1) {
    doc.setFont(BODY_FONT, 'bold').setFontSize(6.35).setTextColor(accent);
    doc.text(`${part} / ${parts}`, x + TRIM_WIDTH - INSET, baseline, { align: 'right' });
  }
}

function drawCard(doc, face, { inkSaving, cropMarks }) {
  const { x, y, width, height, label, titleSize, titleY, titleStep, titleLines, contextLines, contextY, headerBottom, bodyLines } = face;
  const palette = inkSaving ? GRAYSCALE : COLOR;
  const accent = inkSaving ? palette.accent : face.color;
  const left = x + INSET;
  if (!inkSaving) {
    doc.setFillColor(face.tint).rect(x + 0.1, y + 0.1, width - 0.2, headerBottom - 0.1, 'F');
    doc.setFillColor(accent).rect(x + 0.1, y + 0.1, width - 0.2, 1, 'F');
  }
  const border = cropMarks ? palette.rule : palette.trim;
  doc.setDrawColor(border).setLineWidth(0.18).rect(x, y, width, height, 'S');
  doc.setDrawColor(inkSaving ? palette.rule : accent).setLineWidth(0.17).line(x, y + headerBottom, x + width, y + headerBottom);
  doc.setTextColor(accent).setFont(BODY_FONT, 'bold').setFontSize(6.6).text(label, left, y + 5.2);
  doc.setTextColor(palette.ink).setFont(TITLE_FONT, 'bold').setFontSize(titleSize);
  titleLines.forEach((line, index) => doc.text(line, left, y + titleY + index * titleStep));

  doc.setTextColor(palette.muted).setFont(BODY_FONT, 'normal').setFontSize(7.4);
  contextLines.forEach((line, index) => doc.text(line, left, y + contextY + index * 2.8));
  for (const line of bodyLines) {
    doc.setTextColor(line.metadata ? accent : palette.ink).setFontSize(line.size).text(line.text, left, y + line.y);
  }
  drawFooter(doc, face, palette, accent);
  if (cropMarks) drawCropMarks(doc, face);
}

export function createPrintPdf(entries, { paper = 'a4', inkSaving = false, cropMarks = true } = {}) {
  const paperKey = paper === 'letter' ? 'letter' : 'a4';
  const doc = newPdf(paperKey);
  const plan = makePlan(doc, entries, paperKey);
  if (!plan.cardCount) throw new Error('Add a card before exporting.');

  const credits = [...new Set(entries.map(entry => (entry.card ?? entry).source))]
    .filter(source => Object.hasOwn(SRD, source))
    .map(source => `Includes adapted material from the System Reference Document (${source}) by Wizards of the Coast LLC, ${SRD[source]}. Licensed under Creative Commons Attribution 4.0 International, ${CC_BY}.`);

  doc.setProperties({
    title: 'D&D Cards',
    subject: [`${PAPER[paperKey].label} print sheets for 63 × 88 mm cards. Print at 100% (Actual Size).`, ...credits].join(' '),
    creator: 'D&D Cards · dnd-cards.evrimmutlu.io',
  });
  doc.viewerPreferences({ PrintScaling: 'None' });

  plan.pages.forEach((page, index) => {
    if (index) doc.addPage([page.width, page.height]);
    page.faces.forEach(face => drawCard(doc, face, { inkSaving, cropMarks }));
  });

  return { doc, plan };
}

export function downloadPrintPdf(entries, options) {
  const { doc, plan } = createPrintPdf(entries, options);
  doc.save(`dnd-cards-${plan.paper}.pdf`);
  return plan;
}
