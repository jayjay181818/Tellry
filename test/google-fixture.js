// Simulated provider response. Only the Ogg header and Opus identification
// packet are needed in unit tests. No user audio, API key or network is used.
export function opusResponse() {
  const page = Buffer.alloc(47);
  page.write('OggS');
  page[5] = 2;
  page[26] = 1;
  page[27] = 19;
  page.write('OpusHead', 28);
  page[36] = 1;
  page[37] = 1;
  return Response.json({ audioContent: page.toString('base64') });
}
