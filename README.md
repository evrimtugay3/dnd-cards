# Grimoire

Grimoire turns D&D 5e references into printable 63 × 88 mm cards. The catalog includes the 2014 and 2024 rules editions. A deck can mix editions, and each card records its edition and source.

## Development

```sh
npm ci
npm run dev
npm run build
```

Deploy the contents of `dist/` to `dnd-cards.evrimmutlu.io`. The app and its catalog are served as static files. Imported cards stay in IndexedDB, and deck quantities stay in local storage.

## Catalog

The bundled catalog includes open SRD 5.1 and SRD 5.2.1 rule text and reference cards for additional 5etools records. Reference cards include available structured game statistics and a link to the corresponding 5etools entry. Attribution appears under **Sources**.

Generate a fresh `public/catalog.json` from `https://5etools.evrimmutlu.io/` with `node scripts/build-catalog.mjs --full`. Pass `--data /path/to/data` for an existing 5etools data folder or `--origin https://example.com/` for another 5etools instance. Rebuild after refreshing the catalog.

To load rules from personal 5etools files, use **Import rules** on a reference card or in **Print preview**, or open **Sources → Choose files**. Select related JSON files together so the importer can resolve references and spell lists. **Sources → Choose data folder** can read the supported JSON files from a 5etools `data` folder in one step. Matching records gain the local rules in place, including cards already in the deck. The browser keeps imported rules in IndexedDB and includes them in exported PDFs.

## Printing

Add cards, adjust quantities in **Your deck**, then open **Preview & export PDF**. Select A4 or US Letter. Each sheet holds up to nine cards. Longer rules can continue on additional numbered cards. Print at **100% / Actual size** and cut along the guides.

## Banner image

`public/workshop.webp` was generated with the built-in ImageGen tool and encoded as WebP. The prompt is recorded below.

> Create a very wide, cinematic premium tabletop fantasy workspace banner, no text, for a modern D&D 5e print-card catalog site. Photoreal editorial macro mise-en-scene. On the RIGHT half only: a large engraved cast dark bronze 20-sided die balanced on one edge at a dramatic angle, natural engraved cream numerals small but legible, warm gold edge-light and ember specks, in a pool of purple light on a dark violet gridded game mat with a thin circular arcane geometric ink diagram. Low dark stacks of blank-edged parchment cards as a secondary object behind the die. Strong center-right focal point, complete die in frame with breathing room, moderately close up. On the LEFT half: smooth, deep near-black aubergine shadow with absolutely no objects; negative space for interface text overlaid separately. Horizontal panoramic ~3:1 composition, refined, photographic texture, smoothly fading from black on the left into midnight violet and antique brass. No people, no lettering or logos, no illustration border, no UI. Avoid overwhelming brightness or red-orange.
