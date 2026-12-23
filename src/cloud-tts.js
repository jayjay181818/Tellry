import { cloudLocale, splitVoice } from './google-catalog.js';
import { requireRemoteSpeech } from './on-device.js';

export const CLOUD_SPEECH_URL = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const missing = (message) => Object.assign(new Error(message), { code: 'missing-key' });

export async function cloudHeaders(key) {
  await requireRemoteSpeech();
  if (!key?.trim()) throw missing('Enter your Google Cloud Text-to-Speech API key in Settings.');
  return { 'X-Goog-Api-Key': key.trim() };
}

export async function cloudSpeech(s, input, options, request) {
  if (!s.model || splitVoice(s.voice)?.family.toLowerCase() !== s.model)
    throw new Error('Choose a voice for this language and model.');
  if (!input?.trim() || new TextEncoder().encode(input).length > 5000)
    throw new Error('Cloud TTS needs 1–5000 bytes of text.');
  const headers = await cloudHeaders(s.apiKey);
  return request(
    CLOUD_SPEECH_URL,
    {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        input: { text: input },
        voice: { languageCode: cloudLocale(s), name: s.voice },
        audioConfig: { audioEncoding: 'OGG_OPUS' },
      }),
    },
    'Google Cloud TTS',
    // Keep export clips single-attempt. During playback only retry a temporary, unbilled 429.
    { ...options, as: decodeCloudAudio, billedOnce: true },
  );
}

// Decode inside the attempt so a malformed success is recorded once by the
// usage ledger. Google may already have charged for the text.
async function decodeCloudAudio(blob) {
  try {
    const json = JSON.parse(await blob.text());
    if (typeof json?.audioContent !== 'string') throw new Error();
    const data = Uint8Array.from(atob(json.audioContent), (c) => c.charCodeAt(0));
    // The first Ogg packet starts after the page header and its segment table.
    const start = 27 + data[26];
    const tag = (at, value) => String.fromCharCode(...data.subarray(at, at + value.length)) === value;
    if (!tag(0, 'OggS') || data[4] !== 0 || !data[26] || data[27] < 19 ||
        data.length < start + 19 || !tag(start, 'OpusHead')) throw new Error();
    return new Blob([data], { type: 'audio/ogg; codecs=opus' });
  } catch {
    throw Object.assign(new Error('Google Cloud TTS returned no valid Ogg Opus audio.'), { code: 'bad-response', responseStarted: true });
  }
}
