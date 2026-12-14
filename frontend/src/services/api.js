import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://agro-ai-backend-5uto.onrender.com';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000, // 45s for deep multimodal AI reasoning
});

export const processVoiceIntake = async (transcript, language = 'bn', gpsLocation = null) => {
  const gps_location = (gpsLocation?.areaName && !gpsLocation.areaName.includes('°'))
    ? gpsLocation.areaName
    : (gpsLocation?.district ? `${gpsLocation.district} অঞ্চল` : (gpsLocation ? 'বাংলাদেশ' : null));
  const response = await api.post('/api/intake-voice', { 
    transcript, 
    language,
    gps_location 
  });
  return response.data;
};

export const transcribeVoiceAudio = async (audioBlob, language = 'bn', gpsLocation = null) => {
  const formData = new FormData();
  formData.append('audio_file', audioBlob, 'voice_query.webm');
  formData.append('language', language);
  const gps_location = (gpsLocation?.areaName && !gpsLocation.areaName.includes('°'))
    ? gpsLocation.areaName
    : (gpsLocation?.district ? `${gpsLocation.district} অঞ্চল` : (gpsLocation ? 'বাংলাদেশ' : 'বাংলাদেশ'));
  formData.append('gps_location', gps_location);
  const response = await api.post('/api/intake-voice', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data;
};

export const diagnoseCropImage = async (imageFile, sampleId = null, cropType = null, union = 'Rangpur Sadar', language = 'bn', plantPart = 'leaf') => {
  const formData = new FormData();
  if (imageFile) {
    formData.append('image', imageFile);
  }
  if (sampleId) {
    formData.append('sampleId', sampleId);
  }
  if (cropType) {
    formData.append('cropType', cropType);
  }
  if (union) {
    formData.append('union', union);
  }
  if (language) {
    formData.append('language', language);
  }
  if (plantPart) {
    formData.append('plantPart', plantPart);
  }
  
  const response = await api.post('/api/diagnose-vision', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 75000, // Allow enough time when free-tier backend wakes from sleep
  });
  return response.data;
};

// Warm up the backend quietly when the user opens the scanner so diagnosis starts fast
export const wakeBackend = () => api.get('/api/leaf-model', { timeout: 25000 }).catch(() => {});

// Real connectivity check (does not trust stale navigator.onLine on mobile PWAs)
export const checkConnectivity = async (timeoutMs = 4000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    return res.status > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

export const fetchWeatherAdvisory = async (unionName = 'Rangpur Sadar', language = 'bn', lat = null, lon = null) => {
  let url = `/api/weather-advisory?union=${encodeURIComponent(unionName || 'Rangpur Sadar')}&language=${encodeURIComponent(language)}`;
  if (lat !== null && lat !== undefined && lon !== null && lon !== undefined) {
    url += `&lat=${lat}&lon=${lon}`;
  }
  const response = await api.get(url);
  return response.data;
};

export const checkMarketAnomaly = async (crop, offeredPrice, language = 'bn') => {
  const response = await api.post('/api/price-anomaly', { 
    crop, 
    offeredPrice: Number(offeredPrice),
    language
  });
  return response.data;
};

export const fetchMarketBenchmarks = async (language = 'bn') => {
  const response = await api.get(`/api/market-benchmarks?language=${encodeURIComponent(language)}`);
  return response.data;
};

export const requestAudioTTS = async (text, language = 'bn') => {
  const response = await api.post('/api/tts', { text, language });
  return response.data;
};

export const sendAgroChatPrompt = async (prompt, language = 'bn', location = null, coords = null) => {
  // coords ({ lat, lon }) let the server add the field's real weather to the answer
  const response = await api.post('/api/agro-chat', { prompt, language, location, lat: coords?.lat ?? null, lon: coords?.lon ?? null });
  return response.data;
};

// Natural neural-voice MP3 of an answer (Bangla or English), as a Blob
export const requestSpeechAudio = async (text, language = 'bn') => {
  const response = await api.post('/api/speak', { text, language }, { responseType: 'blob', timeout: 60000 });
  return response.data;
};

// A farmer or dealer reports what a medicine actually costs (used when no shop lists the brand)
export const reportMedicinePrice = async ({ brand, pack = null, price, district = null, reporter = 'farmer' }) => {
  const response = await api.post('/api/medicine-prices/report', { brand, pack, price, district, reporter });
  return response.data;
};

// ONKUR's own leaf model: crops covered and held-out test accuracy (for the accuracy page)
export const fetchLeafModelInfo = async () => {
  const response = await api.get('/api/leaf-model');
  return response.data;
};

export const generateCropPassport = async (payload) => {
  const response = await api.post('/api/generate-passport', payload);
  return response.data;
};

export const generateCropPassport = async (payload) => {
  const response = await api.post('/api/generate-passport', payload);
  return response.data;
};
