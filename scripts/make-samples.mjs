// Makes the files the guide offers people to try (site/guide/samples): a PDF, a scan with no text in it,
// and a short book. The words are the project's own. The PDF starts with the lines the home page has
// recordings of, so the guide's practice windows (site/guide/try) can read them aloud.
//
//   CHROME_FOR_TESTING=/path/to/chrome node scripts/make-samples.mjs
//
// The MP3 and the audiobook beside them are what Tellry itself makes of the PDF and the book:
// after changing the words, run scripts/make-sample-audio.mjs to make them again.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { chromePath } from './smoke-kit.mjs';

const out = 'site/guide/samples';
mkdirSync(out, { recursive: true });
const font = (weight) => `@font-face { font-family: Hyper; font-weight: ${weight}; src: url(data:font/woff2;base64,${readFileSync(`site/fonts/atkinson-hyperlegible-latin-${weight}-normal.woff2`).toString('base64')}) }`;
const save = (name, bytes) => { writeFileSync(join(out, name), bytes); console.log(`${name}  ${Math.round(statSync(join(out, name)).size / 1024)} KB`); };

const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
async function draw(html, width, height, scale = 1) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: scale });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/* ---------- the PDF: two columns, with a header, a footer and a page number on each page ---------- */

const NEWS = [
  ['h1', 'Town clock found'],
  ['p', 'The clock that went missing in March has turned up behind the library. It is forty minutes slow.'],
  ['p', 'It was found by a dog called Keith. He had gone behind the library on business of his own. His owner, Maureen Platt, said he sat down beside the clock and would not move until somebody told him the time.'],
  ['p', 'The clock is two metres across. Nobody at the library had noticed it. “We thought it was a bicycle shelter,” said the librarian.'],
  ['h2', 'No clues'],
  ['p', 'The town hall is four streets away. The clock weighs as much as a horse, and there is not a scratch on the road. The council says it is keeping an open mind. Asked which way the clock had been facing, a spokesman said ten past four.'],
  ['p', 'Kettleby has managed without it. The baker has been opening when the bread is ready. The bus has been early twice, which had never happened before, and nobody was there to see it.'],
  ['h2', 'What happens next'],
  ['p', 'The clock goes back up on Saturday. It will stay forty minutes slow, after a vote at Thursday’s meeting. Eleven people were for it and nine were against. Another six arrived late, for reasons they felt were obvious.'],
  ['p', 'Keith has been given a biscuit and the freedom of the town. He has eaten one of them.'],
  ['h1', 'Duck wins raft race'],
  ['p', 'Saturday’s raft race was won by a duck, which had not entered.'],
  ['p', 'The duck joined at the bridge and overtook the fire brigade by the willows. It crossed the line four minutes ahead of the bank, whose raft was made of doors.'],
  ['p', '“We have looked at the rules,” said the organiser. “They say that the winner must float, and must not have an engine.”'],
  ['h2', 'The prize'],
  ['p', 'The duck was given the cup. It sat in it for a while and then went home. The bank has asked for a second race, and for its doors back.'],
];
// Small pages, so that there are three of them: Tellry leaves out a header it has seen on three pages.
const paper = await draw(`<!doctype html><html lang="en"><title>Town clock found</title><style>${font(400)}${font(700)}
  body { margin: 0; font: 12.5pt/1.5 Hyper; color: #1a1917; columns: 2; column-gap: 8mm }
  h1 { font: 700 25pt/1.2 Hyper; margin: 0 0 7mm; column-span: all } h2 { font: 700 16.5pt/1.25 Hyper; margin: 8mm 0 5mm; break-after: avoid } p { margin: 0 0 6mm; break-inside: avoid } h1:not(:first-of-type) { break-before: page }</style>
  ${NEWS.map(([tag, words]) => `<${tag}>${words}</${tag}>`).join('')}`, 800, 1100);
const band = (inside) => `<div style="width:100%;margin:0 15mm;font:8pt Verdana,sans-serif;color:#625f59;display:flex;justify-content:space-between">${inside}</div>`;
save('tellry-sample.pdf', await paper.pdf({
  width: '148mm', height: '190mm', margin: { top: '22mm', bottom: '20mm', left: '15mm', right: '15mm' }, displayHeaderFooter: true, tagged: true,
  headerTemplate: band('<span>Kettleby Courier</span><span>A sample to try in Tellry</span>'), footerTemplate: band('<span>Every Thursday, roughly</span><span>Page <span class="pageNumber"></span></span>'),
}));

