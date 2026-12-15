// Offline diagnosis: ONKUR's two models run in the phone's browser (onnxruntime-web, WebAssembly), and the
// result card comes from cards.json, which the server's own code pre-built for every class (same medicines,
// doses and care advice as an online scan). Used when there is no internet or the server cannot be reached.
// There is no vision double-check offline, so an answer below the server's own "ask vision" threshold is
// shown as unsure, with no medicine.

/* global __ONKUR_OFFLINE_FILES__ */
const FILES = typeof __ONKUR_OFFLINE_FILES__ !== 'undefined' ? __ONKUR_OFFLINE_FILES__ : {};
const fileUrl = (name) => `/offline/${name}${FILES[name] ? `?v=${FILES[name]}` : ''}`;

let metaPromise = null;
const sessions = {};
let ortPromise = null;

function loadMeta() {
  if (!metaPromise) {
    metaPromise = fetch(fileUrl('cards.json')).then((r) => {
      if (!r.ok) throw new Error(`cards.json ${r.status}`);
      return r.json();
    }).catch((e) => { metaPromise = null; throw e; });
  }
  return metaPromise;
}

async function loadOrt() {
  if (!ortPromise) {
    ortPromise = import('onnxruntime-web/wasm').then((ort) => {
      ort.env.wasm.wasmPaths = { wasm: fileUrl('ort-wasm-simd-threaded.wasm') };
      ort.env.wasm.numThreads = 1;      // threads need cross-origin isolation, which the site does not set
      return ort;
    }).catch((e) => { ortPromise = null; throw e; });
  }
  return ortPromise;
}

async function loadModel(which) {
  if (!sessions[which]) {
    sessions[which] = (async () => {
      const ort = await loadOrt();
      const [labels, buf] = await Promise.all([
        fetch(fileUrl(`${which}_labels.json`)).then((r) => r.json()),
        fetch(fileUrl(`${which}.onnx`)).then((r) => { if (!r.ok) throw new Error(`${which}.onnx ${r.status}`); return r.arrayBuffer(); }),
      ]);
      const session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
      return { ort, labels, session };
    })().catch((e) => { delete sessions[which]; throw e; });
  }
  return sessions[which];
}

// 'Rice (Paddy) (ধান)', 'ধান (Rice)', 'Green Chilli' -> model crop key (same rules as the server's crop_key)
export function cropKey(cropText, aliases) {
  if (!cropText) return null;
  const toCrop = {};
  for (const [crop, names] of Object.entries(aliases)) for (const n of names) toCrop[n] = crop;
  const parts = cropText.split(/[()/,|]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  for (const p of parts) if (toCrop[p]) return toCrop[p];
  const ascii = Object.keys(toCrop).filter((a) => [...a].every((ch) => ch.charCodeAt(0) < 128) && a.length > 3).sort((a, b) => b.length - a.length);
  for (const p of parts) {
    for (const a of ascii) {
      if (new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(p)) return toCrop[a];
    }
  }
  return null;
}

// Which models apply to this crop and plant part (as the server's run_leaf_model decides)
function plan(meta, crop, partKey) {
  const runs = [];
  const has = (which) => Object.values(meta.classes[which]).some((c) => c.crop === crop);
  if ((partKey === 'leaf' || partKey === 'auto') && has('leaf')) runs.push(['leaf', null]);
  const parts = meta.organ_parts[partKey];
  if (parts && has('organ')) runs.push(['organ', new Set(parts)]);
  return runs;
}

export async function offlineSupports(cropText, partKey) {
  try {
    const meta = await loadMeta();
    const crop = cropKey(cropText, meta.crop_aliases);
    return Boolean(crop) && plan(meta, crop, partKey).length > 0;
  } catch {
    return false;
  }
}

// Shorter side -> size, centre crop, as the server's _preprocess; returns [original, mirrored] as one batch
async function toTensor(ort, file, size, mean, std) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  if (Math.min(bmp.width, bmp.height) < 32) {
    bmp.close?.();
    throw new Error('image-too-small');
  }
  const side = Math.min(bmp.width, bmp.height);
  const sx = (bmp.width - side) / 2;
  const sy = (bmp.height - side) / 2;
  // halve in steps first so a big phone photo is averaged like OpenCV's INTER_AREA, not just sampled
  let src = bmp;
  let srcX = sx;
  let srcY = sy;
  let cur = side;
  while (cur / 2 >= size) {
    const half = Math.round(cur / 2);
    const c = new OffscreenCanvas(half, half);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, srcX, srcY, cur, cur, 0, 0, half, half);
    src = c; srcX = 0; srcY = 0; cur = half;
  }
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, srcX, srcY, cur, cur, 0, 0, size, size);
  bmp.close?.();
  const { data } = ctx.getImageData(0, 0, size, size);
  const plane = size * size;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += luma;
    sumSq += luma * luma;
  }
  const meanLuma = sum / plane;
  const variance = Math.max(0, sumSq / plane - meanLuma * meanLuma);
  if (Math.sqrt(variance) < 4.5) {
    const err = new Error('uniform-non-leaf');
    err.uniformImage = true;
    throw err;
  }
  const out = new Float32Array(2 * 3 * plane);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const o = y * size + x;
      const m = y * size + (size - 1 - x);          // mirrored position in the second image
      for (let ch = 0; ch < 3; ch++) {
        const v = (data[i + ch] / 255 - mean[ch]) / std[ch];
        out[ch * plane + o] = v;
        out[3 * plane + ch * plane + m] = v;
      }
    }
  }
  return new ort.Tensor('float32', out, [2, 3, size, size]);
}

