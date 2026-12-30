// Practice for “Open a file or paste text” and “Read a scan or a picture”. The document is the sample PDF
// (scripts/make-samples.mjs), whose first lines have recordings.
import { bar, button, player, popup, read, reader, toolbar, walk } from './walk.js';

const files = `<div class="ui try-files"><h3>Choose a file</h3>
  <button type="button" class="try-file ring-on" data-go><b>tellry-sample.pdf</b><span class="sub">PDF, 3 pages</span></button>
  <span class="try-file">shopping-list.txt</span><span class="try-file">holiday-photos.zip</span></div>`;
const story = `<div class="try-page"><strong class="try-title" data-line="c3">Town clock found</strong>
  <span data-line="c4">The clock that went missing in March has turned up behind the library.</span> <span data-line="c5">It is forty minutes slow.</span>
  <span class="try-para"><span data-line="c6">It was found by a dog called Keith.</span> He had gone behind the library on business of his own.</span></div>`;

walk({
  after: 'open-a-file-or-paste-text',
  title: 'Practise opening a PDF',
  scenes: [
    { step: 1, say: 'Click Tellry’s icon, up in Chrome’s toolbar.', draw: toolbar },
    { step: 1, say: 'This is the popup. Choose <b>Open file or text…</b>', draw: () => popup('Open file or text…') },
    { step: 2, say: 'Choose <b>Choose a file…</b>', draw: () => reader(`<div class="try-open"><h3>Open a file or paste text</h3>
      <div class="try-drop">${button('Choose a file…', { go: true, kind: 'primary' })}<span>or drop one on this page</span></div>
      <b>Or paste text</b><span class="try-field tall">Paste an article, notes, or Markdown here…</span></div>`, { ready: false }) },
    { step: 2, say: 'Pick the PDF. It’s opened on your computer, not sent anywhere.', draw: () => files },
    { step: 3, say: 'Here’s the text, without the page headers. Press <b>Read aloud</b>.', draw: () => reader(story, { go: true }) },
    { step: 3, say: 'That’s it. To do it for real, download <a href="samples/tellry-sample.pdf" download>the sample PDF</a> and open it in Tellry.', draw: () => reader(story) + player(), act: read },
  ],
});

const typed = ['KETTLEBY CLOCK COMMITTEE', 'Minutes of the meeting on 3 October', '1. The clock', 'The clock is back on the town hall. It is still forty minutes slow. Mr Odum said he had got used to it.'];
const scan = `<div class="try-scan" role="img" aria-label="A photo of a typed page, slightly crooked"><div>${typed.map((line) => `<span>${line}</span>`).join('')}</div></div>`;
walk({
  after: 'read-a-scan-or-a-picture',
  title: 'Practise reading a scan',
  scenes: [
    { step: 1, say: 'A scanned PDF has been opened. To you it’s words, but to the computer it’s a photo.', draw: () => scan },
    { step: 2, say: 'Tellry says so too. Choose <b>Run offline OCR</b>.', draw: () => reader(`<div class="try-open"><span>This PDF has no extractable text layer. Tellry can recognise its text offline on this computer.</span>
      <span>${button('Run offline OCR', { go: true, kind: 'primary' })}</span></div>`, { ready: false }) },
    { step: 2, say: 'Tellry is working out the words, on your computer.', wait: 2400, draw: () => `<div class="try-scanning">${scan}</div>${bar('Recognising page 1 of 1…', 2400)}` },
    { step: 3, say: 'Now there are words to read. Press <b>Read aloud</b>.', draw: () => reader(`<div class="try-page"><strong class="try-title">${typed[0]}</strong>${typed.slice(1).map((line) => `<span class="try-para">${line}</span>`).join('')}</div>`, { go: true }) },
    { step: 3, say: 'Tellry would read it to you now. To hear it, download <a href="samples/tellry-sample-scan.pdf" download>the sample scan</a> and open it in Tellry.', draw: () => reader(`<div class="try-page"><strong class="try-title on">${typed[0]}</strong>${typed.slice(1).map((line) => `<span class="try-para">${line}</span>`).join('')}</div>`) },
  ],
});
