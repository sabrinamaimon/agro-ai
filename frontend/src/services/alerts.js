// Disease alerts: the field's risk from the weather forecast, and phone notifications for it.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://agro-ai-backend-5uto.onrender.com';

async function call(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json()).detail || ''; } catch { /* not JSON */ }
    const err = new Error(detail || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export function fetchFieldAlerts(lat, lon, language = 'bn') {
  return call(`/api/alerts?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&language=${language}`);
}

export const fieldCoords = (loc) =>
  loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon) ? { lat: loc.lat, lon: loc.lon } : null;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isInstalled = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

/** 'unsupported' | 'ios-install' (iPhone: add to home screen first) | 'denied' | 'off' | 'on' */
export async function pushState() {
  if (isIos() && !isInstalled()) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? 'on' : 'off';
}

function keyBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function swRegistration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return navigator.serviceWorker.ready;
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

function saveSubscription(sub, loc, language) {
  const json = sub.toJSON();
  return call('/api/alerts/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      subscription: { endpoint: json.endpoint, keys: json.keys },
      lat: loc.lat,
      lon: loc.lon,
      area: language === 'bn' ? loc.areaName : (loc.areaNameEn || loc.areaName),
      language,
    }),
  });
}

/** Ask for permission, subscribe this phone and tell the server where the field is. */
export async function enablePush(loc, language = 'bn') {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const { publicKey } = await call('/api/alerts/push-key');
  const reg = await swRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await saveSubscription(sub, loc, language);
  return 'on';
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await call('/api/alerts/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  }
  return 'off';
}

/** Send this phone its current alert now, marked as a test (for showing how it works). */
export async function sendTestAlert() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) throw new Error('not subscribed');
  return call('/api/alerts/test', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) });
}

/** On every app open: send the subscription and field again, so the server still has it after
    a restart and knows if the farmer moved the field. Quiet if alerts are off. */
export async function refreshPushSubscription(loc, language = 'bn') {
  try {
    if (!fieldCoords(loc) || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if (Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) await saveSubscription(sub, loc, language);
  } catch (e) {
    console.warn('Alert subscription not refreshed:', e);
  }
}