async function runModel(which, file, crop, parts, meta) {
  const { ort, labels, session } = await loadModel(which);
  const info = meta.classes[which];
  const disabled = new Set(meta.disabled);
  const classes = labels.classes;
  const allowed = classes.map((c) => labels.crop_of[c] === crop && !disabled.has(c)
    && (!parts || parts.has(info[c]?.part)));
  if (!allowed.some(Boolean)) return null;
  const x = await toTensor(ort, file, labels.size, labels.mean, labels.std);
  const out = await session.run({ [session.inputNames[0]]: x });
  const logits = out[session.outputNames[0]].data;
  const n = classes.length;
  const avg = classes.map((_, k) => (logits[k] + logits[n + k]) / 2);
  const max = Math.max(...avg.filter((_, k) => allowed[k]));
  const exp = avg.map((v, k) => (allowed[k] ? Math.exp(v - max) : 0));
  const sum = exp.reduce((a, b) => a + b, 0);
  const top = exp.map((e, k) => ({ id: classes[k], confidence: e / sum }))
    .filter((_, k) => allowed[k]).sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  return { which, crop, top };
}

// The plant part as the server names it (vision_engine.resolve_plant_part_label)
const PART_LABEL = {
  leaf: ['পাতা (Leaf)', 'Leaf'], fruit: ['ফল (Fruit)', 'Fruit'], stem: ['কাণ্ড ও শরীর (Stem / Trunk)', 'Stem'],
  root: ['গোড়া ও মূল (Root / Collar)', 'Root'], auto: ['আক্রান্ত অংশ (Auto-Detect)', 'Auto'],
};
const partLabel = (key, bn) => {
  const [b, e] = PART_LABEL[key] || PART_LABEL.auto;
  return bn ? b : `${e} (${b})`;
};

function threshold(meta, pred) {
  if (pred.which === 'organ') return meta.thresholds.organ;
  return meta.thresholds.weak[pred.crop] ?? meta.thresholds.default;
}

/**
 * Diagnose a photo on the phone. Returns a result shaped like the server's /api/diagnose-vision answer
 * (plus offline: true), or null when no offline model covers this crop and part.
 */