/* ---------- the scan: a typed page as a picture, a little crooked, with no text behind it ---------- */

const MINUTES = `KETTLEBY CLOCK COMMITTEE

Minutes of the meeting on 3 October

Present: Mrs Platt, Mr Odum, Miss Fairley
and Keith.

1. The clock
The clock is back on the town hall. It is
still forty minutes slow. Mr Odum said he
had got used to it.

2. The hands
The big hand has been painted. The small
hand turned out to be a garden fork. It
works well and will be kept.

3. Thanks
The committee thanked Keith for finding the
clock. Keith was asleep.

4. Next meeting
Thursday at seven by the town clock, which
is twenty to eight by any other.`;
const W = 1240, H = 1754; // A4 at 150 dots an inch
const sheet = await draw(`<!doctype html><style>body { margin: 0; background: #fff } pre { margin: 0; position: absolute; left: 150px; top: 190px; font: 700 31px/1.62 "Courier New", Courier, monospace; color: #23211f; rotate: -0.7deg; transform-origin: 0 0 }</style><pre>${MINUTES}</pre>`, W, H);
const picture = await sheet.screenshot({ encoding: 'base64' });
const scan = Buffer.from(await sheet.evaluate(async (picture, W, H) => { // paper, a shadow down one side, and specks
  const image = new Image();
  image.src = `data:image/png;base64,${picture}`;
  await image.decode();
  const canvas = new OffscreenCanvas(W, H), pen = canvas.getContext('2d');
  pen.filter = 'blur(0.5px)';
  pen.drawImage(image, 0, 0);
  const all = pen.getImageData(0, 0, W, H), { data } = all;
  let seed = 7;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % W, shade = 238 - 26 * Math.exp(-x / 60) + (chance() - 0.5) * 9, ink = data[i] / 255;
    const speck = chance() < 0.00004 ? 0.4 : 1;
    data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, (40 + (shade - 40) * ink) * speck));
  }
  pen.filter = 'none';
  pen.putImageData(all, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.6 });
  return [...new Uint8Array(await blob.arrayBuffer())];
}, picture, W, H));
/** A PDF whose only page is one JPEG. */
function pictureOnly(jpeg, width, height, title) {
  const parts = [], starts = [];
  let length = 0;
  const add = (part) => { const bytes = Buffer.isBuffer(part) ? part : Buffer.from(part, 'latin1'); parts.push(bytes); length += bytes.length; };
  const object = (n, ...inside) => { starts[n] = length; add(`${n} 0 obj\n`); inside.forEach(add); add('\nendobj\n'); };
  const shown = `q 595 0 0 842 0 0 cm /Scan Do Q`;
  add('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Scan 5 0 R >> >> /Contents 4 0 R >>');
  object(4, `<< /Length ${shown.length} >>\nstream\n${shown}\nendstream`);
  object(5, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
  object(6, `<< /Title (${title}) >>`);
  const table = length;
  add(`xref\n0 7\n0000000000 65535 f \n${starts.slice(1).map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return Buffer.concat(parts);
}
save('tellry-sample-scan.pdf', pictureOnly(scan, W, H, 'Kettleby Clock Committee'));

/* ---------- the book ---------- */

const BOOK = {
  title: 'The Clock That Went for a Walk',
  author: 'The Kettleby Courier',
  chapters: [
    ['Ten past four', 'The town clock in Kettleby had looked at the same square for a hundred and six years. It knew all the pigeons by name.',
      'One night in March, at ten past four, it decided that it would like to see the river. It waited for the street lamps to go out. Then it climbed down, very quietly for something that ticks.'],
    ['The river', 'The river was wider than the clock had expected. It sat on the bank until morning and watched the water go by, and did not count any of it.',
      'A duck asked it the time. The clock thought about this. “Early,” it said. It was the first answer it had ever been proud of.'],
    ['Behind the library', 'On the way home it began to rain, so the clock stood behind the library to keep dry. It stayed for six months. It was good company there, with all those books and nobody in a hurry.',
      'Then one afternoon a dog called Keith came round the corner and sat down beside it. He did not ask the time. He just waited until the clock was ready to go.',
      'And that is why, to this day, it is forty minutes slow.'],
  ],
};
const cover = await draw(`<!doctype html><style>${font(700)} body { margin: 0; width: 600px; height: 900px; background: #4fb56e; color: #1a1917; font: 700 58px/1.12 Hyper; position: relative; overflow: hidden }
  h1 { font: inherit; margin: 0; padding: 56px 50px 0 } p { position: absolute; left: 50px; bottom: 44px; margin: 0; font: 700 25px Hyper } svg { position: absolute; left: 60px; top: 330px }</style>
  <h1>The Clock That Went for a Walk</h1>
  <svg width="480" height="480" viewBox="0 0 480 480" fill="none" stroke="#1a1917" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
    <path d="M40 445h400" stroke-width="6" opacity=".45"/><path d="M196 330l-34 58 -46 44M116 432h-34M288 328l54 44 6 62M348 434h36"/>
    <circle cx="242" cy="190" r="152" fill="#fff"/><path d="M242 62v14M242 304v14M114 190h14M356 190h14" stroke-width="10"/>
    <path d="M242 190l66 36M242 190l84 -46"/><circle cx="242" cy="190" r="9" fill="#1a1917" stroke="none"/></svg><p>${BOOK.author}</p>`, 600, 900, 1.5);
const jpeg = await cover.screenshot({ type: 'jpeg', quality: 80 });
writeFileSync('site/guide/try/cover.webp', await cover.screenshot({ type: 'webp', quality: 80, clip: { x: 0, y: 0, width: 600, height: 900, scale: 0.4 } })); // for the practice windows
const ITS = 'xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en"';
const doc = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html ${ITS}><head><title>${title}</title></head><body>${body}</body></html>\n`;
const files = [
  ['mimetype', 'application/epub+zip'],
  ['META-INF/container.xml', '<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n'],
  ['book/book.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:tellry:sample-book</dc:identifier><dc:title>${BOOK.title}</dc:title><dc:creator>${BOOK.author}</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">2026-12-30T00:00:00Z</meta></metadata>
  <manifest><item id="nav" href="contents.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="cover" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>${BOOK.chapters.map((_, i) => `<item id="c${i + 1}" href="chapter-${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest>
  <spine>${BOOK.chapters.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('')}</spine>
</package>
`],
  ['book/contents.xhtml', doc('Contents', `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><h1>Contents</h1><ol>${BOOK.chapters.map(([title], i) => `<li><a href="chapter-${i + 1}.xhtml">${title}</a></li>`).join('')}</ol></nav>`)],
  ...BOOK.chapters.map(([title, ...text], i) => [`book/chapter-${i + 1}.xhtml`, doc(title, `<h1>${title}</h1>${text.map((words) => `<p>${words}</p>`).join('')}`)]),
  ['book/cover.jpg', jpeg],
];
/** A ZIP with nothing squeezed, as an EPUB's first file has to be. */
function zip(entries) {
  const parts = [], index = [];
  let at = 0;
  for (const [name, inside] of entries) {
    const bytes = Buffer.from(inside), title = Buffer.from(name), head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); // needs version 2.0; no flags, stored, and the date 1 January 1980
    head.writeUInt16LE(33, 8);
    head.writeUInt32LE(crc32(bytes), 10);
    head.writeUInt32LE(bytes.length, 14);
    head.writeUInt32LE(bytes.length, 18);
    head.writeUInt16LE(title.length, 22);
    const place = Buffer.alloc(14), local = Buffer.concat([Buffer.from('PK\x03\x04'), head, title, bytes]);
    place.writeUInt32LE(at, 10);
    index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), head, place, title]));
    parts.push(local);
    at += local.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(18);
  end.writeUInt16LE(entries.length, 4);
  end.writeUInt16LE(entries.length, 6);
  end.writeUInt32LE(list.length, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, list, Buffer.from('PK\x05\x06'), end]);
}
save('tellry-sample-book.epub', zip(files));
await browser.close();
