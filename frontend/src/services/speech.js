import { requestSpeechAudio } from './api';

/* "Listen" for any answer. The server reads it in a natural neural voice, so it
   sounds the same on every phone. The answer is spoken a few sentences at a time:
   the first part starts playing within a second or two while the next parts are
   still being made. The browser's own voice is used only if it has one for the
   language: many phones and computers have no Bangla voice, and then an English
   voice reads Bangla letters and punctuation aloud. */

// Longest part, in characters, by position. Making a part takes about as long as
// playing it, so parts stay short and are all asked for from the start (a few at a
// time): the first sentence stands alone so it starts at once.
const PART_LIMITS = [0, 90, 160];
const IN_FLIGHT = 3; // parts being made at the same time
const cache = new Map(); // `${language}|${part}` -> Promise of an object URL
let current = null; // { audio?, onEnd }
let request = 0; // bumped by every speak/stop, so a stopped request never plays on

export function stopSpeaking() {
  request += 1;
  if (current?.audio) current.audio.pause();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  const done = current?.onEnd;
  current = null;
  if (done) done();
}

// Lines, then sentences, joined into parts no longer than PART_LIMITS allows
export function speechParts(text) {
  const sentences = String(text || '')
    .split('\n')
    .flatMap((line) => line.split(/(?<=[।!?.])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);
  const parts = [];
  sentences.forEach((s, i) => {
    const last = parts[parts.length - 1];
    const limit = PART_LIMITS[Math.min(parts.length - 1, PART_LIMITS.length - 1)];
    if (i > 0 && last.length + s.length + 1 <= limit) parts[parts.length - 1] = `${last}\n${s}`;
    else parts.push(s);
  });
  return parts;
}

function partUrl(part, language) {
  const key = `${language}|${part}`;
  if (!cache.has(key)) {
    const p = requestSpeechAudio(part, language)
      .then((blob) => URL.createObjectURL(blob))
      .catch((err) => { cache.delete(key); throw err; });
    cache.set(key, p);
    if (cache.size > 80) {
      const [oldKey, oldUrl] = cache.entries().next().value;
      cache.delete(oldKey);
      oldUrl.then((u) => URL.revokeObjectURL(u)).catch(() => {});
    }
  }
  return cache.get(key);
}

// Starts one part; `started` settles when sound begins, `ended` when it finishes
function playUrl(url, entry) {
  const audio = new Audio(url);
  entry.audio = audio;
  const ended = new Promise((resolve, reject) => {
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error('audio failed'));
  });
  ended.catch(() => {});
  return { started: audio.play(), ended };
}

function browserVoice(language) {
  if (!('speechSynthesis' in window)) return null;
  const prefix = language === 'bn' ? 'bn' : 'en';
  return window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith(prefix)) || null;
}

// Resolves true once playback starts, or false if it was stopped while loading.
// onEnd runs when playback finishes or is stopped.
// Throws if neither the server voice nor a suitable browser voice is available.
export async function speak(text, language = 'bn', { onEnd } = {}) {
  stopSpeaking();
  const mine = request;
  const parts = speechParts(text);
  if (!parts.length) throw new Error('nothing to speak');
  const entry = { onEnd };
  const finish = () => { if (current === entry) { current = null; onEnd?.(); } };

  // Ask for every part from the start, IN_FLIGHT at a time, in order
  const urls = parts.map(() => null);
  let nextToAsk = 0;
  let inFlight = 0;
  const pump = () => {
    while (mine === request && inFlight < IN_FLIGHT && nextToAsk < parts.length) {
      const i = nextToAsk++;
      inFlight += 1;
      urls[i] = partUrl(parts[i], language);
      urls[i].catch(() => {}).finally(() => { inFlight -= 1; pump(); });
    }
  };
  pump();

  let firstUrl;
  try {
    firstUrl = await urls[0];
  } catch (err) {
    if (mine !== request) return false;
    console.warn('Server voice unavailable, trying the browser voice', err);
    return speakWithBrowser(text, language, entry, finish);
  }
  if (mine !== request) return false;

  current = entry;
  const first = playUrl(firstUrl, entry);
  try {
    await first.started;
  } catch (err) {
    finish();
    throw err; // the browser refused to play
  }

  // The rest plays on in the background; stop() bumps `request` to end it
  (async () => {
    try { await first.ended; } catch { /* go on to the next part */ }
    for (let i = 1; i < parts.length; i++) {
      if (mine !== request) return;
      if (!urls[i]) urls[i] = partUrl(parts[i], language); // not asked for yet
      let url;
      try { url = await urls[i]; } catch { continue; } // skip a part that could not be made
      if (mine !== request) return;
      const next = playUrl(url, entry);
      try { await next.started; await next.ended; } catch { /* skip */ }
    }
    if (mine === request) finish();
  })();
  return true;
}

function speakWithBrowser(text, language, entry, finish) {
  const voice = browserVoice(language);
  if (!voice) throw new Error('no voice available');
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  current = entry;
  utterance.onend = utterance.onerror = finish;
  window.speechSynthesis.speak(utterance);
  return true;
}