export async function diagnoseOffline(file, cropText, partKey, language = 'bn') {
  const meta = await loadMeta();
  const crop = cropKey(cropText, meta.crop_aliases);
  if (!crop) return null;
  const runs = plan(meta, crop, partKey);
  if (!runs.length) return null;
  let preds;
  try {
    preds = (await Promise.all(runs.map(([which, parts]) => runModel(which, file, crop, parts, meta)))).filter(Boolean);
  } catch (err) {
    if (err?.uniformImage) {
      const bn = language === 'bn';
      return {
        id: 'offline-unsure',
        name: bn ? 'অস্পষ্ট বা একরঙা ছবি — যাচাইযোগ্য নয়' : 'Uniform / non-leaf image',
        cropType: cropText,
        plantPart: partLabel(partKey, bn),
        pathogen: '',
        severity: null,
        isHealthy: false,
        offlineUnsure: true,
        offline: true,
        inDatabase: true,
        damagePercentage: null,
        bounding_boxes: [],
        possibleDiseases: [],
        description: bn
          ? 'ছবিটি একরঙা বা পাতার স্পষ্ট বৈশিষ্ট্যহীন মনে হচ্ছে। অনুগ্রহ করে আক্রান্ত ফসলের স্পষ্ট কাছের ছবি তুলে আবার চেষ্টা করুন।'
          : 'The image appears blank, uniform, or lacks leaf detail. Please take a clear close-up crop photo.',
        organicRemedy: '',
        chemicalRemedy: bn ? 'স্পষ্ট ছবি ছাড়া কোনো রাসায়নিক স্প্রে করবেন না।' : 'Do not apply chemicals without a valid photo.',
        commercialMedicines: [],
        phiDays: 0,
        sprayAdvice: '',
      };
    }
    throw err;
  }
  if (!preds.length) return null;
  const pred = preds.reduce((a, b) => (b.top[0].confidence > a.top[0].confidence ? b : a));
  const best = pred.top[0];
  const bn = language === 'bn';
  const names = meta.classes[pred.which];
  const nameOf = (id) => (bn ? `${names[id]?.name_bn} (${names[id]?.name_en})` : `${names[id]?.name_en} (${names[id]?.name_bn})`);
  const possible = pred.top.map((t) => ({ id: t.id, name: nameOf(t.id), confidence: Math.round(t.confidence * 100) / 100, source: 'model' }));
  const common = {
    cropType: cropText,
    damagePercentage: null,
    bounding_boxes: [],
    root_cause: null,
    weather: null,
    market: null,
    possibleDiseases: possible,
    visibleSymptoms: '',
    diagnosedBy: 'onkur-leaf-model',
    modelKind: pred.which,
    modelClass: best.id,
    modelConfidence: Math.round(best.confidence * 1000) / 1000,
    offline: true,
  };

  if (best.confidence < threshold(meta, pred)) {
    const list = pred.top.slice(0, 2).map((t) => `${nameOf(t.id)} ${Math.round(t.confidence * 100)}%`).join(bn ? ', ' : ', ');
    return {
      ...common,
      id: 'offline-unsure',
      name: bn ? 'ইন্টারনেট ছাড়া নিশ্চিত হওয়া যায়নি' : 'Not sure without internet',
      plantPart: partLabel(partKey, bn),
      pathogen: '',
      severity: null,
      isHealthy: false,
      offlineUnsure: true,
      inDatabase: true,
      description: bn
        ? `ইন্টারনেট ছাড়া ফোনের মডেল এই ছবিতে নিশ্চিত হতে পারেনি। সবচেয়ে কাছাকাছি: ${list}। ইন্টারনেট পেলে আবার স্ক্যান করুন; তখন এআই ছবিটি আবার যাচাই করবে।`
        : `Without internet the phone's model is not sure about this photo. Closest: ${list}. Scan again when you have internet; the AI will then check the photo again.`,
      organicRemedy: '',
      chemicalRemedy: bn
        ? 'নিশ্চিত না হয়ে অনুমানে কোনো রাসায়নিক স্প্রে করবেন না।'
        : 'Do not spray any chemical on a guess.',
      commercialMedicines: [],
      phiDays: 0,
      sprayAdvice: '',
    };
  }

  const card = meta.cards[bn ? 'bn' : 'en'][pred.which][best.id];
  return {
    ...card,
    ...common,
    id: card.isHealthy ? 'healthy' : (card.id || best.id),
    severity: card.isHealthy ? 'Healthy' : null,
    possibleDiseases: card.isHealthy ? [] : possible,
  };
}

// Download the offline files in the background (the service worker keeps them), so the next scan works
// without internet. Deduplicates concurrent warmup/manual calls so caches never race.
let preparePromise = null;

export function prepareOffline({ force = false } = {}) {
  if (!Object.keys(FILES).length) return Promise.resolve(false);
  if (!force && (navigator.connection?.saveData || !navigator.serviceWorker?.controller)) {
    return Promise.resolve(false);
  }
  if (preparePromise) return preparePromise;

  preparePromise = (async () => {
    const swActive = Boolean(navigator.serviceWorker?.controller);
    const cache = !swActive && 'caches' in window ? await caches.open('onkur-offline') : null;
    await Promise.all(
      Object.keys(FILES).map(async (n) => {
        const url = fileUrl(n);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${n} ${res.status}`);
        if (cache) {
          try {
            await cache.put(new URL(url, location.origin).href, res.clone());
          } catch {
            /* ignore duplicate cache write races */
          }
        }
        await res.arrayBuffer();
      })
    );
    return true;
  })().finally(() => {
    preparePromise = null;
  });

  return preparePromise;
}

// True when every offline file is already saved on the phone
export async function offlineReady() {
  if (!('caches' in window) || !Object.keys(FILES).length) return false;
  const cache = await caches.open('onkur-offline');
  for (const n of Object.keys(FILES)) {
    if (!(await cache.match(new URL(fileUrl(n), location.origin).href))) return false;
  }
  return true;
}
