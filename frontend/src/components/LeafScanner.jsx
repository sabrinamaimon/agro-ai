import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Upload,
  Camera,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  Eye,
  Trash2,
  Search,
  Leaf,
  FlaskConical,
  CloudRain,
  FileText,
  ShieldAlert,
  Info,
  XCircle,
  WifiOff,
  Download,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import { diagnoseCropImage, wakeBackend, checkConnectivity } from '../services/api';
import CropCategoryDropdown from './CropCategoryDropdown';
import CropSearchDropdown from './CropSearchDropdown';
import PlantPartDropdown from './PlantPartDropdown';
import MedicinePriceReport from './MedicinePriceReport';
import { BANGLADESH_CROPS } from '../data/bangladeshCrops';

const POPULAR_CROP_IDS = ['rice', 'potato', 'tomato', 'brinjal', 'chilli', 'mango'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

const PLANT_PART_LABELS = {
  leaf: { bn: 'পাতা', en: 'Leaf / Foliage' },
  fruit: { bn: 'ফল ও কন্দ', en: 'Fruit / Tuber' },
  stem: { bn: 'কাণ্ড ও ডাল', en: 'Stem & Trunk' },
  root: { bn: 'গোড়া ও মূল', en: 'Root & Collar' },
  auto: { bn: 'স্বয়ংক্রিয় শনাক্তকরণ', en: 'Auto-Detect' }
};

function toBengaliDigits(value) {
  if (value === null || value === undefined) return '';
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (d) => digits[parseInt(d, 10)]);
}

function cleanDiseaseName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  let text = rawName.trim().replace(/\s+/g, ' ');
  // Collapse adjacent identical parenthetical tokens like "Late Blight (Late Blight)"
  text = text.replace(/\(([^()]+)\)\s*\(\1\)/gi, '($1)');
  // Flatten nested outer parentheses like "বাংলা নাম (English Name (Latin sp.))" -> "বাংলা নাম — English Name (Latin sp.)"
  const nestedMatch = text.match(/^(.+?)\s*\(([^()]*\([^()]+\)[^()]*)\)$/);
  if (nestedMatch) {
    text = `${nestedMatch[1].trim()} — ${nestedMatch[2].trim()}`;
  }
  // Collapse repeated outer-inner identical text inside a single parenthetical like "Rice Blast (Rice Blast)"
  const dupMatch = text.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (dupMatch && dupMatch[1].trim().toLowerCase() === dupMatch[2].trim().toLowerCase()) {
    text = dupMatch[1].trim();
  }
  return text;
}

function parseActionPoints(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  return rawText
    .split(/\r?\n+/)
    .map((line) => line.replace(/^[•\-*\u2022]+\s*/, '').trim())
    .filter(Boolean);
}

function matchBangladeshCrop(rawCropText) {
  if (!rawCropText || typeof rawCropText !== 'string') return null;
  const lower = rawCropText.toLowerCase().trim();
  return BANGLADESH_CROPS.find((c) =>
    c.id === lower ||
    c.nameBn === rawCropText.trim() ||
    c.nameEn.toLowerCase() === lower ||
    lower.includes(c.id) ||
    rawCropText.includes(c.nameBn) ||
    lower.includes(c.nameEn.toLowerCase())
  ) || null;
}

function inferReportLanguage(dx) {
  if (!dx || typeof dx !== 'object') return null;
  if (dx.reportLanguage === 'bn' || dx.reportLanguage === 'en') {
    return dx.reportLanguage;
  }
  const sampleText = [dx.description, dx.sprayAdvice, dx.organicRemedy, dx.chemicalRemedy, dx.root_cause]
    .filter(Boolean)
    .join(' ');
  if (/[\u0980-\u09FF]/.test(sampleText)) return 'bn';
  if (sampleText.trim()) return 'en';
  return null;
}

const MIN_IMAGE_DIM = 64;

/**
 * Checks whether an uploaded image has sufficient resolution and visual texture
 * (rejects 1x1 placeholders and flat solid-color squares before server inference).
 */
async function inspectImageQuality(file) {
  if (typeof createImageBitmap !== 'function') return { ok: true };
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  try {
    if (bmp.width < MIN_IMAGE_DIM || bmp.height < MIN_IMAGE_DIM) {
      return { ok: false, reason: 'too_small', width: bmp.width, height: bmp.height };
    }
    const sampleSize = 32;
    const canvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(sampleSize, sampleSize)
      : Object.assign(document.createElement('canvas'), { width: sampleSize, height: sampleSize });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ok: true };
    ctx.drawImage(bmp, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
    let minV = 255;
    let maxV = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (lum < minV) minV = lum;
      if (lum > maxV) maxV = lum;
    }
    if (maxV - minV < 6) {
      return { ok: false, reason: 'uniform' };
    }
    return { ok: true };
  } finally {
    bmp.close?.();
  }
}

async function resolveUploadFile(fileObj, fallbackDataUrl) {
  if (fileObj) return fileObj;
  if (!fallbackDataUrl) return null;
  const resp = await fetch(fallbackDataUrl);
  const blob = await resp.blob();
  return new File([blob], 'specimen.jpg', { type: blob.type || 'image/jpeg' });
}

export default function LeafScanner({
  language = 'bn',
  intakeCrop,
  intakeUnion,
  initialDiagnosis = null,
  onDiagnosisComplete,
  setActiveTab
}) {
  const popularCrops = useMemo(
    () => POPULAR_CROP_IDS.map((id) => BANGLADESH_CROPS.find((c) => c.id === id)).filter(Boolean),
    []
  );

  // Image upload state (with safe ObjectURL lifecycle)
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageFileName, setImageFileName] = useState('');
  const [imageFileSizeMb, setImageFileSizeMb] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const previewUrlRef = useRef(null);
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Single canonical crop & organ state
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedCropId, setSelectedCropId] = useState(null);
  const [selectedPart, setSelectedPart] = useState(null);
  const [syncedIntakeCrop, setSyncedIntakeCrop] = useState(null);

  // Diagnostics, loading & error state (restores session diagnosis if navigating back)
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [diagnosisResult, setDiagnosisResult] = useState(initialDiagnosis);
  const [reportLanguage, setReportLanguage] = useState(() => inferReportLanguage(initialDiagnosis));
  // Offline scanning & browser connectivity state
  const [offlineOk, setOfflineOk] = useState(false);
  const [downloadingOffline, setDownloadingOffline] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    let alive = true;
    const check = () =>
      import('../services/offlineScan')
        .then(({ offlineReady }) => offlineReady())
        .then((ok) => alive && setOfflineOk(ok))
        .catch(() => {});
    const syncConnectivity = () => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        setIsOnline(true);
        wakeBackend();
      } else {
        // Mobile PWAs often leave navigator.onLine=false after reconnecting; verify with /api/health
        checkConnectivity(4500).then((reachable) => {
          if (alive) setIsOnline(reachable);
          if (reachable) wakeBackend();
        });
      }
    };
    const goOnline = () => {
      setIsOnline(true);
      wakeBackend();
    };
    const goOffline = () => {
      setIsOnline(false);
    };
    const onResume = () => {
      if (document.visibilityState !== 'hidden') syncConnectivity();
    };
    check();
    syncConnectivity();
    window.addEventListener('onkur-offline-ready', check);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('focus', syncConnectivity);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      alive = false;
      window.removeEventListener('onkur-offline-ready', check);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('focus', syncConnectivity);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, []);

  const selectedCropObj = useMemo(
    () => BANGLADESH_CROPS.find((c) => c.id === selectedCropId) || null,
    [selectedCropId]
  );

  const selectedCropFormatted = useMemo(
    () => (selectedCropObj ? `${selectedCropObj.nameEn} (${selectedCropObj.nameBn})` : null),
    [selectedCropObj]
  );

  // Sync incoming crop hint from AI Chat / Voice Intake once without fighting user edits
  useEffect(() => {
    if (!intakeCrop || intakeCrop === syncedIntakeCrop || selectedCropId) return;
    const matched = matchBangladeshCrop(intakeCrop);
    if (matched) {
      const t = setTimeout(() => {
        setSelectedCategory(matched.category);
        setSelectedCropId(matched.id);
        setSyncedIntakeCrop(intakeCrop);
      }, 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [intakeCrop, syncedIntakeCrop, selectedCropId]);

  const revokeCurrentPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  // Revoke any leftover ObjectURL when unmounting
  useEffect(() => {
    return () => {
      revokeCurrentPreview();
    };
  }, [revokeCurrentPreview]);

  const formatNumber = useCallback(
    (val) => (language === 'bn' ? toBengaliDigits(val) : String(val ?? '')),
    [language]
  );

  const validateAndApplyFile = useCallback(async (file) => {
    if (!file) return;

    const hasValidMime = file.type && ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
    const hasValidExt = file.name && ALLOWED_EXTENSIONS.test(file.name);

    if (!hasValidMime && !hasValidExt) {
      setErrorState({
        type: 'invalid_file',
        titleBn: 'অসমর্থিত ফাইল ফরম্যাট',
        titleEn: 'Unsupported File Format',
        messageBn: 'শুধুমাত্র JPG, JPEG, PNG বা WEBP ছবি আপলোড করা যাবে। অনুগ্রহ করে ফসলের একটি স্পষ্ট ছবি নির্বাচন করুন।',
        messageEn: 'Only JPG, JPEG, PNG, or WEBP image files are accepted. Please select a valid plant photo.'
      });
      return;
    }

    if (file.size <= 0) {
      setErrorState({
        type: 'invalid_file',
        titleBn: 'খালি বা ত্রুটিপূর্ণ ছবি',
        titleEn: 'Empty or Corrupted Image',
        messageBn: 'নির্বাচিত ফাইলটি পড়া যাচ্ছে না। অনুগ্রহ করে অন্য একটি স্পষ্ট ছবি নির্বাচন করুন।',
        messageEn: 'The selected image file is empty. Please choose another clear photo.'
      });
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorState({
        type: 'invalid_file',
        titleBn: 'ছবির আকার ১০ মেগাবাইটের বেশি',
        titleEn: 'Image Exceeds 10 MB Limit',
        messageBn: 'দয়া করে ১০ মেগাবাইটের কম আকারের একটি ছবি আপলোড করুন।',
        messageEn: 'Please upload an image smaller than 10 MB.'
      });
      return;
    }

    const quality = await inspectImageQuality(file);
    if (!quality.ok) {
      if (quality.reason === 'too_small') {
        setErrorState({
          type: 'invalid_file',
          titleBn: 'ছবির রেজোলিউশন খুব ছোট',
          titleEn: 'Image Resolution Too Small',
          messageBn: `ছবিটি খুব ছোট (${quality.width}×${quality.height})। অনুগ্রহ করে অন্তত ${MIN_IMAGE_DIM}×${MIN_IMAGE_DIM} পিক্সেলের স্পষ্ট ফসলের ছবি আপলোড করুন।`,
          messageEn: `Image is too small (${quality.width}×${quality.height}). Please upload a clear crop photo at least ${MIN_IMAGE_DIM}×${MIN_IMAGE_DIM} pixels.`
        });
      } else if (quality.reason === 'uniform') {
        setErrorState({
          type: 'invalid_file',
          titleBn: 'পাতা বা ফসলের দৃশ্য পাওয়া যায়নি',
          titleEn: 'No Plant Specimen Detected',
          messageBn: 'ছবিটি একরঙা হওয়ায় ফসলের কোনো পাতা বা অংশ শনাক্ত করা যায়নি। অনুগ্রহ করে আক্রান্ত পাতা, ফল বা কাণ্ডের কাছ থেকে তোলা ছবি দিন।',
          messageEn: 'This appears to be a uniform solid-color image with no plant texture. Please upload a clear photo of a crop leaf, fruit, or stem.'
        });
      } else {
        setErrorState({
          type: 'invalid_file',
          titleBn: 'ছবিটি পড়া যাচ্ছে না',
          titleEn: 'Unreadable Image File',
          messageBn: 'নির্বাচিত ফাইলটি ডিকোড করা যায়নি। অনুগ্রহ করে অন্য একটি JPG বা PNG ছবি দিন।',
          messageEn: 'The selected image could not be decoded. Please choose another valid JPG or PNG photo.'
        });
      }
      return;
    }

    revokeCurrentPreview();
    const nextUrl = URL.createObjectURL(file);
    previewUrlRef.current = nextUrl;

    setErrorState(null);
    setDiagnosisResult(null);
    setSelectedImage(file);
    setPreviewUrl(nextUrl);
    setImageFileName(file.name || 'crop_specimen.jpg');
    setImageFileSizeMb((file.size / (1024 * 1024)).toFixed(2));
  }, [revokeCurrentPreview]);

  const handleFileInputChange = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) {
      validateAndApplyFile(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      validateAndApplyFile(file);
    }
  };

  const handleClearImage = () => {
    revokeCurrentPreview();
    setSelectedImage(null);
    setPreviewUrl(null);
    setImageFileName('');
    setImageFileSizeMb('');
    setDiagnosisResult(null);
    setReportLanguage(null);
    setErrorState(null);
  };

  const handleCategoryChange = (catId) => {
    setSelectedCategory(catId);
    if (selectedCropObj && catId && selectedCropObj.category !== catId) {
      setSelectedCropId(null);
    }
    if (!catId) {
      setSelectedCropId(null);
    }
    setDiagnosisResult(null);
  };

  const handleCropSelect = (_formatted, cropObj) => {
    if (!cropObj) {
      setSelectedCropId(null);
      setDiagnosisResult(null);
      return;
    }
    setSelectedCategory(cropObj.category);
    setSelectedCropId(cropObj.id);
    setDiagnosisResult(null);
  };

  const handleQuickCropSelect = (cropObj) => {
    if (selectedCropId === cropObj.id) {
      setSelectedCropId(null);
    } else {
      setSelectedCategory(cropObj.category);
      setSelectedCropId(cropObj.id);
    }
    setDiagnosisResult(null);
  };

  const isFormValid = Boolean(selectedImage && previewUrl);
  const canRegenerateReport = Boolean(selectedImage || diagnosisResult?.image);

  const handleRunSearch = async (overrideLanguage) => {
    const targetLang = typeof overrideLanguage === 'string' && (overrideLanguage === 'bn' || overrideLanguage === 'en')
      ? overrideLanguage
      : language;
    const uploadSource = selectedImage || diagnosisResult?.image;
    if (!uploadSource || loading) return;
    const matchedFromExisting = !selectedCropFormatted && diagnosisResult?.cropType
      ? matchBangladeshCrop(diagnosisResult.cropType)
      : null;
    const existingCropParam = matchedFromExisting
      ? `${matchedFromExisting.nameEn} (${matchedFromExisting.nameBn})`
      : (diagnosisResult?.cropType || null);

    setLoading(true);
    setErrorState(null);
    try {
      const fileToSend = await resolveUploadFile(selectedImage, diagnosisResult?.image);
      if (!fileToSend) return;

      const unionParam = intakeUnion || 'বাংলাদেশ';
      const effectiveCrop = selectedCropFormatted || existingCropParam || 'Auto-Detect';
      const effectivePart = selectedPart || 'auto';

      // Online: the server (our models + vision AI + weather). No internet, or the server cannot be
      // reached: our models run on the phone instead, for the crops and parts they cover.
      let result = null;
      const runOfflineFallback = async () => {
        const r = await import('../services/offlineScan')
          .then(({ diagnoseOffline }) => diagnoseOffline(fileToSend, effectiveCrop, effectivePart, targetLang))
          .catch((e) => {
          console.warn('Offline diagnosis failed:', e);
          return null;
        });
        if (!r) {
          const e = new Error('offline-unsupported');
          e.offlineUnsupported = true;
          throw e;
        }
        return r;
      };

      // Do not blindly trust stale navigator.onLine on mobile PWAs: if it says offline, probe /api/health first
      let canReachNetwork = typeof navigator === 'undefined' || navigator.onLine;
      if (!canReachNetwork) {
        canReachNetwork = await checkConnectivity(3500);
        if (canReachNetwork) setIsOnline(true);
      }

      if (!canReachNetwork) {
        result = await runOfflineFallback();
      } else {
        setIsOnline(true);
        try {
          result = await diagnoseCropImage(
            fileToSend,
            null,
            effectiveCrop,
            unionParam,
            targetLang,
            effectivePart
          );
        } catch (err) {
          if (err?.response && err.response.status < 500) throw err;
          // Server waking up, 5xx, or unreachable while online: use on-device model if ready & supported;
          // otherwise throw the original server/timeout error instead of falsely saying "No internet".
          const offlineBackup = effectiveCrop && effectiveCrop !== 'Auto-Detect'
            ? await import('../services/offlineScan')
                .then(({ diagnoseOffline }) => diagnoseOffline(fileToSend, effectiveCrop, effectivePart, targetLang))
                .catch(() => null)
            : null;
          if (!offlineBackup) throw err;
          result = offlineBackup;
        }
      }

      if (!result || typeof result !== 'object' || (!result.name && !result.id && !result.isHealthy)) {
        setErrorState({
          type: 'invalid_response',
          titleBn: 'বিশ্লেষণ ফলাফল অসম্পূর্ণ',
          titleEn: 'Incomplete Diagnostic Response',
          messageBn: 'সার্ভার থেকে সঠিক ফলাফল পাওয়া যায়নি। দয়া করে আবার চেষ্টা করুন।',
          messageEn: 'The server returned an unexpected response. Please try analyzing the photo again.'
        });
        return;
      }

      const enrichedResult = { ...result, reportLanguage: targetLang };
      setDiagnosisResult(enrichedResult);
      setReportLanguage(targetLang);
      if (onDiagnosisComplete) {
        onDiagnosisComplete(enrichedResult);
      }
    } catch (err) {
      console.error('Diagnosis failed:', err);
      const isTimeout = err?.code === 'ECONNABORTED' || String(err?.message || '').toLowerCase().includes('timeout');
      const isNetwork = err?.code === 'ERR_NETWORK' || !err?.response;

      if (err?.offlineUnsupported) {
        setErrorState({
          type: 'offline_unsupported',
          titleBn: 'ইন্টারনেট ছাড়া এই স্ক্যান করা সম্ভব হয়নি',
          titleEn: 'Offline Diagnosis Unavailable for This Selection',
          messageBn: !selectedCropFormatted && !existingCropParam
            ? 'ইন্টারনেট সংযোগ নেই। ২য় ধাপে অঙ্কুরের মডেলের ফসল বেছে নিয়ে (যেমন ধান, আলু, মরিচ, গম, আম) চেষ্টা করুন — এবং প্রথমবার ইন্টারনেট থাকা অবস্থায় অফলাইন মডেল ডাউনলোড করা থাকতে হবে।'
            : 'ইন্টারনেট সংযোগ নেই। ইন্টারনেট ছাড়া শুধু অঙ্কুরের মডেলের ফসলগুলোর রোগ নির্ণয় করা যায়, আর তার জন্য আগে একবার ইন্টারনেটসহ সাইটটি খুলে বা অফলাইন মডেল ডাউনলোড করে রাখতে হয়। ইন্টারনেট পেলে আবার চেষ্টা করুন।',
          messageEn: !selectedCropFormatted && !existingCropParam
            ? 'No internet connection. Select a supported crop in Step 2 for on-device offline detection (after downloading offline models once while online), or reconnect to the internet.'
            : 'No internet connection. Without internet only the crops in ONKUR\'s own models can be diagnosed, and offline files must be downloaded once while online. Please try again when you are online.'
        });
      } else if (isTimeout) {
        setErrorState({
          type: 'timeout',
          titleBn: 'সার্ভার সাড়া দিতে স্বাভাবিকের চেয়ে বেশি সময় নিচ্ছে',
          titleEn: 'Server Response Timed Out',
          messageBn: 'ফ্রি সার্ভারটি চালু হতে বা ছবি বিশ্লেষণে একটু বেশি সময় লাগছে (আপনার ইন্টারনেট সচল রয়েছে)। অনুগ্রহ করে "পুনরায় চেষ্টা করুন" চাপুন—দ্বিতীয়বার সাধারণত কয়েক সেকেন্ডেই ফলাফল চলে আসে।',
          messageEn: 'The server took longer than usual to wake up or analyze the image (your internet is online). Tap Retry—the second attempt usually finishes in a few seconds.'
        });
      } else if (isNetwork || err?.response?.status >= 500) {
        const needsCropSelection = !selectedCropFormatted && !existingCropParam && offlineOk;
        setErrorState({
          type: 'network',
          titleBn: 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি (সার্ভার চালু হচ্ছে)',
          titleEn: 'Diagnostic Server Temporarily Unavailable',
          messageBn: needsCropSelection
            ? 'এই মুহূর্তে সার্ভারটি চালু হচ্ছে। ২য় ধাপে আপনার ফসলটি (যেমন: ধান, আলু, মরিচ, আম) বেছে নিলে ইন্টারনেট ছাড়াই ফোনে সাথে সাথে পরীক্ষা করা যাবে, অথবা কয়েক সেকেন্ড পর "পুনরায় চেষ্টা করুন" চাপুন।'
            : 'আপনার ইন্টারনেট চালু থাকলেও এই মুহূর্তে সার্ভারটি স্লিপ থেকে জেগে উঠছে বা আপডেট হচ্ছে। অনুগ্রহ করে কয়েক সেকেন্ড পর "পুনরায় চেষ্টা করুন" চাপুন।',
          messageEn: needsCropSelection
            ? 'The diagnostic server is waking up. Select your specific crop in Step 2 to run instant on-device diagnosis right away, or wait a few seconds and tap Retry.'
            : 'Your internet connection is active, but the diagnostic server is waking up or updating. Please wait a few seconds and tap Retry.'
        });
      } else if (err?.response?.status === 400 && err?.response?.data?.detail) {
        setErrorState({
          type: 'invalid_file',
          titleBn: 'ছবিটি ফসলের নমুনা হিসেবে যাচাইযোগ্য নয়',
          titleEn: 'Image Could Not Be Validated',
          messageBn: String(err.response.data.detail),
          messageEn: String(err.response.data.detail)
        });
      } else {
        setErrorState({
          type: 'server',
          titleBn: 'রোগ বিশ্লেষণ সম্পন্ন করা যায়নি',
          titleEn: 'Diagnosis Failed',
          messageBn: 'ছবিটি বিশ্লেষণের সময় ত্রুটি ঘটেছে। দয়া করে স্পষ্ট একটি ছবি দিয়ে আবার চেষ্টা করুন।',
          messageEn: 'An error occurred while examining this photo. Please retry or try a clearer image.'
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const getSeverityBadge = (severity) => {
    const s = severity?.toLowerCase() || '';
    if (s.includes('healthy')) {
      return { className: 'severity-healthy', labelBn: 'সুস্থ', labelEn: 'Healthy' };
    }
    if (s.includes('mild')) {
      return { className: 'severity-mild', labelBn: 'হালকা মাত্রা', labelEn: 'Mild' };
    }
    if (s.includes('moderate')) {
      return { className: 'severity-moderate', labelBn: 'মাঝারি মাত্রা', labelEn: 'Moderate' };
    }
    if (s.includes('severe')) {
      return { className: 'severity-severe', labelBn: 'তীব্র মাত্রা', labelEn: 'Severe' };
    }
    if (s.includes('critical')) {
      return { className: 'severity-critical', labelBn: 'মারাত্মক ঝুঁকি', labelEn: 'Critical' };
    }
    return severity
      ? { className: 'severity-moderate', labelBn: severity, labelEn: severity }
      : null;
  };

  // Resolve model candidate similarity score ONLY if returned by backend
  const resolvedSimilarityScore = useMemo(() => {
    if (!diagnosisResult) return null;
    const topCandidate = Array.isArray(diagnosisResult.possibleDiseases)
      ? diagnosisResult.possibleDiseases[0]
      : null;
    if (topCandidate && typeof topCandidate.confidence === 'number') {
      const pct = topCandidate.confidence <= 1
        ? Math.round(topCandidate.confidence * 100)
        : Math.round(topCandidate.confidence);
      return { value: pct, source: topCandidate.source || 'model' };
    }
    if (typeof diagnosisResult.confidence === 'number') {
      const pct = diagnosisResult.confidence <= 1
        ? Math.round(diagnosisResult.confidence * 100)
        : Math.round(diagnosisResult.confidence);
      return { value: pct, source: 'model' };
    }
    return null;
  }, [diagnosisResult]);

  const activeReportLang = useMemo(
    () => reportLanguage || inferReportLanguage(diagnosisResult) || language,
    [reportLanguage, diagnosisResult, language]
  );

  const otherReportLang = activeReportLang === 'bn' ? 'en' : 'bn';
  const hasLanguageMismatch = Boolean(diagnosisResult && activeReportLang !== language);

  const isUncertainDiagnosis = Boolean(
    diagnosisResult &&
    (
      diagnosisResult.inDatabase === false ||
      !diagnosisResult.name ||
      (resolvedSimilarityScore && resolvedSimilarityScore.value < 35)
    )
  );

  const organicPoints = useMemo(
    () => parseActionPoints(diagnosisResult?.organicRemedy),
    [diagnosisResult]
  );

  const chemicalPoints = useMemo(
    () => parseActionPoints(diagnosisResult?.chemicalRemedy),
    [diagnosisResult]
  );

  const localizedCropDisplay = useMemo(() => {
    const raw = diagnosisResult?.cropType;
    const matched = raw ? matchBangladeshCrop(raw) : selectedCropObj;
    if (matched) {
      return language === 'bn'
        ? `${matched.nameBn} (${matched.nameEn})`
        : `${matched.nameEn} (${matched.nameBn})`;
    }
    if (raw) return raw;
    return language === 'bn' ? 'স্বয়ংক্রিয়ভাবে নির্ধারিত' : 'Auto-Detected';
  }, [diagnosisResult, selectedCropObj, language]);

  const localizedPartDisplay = useMemo(() => {
    const rawPart = diagnosisResult?.plantPart;
    if (rawPart) {
      const lower = String(rawPart).toLowerCase();
      if (lower.includes('leaf') || lower.includes('পাতা')) {
        return language === 'bn' ? PLANT_PART_LABELS.leaf.bn : PLANT_PART_LABELS.leaf.en;
      }
      if (lower.includes('fruit') || lower.includes('tuber') || lower.includes('ফল')) {
        return language === 'bn' ? PLANT_PART_LABELS.fruit.bn : PLANT_PART_LABELS.fruit.en;
      }
      if (lower.includes('stem') || lower.includes('কাণ্ড')) {
        return language === 'bn' ? PLANT_PART_LABELS.stem.bn : PLANT_PART_LABELS.stem.en;
      }
      if (lower.includes('root') || lower.includes('মূল') || lower.includes('গোড়া')) {
        return language === 'bn' ? PLANT_PART_LABELS.root.bn : PLANT_PART_LABELS.root.en;
      }
      return rawPart;
    }
    if (selectedPart && PLANT_PART_LABELS[selectedPart]) {
      return language === 'bn' ? PLANT_PART_LABELS[selectedPart].bn : PLANT_PART_LABELS[selectedPart].en;
    }
    return language === 'bn' ? 'স্বয়ংক্রিয়ভাবে নির্ধারিত' : 'Auto-Detected';
  }, [diagnosisResult, selectedPart, language]);

  return (
    <div className="card task-card scanner-premium-card">
      {/* Page Header */}
      <div className="card-header ws-scanner-header">
        <h2>{language === 'bn' ? 'ফসলের রোগ নির্ণয় ও পরামর্শ' : 'Crop Disease Diagnosis'}</h2>
        <p className="card-desc">
          {language === 'bn'
            ? 'আক্রান্ত পাতা, ফল, কাণ্ড বা গাছের স্পষ্ট ছবি আপলোড করে রোগ শনাক্তকরণ ও সঠিক কৃষি পরামর্শ পান।'
            : 'Upload a clear photo of the affected leaf, fruit, stem, or root to receive structured agricultural diagnosis and guidance.'}
        </p>
      </div>

      {/* Formal Advisory When Scanning Offline */}
      {!isOnline && (
        <div className="ws-alert ws-alert-warning" role="note" aria-live="polite" style={{ marginBottom: '1rem' }}>
          <WifiOff size={18} aria-hidden="true" />
          <div>
            <strong>
              {language === 'bn'
                ? 'অফলাইন মোড চালু রয়েছে — অনলাইনে রোগ নির্ণয়ের পরামর্শ'
                : 'Offline Mode Active — Online Verification Recommended'}
            </strong>
            <p style={{ margin: '4px 0 0', fontWeight: 400 }}>
              {language === 'bn'
                ? 'ভুল রোগ নির্ণয় এড়াতে এবং সর্বোচ্চ নির্ভুলতা নিশ্চিত করতে ইন্টারনেট সংযোগ থাকা অবস্থায় রোগ নির্ণয় করার জন্য বিশেষভাবে উৎসাহিত করা হচ্ছে। অফলাইন মোডে সার্ভার এআই যাচাই, ক্ষতের পরিমাপ ও আবহাওয়া-ভিত্তিক স্প্রে নির্দেশনা সীমিত থাকে; তাই বালাইনাশক প্রয়োগের আগে ইন্টারনেট পেলে পুনরায় পরীক্ষা করুন অথবা স্থানীয় উপসহকারী কৃষি কর্মকর্তা (SAAO)-এর পরামর্শ নিন।'
                : 'To avoid misdiagnosis and ensure maximum accuracy, running crop diagnosis with an active internet connection is strongly encouraged. Offline scans exclude server vision verification, lesion quantification, and weather-calibrated spray advice—please re-verify once online or consult your local Sub-Assistant Agriculture Officer (SAAO) before applying chemicals.'}
            </p>
          </div>
        </div>
      )}

      {/* Diagnostic Workflow Checklist Summary */}
      <div className="scanner-workflow-flow">
        {/* STEP 1: Required Photo Upload */}
        <section className="workflow-step-box" aria-labelledby="scanner-step-1-heading">
          <div className="step-header">
            <div className={`step-circle ${previewUrl ? 'completed' : 'active'}`} aria-hidden="true">
              {previewUrl ? <CheckCircle2 size={16} /> : formatNumber(1)}
            </div>
            <div className="step-title-group">
              <div className="step-title-row">
                <h3 id="scanner-step-1-heading" className="step-heading">
                  {language === 'bn' ? '১ম ধাপ: আক্রান্ত উদ্ভিদাংশের ছবি দিন' : 'Step 1: Upload Affected Plant Photo'}
                </h3>
                <span className="step-badge-required">
                  {language === 'bn' ? 'আবশ্যক' : 'Required'}
                </span>
              </div>
              <span className="step-subheading">
                {language === 'bn'
                  ? 'পাতার আক্রান্ত অংশটি পরিষ্কারভাবে দেখা যায় এমন ছবি তুলুন। পর্যাপ্ত আলোতে ছবি তুলুন এবং পুরো আক্রান্ত অংশটি ফ্রেমে রাখুন।'
                  : 'Capture a clear, well-lit photo showing the entire affected area within the frame.'}
              </span>
            </div>
          </div>

          <div className="step-content">
            {/* Hidden inputs for Gallery and Mobile Rear Camera */}
            <input
              ref={galleryInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              id="crop-photo-gallery"
              onChange={handleFileInputChange}
              className="sr-only-input"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              id="crop-photo-camera"
              onChange={handleFileInputChange}
              className="sr-only-input"
            />

            {!previewUrl ? (
              <div
                className={`dropzone-surface ${isDragging ? 'is-dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                <div className="dropzone-inner">
                  <div className="dropzone-icon-circle" aria-hidden="true">
                    <Camera size={26} />
                  </div>
                  <h4 className="dropzone-title">
                    {language === 'bn'
                      ? 'এখানে আক্রান্ত গাছ বা পাতার ছবি আপলোড করুন'
                      : 'Upload or capture a photo of the affected plant'}
                  </h4>
                  <p className="dropzone-hint">
                    {language === 'bn'
                      ? `সমর্থিত ফরম্যাট: JPG, PNG, WEBP (সর্বোচ্চ ${formatNumber(10)} মেগাবাইট)`
                      : 'Accepted formats: JPG, PNG, WEBP (Max 10 MB)'}
                  </p>

                  <div className="dropzone-action-buttons">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => galleryInputRef.current?.click()}
                    >
                      <Upload size={16} aria-hidden="true" />
                      <span>{language === 'bn' ? 'গ্যালারি থেকে ছবি বাছাই করুন' : 'Choose from Gallery'}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => cameraInputRef.current?.click()}
                    >
                      <Camera size={16} aria-hidden="true" />
                      <span>{language === 'bn' ? 'ক্যামেরায় ছবি তুলুন' : 'Take Photo'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="upload-preview-card">
                <div className="preview-img-container">
                  <img
                    src={previewUrl}
                    alt={language === 'bn' ? `আপলোড করা ফসলের নমুনা: ${imageFileName}` : `Uploaded plant specimen: ${imageFileName}`}
                    className="preview-img"
                  />
                </div>
                <div className="preview-meta">
                  <div className="meta-left">
                    <strong className="meta-filename" title={imageFileName}>{imageFileName || 'specimen.jpg'}</strong>
                    {imageFileSizeMb && (
                      <span className="meta-filesize">
                        {formatNumber(imageFileSizeMb)} {language === 'bn' ? 'মেগাবাইট' : 'MB'}
                      </span>
                    )}
                    <span className="meta-status-badge">
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>{language === 'bn' ? 'ছবি প্রস্তুত' : 'Photo Ready'}</span>
                    </span>
                  </div>
                  <div className="meta-actions">
                    <button
                      type="button"
                      className="btn-action-outline"
                      onClick={() => galleryInputRef.current?.click()}
                    >
                      <RefreshCw size={14} aria-hidden="true" />
                      <span>{language === 'bn' ? 'ছবি পরিবর্তন' : 'Replace'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-action-outline"
                      onClick={() => cameraInputRef.current?.click()}
                    >
                      <Camera size={14} aria-hidden="true" />
                      <span>{language === 'bn' ? 'নতুন ছবি তুলুন' : 'Retake'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-action-danger"
                      onClick={handleClearImage}
                      aria-label={language === 'bn' ? 'আপলোড করা ছবি মুছুন' : 'Remove uploaded image'}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>{language === 'bn' ? 'মুছুন' : 'Remove'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            {/* Photo guidance for single-leaf closeups used by ONKUR's vision models */}
            <ul className="photo-tips mt-2">
              {(language === 'bn'
                ? [
                    'একটা আক্রান্ত পাতা বা অংশ কাছ থেকে তুলুন, যেন ছবির বেশিরভাগ জুড়ে থাকে',
                    'দিনের আলোতে তুলুন, ছায়া বা ফ্ল্যাশ এড়িয়ে চলুন',
                    'দাগ বা ক্ষত যেন স্পষ্ট দেখা যায়, ছবি ঝাপসা না হয়'
                  ]
                : [
                    'Photograph one infected leaf or plant part up close so it fills most of the frame',
                    'Use natural daylight; avoid deep shade and camera flash',
                    'Keep spots or lesions in sharp focus'
                  ]
              ).map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* STEP 2: Optional Crop Identification (Synchronized Category + Search + Popular Shortcuts) */}
        <section className="workflow-step-box" aria-labelledby="scanner-step-2-heading">
          <div className="step-header">
            <div className={`step-circle ${selectedCropObj || selectedCategory ? 'completed' : 'pending'}`} aria-hidden="true">
              {selectedCropObj || selectedCategory ? <CheckCircle2 size={16} /> : formatNumber(2)}
            </div>
            <div className="step-title-group">
              <div className="step-title-row">
                <h3 id="scanner-step-2-heading" className="step-heading">
                  {language === 'bn' ? '২য় ধাপ: ফসলের ধরন ও নাম নির্বাচন করুন' : 'Step 2: Identify Crop Category & Name'}
                </h3>
                <span className="step-badge-optional">
                  {language === 'bn' ? 'ঐচ্ছিক' : 'Optional'}
                </span>
              </div>
              <span className="step-subheading">
                {language === 'bn'
                  ? 'জনপ্রিয় ফসল থেকে ১-ক্লিকে বেছে নিন অথবা ক্যাটাগরি ও তালিকা থেকে খুঁজে নিন'
                  : 'Pick a common crop in 1 click or search by category; leave blank for automatic detection'}
              </span>
            </div>
          </div>

          <div className="step-content">
            {/* Popular 1-Click Crop Shortcuts derived canonically from BANGLADESH_CROPS */}
            <div className="quick-crops-bar">
              <span className="quick-crops-label">
                {language === 'bn' ? 'জনপ্রিয় ফসল (১-ক্লিক নির্বাচন):' : 'Popular Crops (1-Click):'}
              </span>
              <div className="quick-crops-list" role="group" aria-label={language === 'bn' ? 'জনপ্রিয় ফসল' : 'Popular crops'}>
                {popularCrops.map((crop) => {
                  const isSelected = selectedCropId === crop.id;
                  return (
                    <button
                      key={crop.id}
                      type="button"
                      className={`quick-crop-chip ${isSelected ? 'active' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => handleQuickCropSelect(crop)}
                    >
                      <span aria-hidden="true">{crop.icon}</span>
                      <span>{language === 'bn' ? crop.nameBn : crop.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid-2 scanner-dropdown-grid">
              <div>
                <span className="input-label scanner-field-label">
                  {language === 'bn' ? 'ফসলের ধরন (ক্যাটাগরি)' : 'Crop Category'}
                </span>
                <CropCategoryDropdown
                  language={language}
                  selectedCategory={selectedCategory}
                  onSelectCategory={handleCategoryChange}
                />
              </div>

              <div>
                <span className="input-label scanner-field-label">
                  {language === 'bn' ? 'নির্দিষ্ট ফসলের নাম' : 'Specific Crop'}
                </span>
                <CropSearchDropdown
                  language={language}
                  selectedCategory={selectedCategory}
                  selectedCrop={selectedCropId}
                  onSelectCrop={handleCropSelect}
                />
              </div>
            </div>

            {selectedCropObj && (
              <div className="selected-crop-summary-strip" role="status">
                <span>
                  {selectedCropObj.icon}{' '}
                  {language === 'bn'
                    ? `নির্বাচিত ফসল: ${selectedCropObj.nameBn} (${selectedCropObj.nameEn})`
                    : `Selected crop: ${selectedCropObj.nameEn} (${selectedCropObj.nameBn})`}
                </span>
                <button
                  type="button"
                  className="summary-clear-link"
                  onClick={() => handleCropSelect(null, null)}
                >
                  {language === 'bn' ? 'পরিবর্তন / বাদ দিন' : 'Clear'}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* STEP 3: Optional Infected Plant Part */}
        <section className="workflow-step-box" aria-labelledby="scanner-step-3-heading">
          <div className="step-header">
            <div className={`step-circle ${selectedPart ? 'completed' : 'pending'}`} aria-hidden="true">
              {selectedPart ? <CheckCircle2 size={16} /> : formatNumber(3)}
            </div>
            <div className="step-title-group">
              <div className="step-title-row">
                <h3 id="scanner-step-3-heading" className="step-heading">
                  {language === 'bn' ? '৩য় ধাপ: আক্রান্ত উদ্ভিদাংশ নির্বাচন করুন' : 'Step 3: Select Affected Plant Part'}
                </h3>
                <span className="step-badge-optional">
                  {language === 'bn' ? 'ঐচ্ছিক' : 'Optional'}
                </span>
              </div>
              <span className="step-subheading">
                {language === 'bn'
                  ? 'ছবিটি পাতা, ফল, কাণ্ড নাকি গোড়ার অংশের তা জানালে বিশ্লেষণ আরও নিখুঁত হয় (না দিলে স্বয়ংক্রিয় ধরা হবে)'
                  : 'Specify leaf, fruit, stem, or root if known; defaults cleanly to Auto-Detect if skipped'}
              </span>
            </div>
          </div>

          <div className="step-content compact">
            <PlantPartDropdown
              language={language}
              selectedPart={selectedPart}
              onSelectPart={(partId) => {
                setSelectedPart(partId);
                setDiagnosisResult(null);
              }}
            />
          </div>
        </section>

        {/* Submission Action Bar */}
        <div className="workflow-action-box">
          <button
            type="button"
            className={`btn-diagnose-action ${isFormValid && !loading ? 'active' : 'disabled'}`}
            disabled={!isFormValid || loading}
            onClick={handleRunSearch}
          >
            {loading ? (
              <>
                <RefreshCw size={20} className="spin" aria-hidden="true" />
                <span>{language === 'bn' ? 'আপনার ফসলের ছবি বিশ্লেষণ করা হচ্ছে...' : 'Analyzing your crop image...'}</span>
              </>
            ) : (
              <>
                <Search size={20} aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? 'রোগ অনুসন্ধান ও বিশ্লেষণ করুন'
                    : 'Diagnose Plant Pathology'}
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </>
            )}
          </button>

          {offlineOk ? (
            <div className="offline-ready-pill mt-2">
              <WifiOff size={14} aria-hidden="true" />
              <span>
                {language === 'bn'
                  ? 'ইন্টারনেট ছাড়াও কাজ করবে: ২য় ধাপে ফসল বেছে নিলে অঙ্কুরের মডেলের ফসলগুলোর রোগ ফোনেই নির্ণয় হবে'
                  : 'Works offline too: select a crop in Step 2 for on-device detection without internet'}
              </span>
            </div>
          ) : (
            <button
              type="button"
              className="offline-ready-pill offline-download-pill mt-2"
              disabled={downloadingOffline}
              onClick={async () => {
                setDownloadingOffline(true);
                setErrorState(null);
                try {
                  const { prepareOffline } = await import('../services/offlineScan');
                  const ok = await prepareOffline({ force: true });
                  if (ok) {
                    setOfflineOk(true);
                    window.dispatchEvent(new Event('onkur-offline-ready'));
                  } else {
                    setErrorState({
                      type: 'offline_download',
                      titleBn: 'অফলাইন মডেল ডাউনলোড সম্পন্ন হয়নি',
                      titleEn: 'Offline Download Incomplete',
                      messageBn: 'অফলাইন মডেল ডাউনলোড ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
                      messageEn: 'Offline model download failed. Please check your internet connection and retry.'
                    });
                  }
                } catch {
                  setErrorState({
                    type: 'offline_download',
                    titleBn: 'অফলাইন মডেল ডাউনলোড ব্যর্থ হয়েছে',
                    titleEn: 'Offline Download Failed',
                    messageBn: 'অফলাইন মডেল ডাউনলোড ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।',
                    messageEn: 'Offline download failed. Please check your internet connection.'
                  });
                } finally {
                  setDownloadingOffline(false);
                }
              }}
            >
              {downloadingOffline ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
              <span>
                {downloadingOffline
                  ? (language === 'bn' ? 'অফলাইন মডেল ডাউনলোড হচ্ছে...' : 'Downloading offline models...')
                  : (language === 'bn'
                    ? 'ইন্টারনেট ছাড়া পরবর্তীতে রোগ নির্ণয় করতে চাইলে ডাউনলোড করুন'
                    : 'Download for offline crop diagnosis later without internet')}
              </span>
            </button>
          )}

          {!isFormValid && !loading && (
            <div className="action-guidance-pill">
              <Info size={15} aria-hidden="true" />
              <span>
                {language === 'bn'
                  ? 'রোগ নির্ণয় শুরু করতে অনুগ্রহ করে ১ম ধাপে আক্রান্ত ফসলের একটি ছবি যুক্ত করুন'
                  : 'Upload a plant photo in Step 1 to enable diagnosis'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Honest Processing Panel */}
      {loading && (
        <div className="diagnostic-processing-box animate-fade-in" role="status" aria-live="polite">
          <div className="processing-header">
            <RefreshCw size={22} className="spin text-emerald" aria-hidden="true" />
            <div>
              <h4>{language === 'bn' ? 'আপনার ফসলের ছবি বিশ্লেষণ করা হচ্ছে...' : 'Analyzing your crop image...'}</h4>
              <p>
                {language === 'bn'
                  ? 'জমা দেওয়া ছবিটি রোগ নির্ণয় সেবার মাধ্যমে পরীক্ষা করা হচ্ছে। ফলাফল আসতে কয়েক সেকেন্ড সময় লাগতে পারে।'
                  : 'Your uploaded specimen image is being examined by the diagnostic service. This may take a few seconds.'}
              </p>
            </div>
          </div>
          <div className="processing-bar-track" aria-hidden="true">
            <div className="processing-bar-indeterminate" />
          </div>
        </div>
      )}

      {/* Error / Recovery Panel */}
      {errorState && !loading && (
        <div className="scanner-error-panel animate-fade-in" role="alert">
          <div className="scanner-error-body">
            <XCircle size={20} className="text-danger flex-shrink-0" aria-hidden="true" />
            <div>
              <strong>{language === 'bn' ? errorState.titleBn : errorState.titleEn}</strong>
              <p>{language === 'bn' ? errorState.messageBn : errorState.messageEn}</p>
            </div>
          </div>
          {(isFormValid || (canRegenerateReport && errorState.type !== 'invalid_file')) && errorState.type !== 'invalid_file' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleRunSearch()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{language === 'bn' ? 'পুনরায় চেষ্টা করুন' : 'Retry'}</span>
            </button>
          )}
        </div>
      )}

      {/* Structured Agricultural Diagnostic Report */}
      {diagnosisResult && !loading && (
        <article className="result-box premium-result-card animate-fade-in" aria-labelledby="diag-report-heading">

          {/* A. Diagnosis Overview */}
          <header className="report-section report-overview">
            <div className="result-top-bar">
              <div className="result-top-left">
                <span className="result-badge-pill">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>
                    {diagnosisResult.isHealthy
                      ? (language === 'bn' ? 'ফসল পরীক্ষা প্রতিবেদন' : 'Crop Health Report')
                      : (language === 'bn' ? 'এআই রোগ নির্ণয় প্রতিবেদন' : 'Agricultural Diagnostic Report')}
                  </span>
                </span>
                <h3 id="diag-report-heading" className="result-title">
                  {cleanDiseaseName(diagnosisResult.name) || (language === 'bn' ? 'অনিশ্চিত বা অশনাক্তকৃত সমস্যা' : 'Inconclusive Condition')}
                </h3>
                {diagnosisResult.pathogen && (
                  <span className="result-scientific-name">{diagnosisResult.pathogen}</span>
                )}
              </div>

              <div className="result-top-right">
                {(() => {
                  const sev = getSeverityBadge(diagnosisResult.severity);
                  if (!sev) return null;
                  return (
                    <span className={`badge-severity-pill ${sev.className}`}>
                      {language === 'bn' ? sev.labelBn : sev.labelEn}
                    </span>
                  );
                })()}
              </div>
            </div>

            {/* Report Language Attribution & Explicit Regeneration Controls */}
            <div className="report-language-bar">
              <div className="report-language-meta">
                <span className="report-lang-badge">
                  {language === 'bn'
                    ? `প্রতিবেদনের ভাষা: ${activeReportLang === 'bn' ? 'বাংলা' : 'ইংরেজি (English)'}`
                    : `Report Language: ${activeReportLang === 'bn' ? 'Bengali (বাংলা)' : 'English'}`}
                </span>
                {diagnosisResult.pathogen && (
                  <span className="report-lang-sci-note">
                    {language === 'bn'
                      ? 'বৈজ্ঞানিক নাম অপরিবর্তিত রাখা হয়েছে'
                      : 'Scientific name preserved'}
                  </span>
                )}
              </div>
              {canRegenerateReport && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm report-regen-btn"
                  onClick={() => handleRunSearch(hasLanguageMismatch ? language : otherReportLang)}
                  disabled={loading}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>
                    {hasLanguageMismatch
                      ? (language === 'bn'
                        ? 'বাংলায় প্রতিবেদন পুনরায় তৈরি করুন'
                        : 'Regenerate Report in English')
                      : (language === 'bn'
                        ? 'ইংরেজিতে প্রতিবেদন তৈরি করুন'
                        : 'Regenerate Report in Bengali')}
                  </span>
                </button>
              )}
            </div>

            {hasLanguageMismatch && (
              <div className="report-lang-mismatch-banner" role="note">
                <Info size={17} className="flex-shrink-0" aria-hidden="true" />
                <div>
                  <strong>
                    {language === 'bn'
                      ? `মূল প্রতিবেদনটি ${activeReportLang === 'en' ? 'ইংরেজি' : 'বাংলা'} ভাষায় তৈরি হয়েছিল`
                      : `This report was generated in ${activeReportLang === 'bn' ? 'Bengali' : 'English'}`}
                  </strong>
                  <p>
                    {language === 'bn'
                      ? 'ওষুধের নাম, মাত্রা ও কৃষি পরামর্শের অর্থ বিকৃত হওয়ার ঝুঁকি এড়াতে স্বয়ংক্রিয় অনুবাদ করা হয়নি। বাংলায় মূল ফলাফল পেতে ওপরের বোতামে ক্লিক করে প্রতিবেদনটি পুনরায় তৈরি করুন।'
                      : 'Treatment dosages and agricultural advice are not auto-translated so critical field instructions remain accurate. Use the button above to regenerate this report directly in English.'}
                  </p>
                </div>
              </div>
            )}

            {diagnosisResult.diagnosedBy && diagnosisResult.diagnosedBy.startsWith('onkur-leaf-model') && (
              <div className="model-badge mt-3">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? `অঙ্কুরের নিজস্ব মডেলে শনাক্ত (বাংলাদেশের মাঠের ছবিতে প্রশিক্ষিত)${diagnosisResult.modelConfidence != null ? ` · মডেলের মিলের স্কোর ${toBengaliDigits(Math.round(diagnosisResult.modelConfidence * 100))}%` : ''}`
                    : `Identified by ONKUR's own model (trained on Bangladeshi field photos)${diagnosisResult.modelConfidence != null ? ` · model score ${Math.round(diagnosisResult.modelConfidence * 100)}%` : ''}`}
                </span>
              </div>
            )}

            {diagnosisResult.offline && (
              <div className="offline-banner mt-3">
                <WifiOff size={18} aria-hidden="true" />
                <span>
                  {diagnosisResult.offlineUnsure
                    ? (language === 'bn'
                      ? 'ইন্টারনেট ছাড়া ফোনেই বিশ্লেষণ করা হয়েছে, কিন্তু মডেল নিশ্চিত নয়। ইন্টারনেট পেলে আবার স্ক্যান করুন।'
                      : 'Analysed on the phone without internet, but the model is not sure. Scan again when you are online.')
                    : (language === 'bn'
                      ? 'ইন্টারনেট ছাড়া ফোনেই বিশ্লেষণ করা হয়েছে (অঙ্কুরের নিজস্ব মডেল)। ক্ষতির পরিমাণ, আবহাওয়া আর এআই-এর দ্বিতীয় যাচাই ইন্টারনেট পেলে পাওয়া যাবে।'
                      : 'Analysed on the phone without internet (ONKUR\'s own model). Damage area, weather and the AI double-check need internet.')}
                </span>
              </div>
            )}

            {isUncertainDiagnosis && (
              <div className="unlisted-banner">
                <ShieldAlert size={18} className="flex-shrink-0" aria-hidden="true" />
                <div>
                  <strong>
                    {diagnosisResult.careOnly
                      ? (language === 'bn'
                        ? 'পরিচর্যা নির্দেশনা: এই সমস্যায় রাসায়নিক স্প্রে প্রয়োজন নেই'
                        : 'Care Guidance: Chemical Spray Not Needed')
                      : (language === 'bn'
                        ? 'সতর্কতা: রোগটি অনিশ্চিত বা যাচাইকৃত তালিকায় নেই'
                        : 'Uncertainty Notice: Unverified or Inconclusive Result')}
                  </strong>
                  <p>
                    {diagnosisResult.careOnly
                      ? (language === 'bn'
                        ? 'এই সমস্যায় রাসায়নিক স্প্রে কাজ করে না বা দরকার নেই। নিচের পরিচর্যাগুলো মেনে চলুন; সন্দেহ হলে উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                        : 'A chemical spray does not help with this problem. Follow the care steps below; if unsure, ask your local agriculture officer.')
                      : diagnosisResult.diagnosedBy && diagnosisResult.diagnosedBy.startsWith('onkur-leaf-model')
                        ? (language === 'bn'
                          ? 'এই রোগের জন্য যাচাইকৃত নির্দিষ্ট ওষুধ এখনো আমাদের তালিকায় যোগ হয়নি, তাই এই ধরনের রোগের সাধারণ পরামর্শ দেওয়া হলো। স্প্রে করার আগে উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                          : 'A verified disease-specific medicine for this disease is not in our list yet, so guidance for this type of problem is shown. Ask your local agriculture officer before spraying.')
                        : (language === 'bn'
                          ? 'এই সমস্যাটি আমাদের যাচাইকৃত রোগ-তালিকায় নিশ্চিতভাবে মেলেনি। অনুমানের ওপর ভিত্তি করে কীটনাশক স্প্রে করবেন না—প্রয়োজনে আক্রান্ত নমুনা নিয়ে স্থানীয় উপসহকারী কৃষি কর্মকর্তা (SAAO)-এর পরামর্শ নিন।'
                          : 'This condition could not be matched with certainty in our verified database. Avoid spraying chemicals on a guess and consult your local agriculture officer.')}
                  </p>
                </div>
              </div>
            )}

            <div className="overview-meta-grid">
              <div className="data-item">
                <span className="data-label">{language === 'bn' ? 'ফসলের নাম' : 'Crop Name'}</span>
                <span className="data-value font-bold">{localizedCropDisplay}</span>
              </div>

              <div className="data-item">
                <span className="data-label">{language === 'bn' ? 'আক্রান্ত উদ্ভিদাংশ' : 'Plant Part'}</span>
                <span className="data-value highlight font-bold">{localizedPartDisplay}</span>
              </div>

              <div className="data-item">
                <span className="data-label">{language === 'bn' ? 'সার্বিক অবস্থা' : 'Overall Status'}</span>
                <span className={`data-value font-bold ${diagnosisResult.isHealthy ? 'success' : ''}`}>
                  {diagnosisResult.isHealthy
                    ? (language === 'bn' ? 'কোনো রোগের লক্ষণ মেলেনি (সুস্থ)' : 'No disease symptoms found (Healthy)')
                    : diagnosisResult.inDatabase === false
                      ? (language === 'bn' ? 'সাধারণ ভিজ্যুয়াল শনাক্তকরণ (যাচাইকৃত নয়)' : 'Visual match outside verified dataset')
                      : (language === 'bn' ? 'রোগের লক্ষণ শনাক্ত হয়েছে' : 'Disease symptoms identified')}
                </span>
              </div>
            </div>
          </header>

          {/* B. Model Similarity & Assessed Damage (Unconfirmed Visual Match Transparency) */}
          {(resolvedSimilarityScore ||
            diagnosisResult.severity ||
            diagnosisResult.damagePercentage !== undefined ||
            (Array.isArray(diagnosisResult.bounding_boxes) && diagnosisResult.bounding_boxes.length > 0)) && (
            <section className="report-section" aria-labelledby="section-b-heading">
              <h4 id="section-b-heading" className="report-section-heading">
                {language === 'bn' ? 'খ. মডেলের মিল ও ক্ষতির পরিমাপ' : 'B. Model Similarity & Assessed Damage'}
              </h4>
              <div className="metrics-grid-3">
                {resolvedSimilarityScore && (
                  <div className="data-item">
                    <span className="data-label">
                      {language === 'bn' ? 'মডেলের মিলের স্কোর' : 'Model Similarity Score'}
                    </span>
                    <span className="data-value font-bold">
                      {formatNumber(resolvedSimilarityScore.value)}%
                    </span>
                  </div>
                )}

                {diagnosisResult.severity && (
                  <div className="data-item">
                    <span className="data-label">{language === 'bn' ? 'রোগের তীব্রতা' : 'Disease Severity'}</span>
                    <span className="data-value font-bold">
                      {(() => {
                        const s = getSeverityBadge(diagnosisResult.severity);
                        return s ? (language === 'bn' ? s.labelBn : s.labelEn) : diagnosisResult.severity;
                      })()}
                    </span>
                  </div>
                )}

                {diagnosisResult.damagePercentage !== undefined && diagnosisResult.damagePercentage !== null && (
                  <div className="data-item">
                    <span className="data-label">{language === 'bn' ? 'আক্রান্ত ক্ষেত্রফল' : 'Estimated Affected Area'}</span>
                    <span className={`data-value font-bold ${diagnosisResult.isHealthy ? 'success' : 'danger'}`}>
                      {formatNumber(diagnosisResult.damagePercentage)}%
                    </span>
                  </div>
                )}

                {Array.isArray(diagnosisResult.bounding_boxes) && diagnosisResult.bounding_boxes.length > 0 && (
                  <div className="data-item">
                    <span className="data-label">{language === 'bn' ? 'চিহ্নিত ক্ষত গুচ্ছ' : 'Detected Lesion Clusters'}</span>
                    <span className="data-value font-bold">
                      {language === 'bn'
                        ? `${formatNumber(diagnosisResult.bounding_boxes.length)} টি অংশ`
                        : `${diagnosisResult.bounding_boxes.length} Regions`}
                    </span>
                  </div>
                )}
              </div>

              <div className="score-disclaimer-note" role="note">
                <Info size={16} className="flex-shrink-0" aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? 'মডেলের মিলের স্কোর কেবল প্রদত্ত ছবির দৃশ্যমান লক্ষণের সাথে তথ্যভাণ্ডারের তুলনামূলক মিল নির্দেশ করে—এটি কোনো নিশ্চিত বা চূড়ান্ত রোগ নির্ণয় নয়। চূড়ান্ত নিশ্চিতকরণের জন্য মাঠ পর্যায়ের লক্ষণ ও কৃষি কর্মকর্তার যাচাই আবশ্যক।'
                    : 'This score reflects relative visual similarity between the uploaded photo and reference entries—it is not a confirmed diagnosis or calibrated probability. Field verification by an agriculture officer is recommended.'}
                </span>
              </div>

              {Array.isArray(diagnosisResult.possibleDiseases) && diagnosisResult.possibleDiseases.length > 1 && (
                <div className="differential-list-box">
                  <span className="differential-title">
                    {language === 'bn'
                      ? 'তালিকায় থাকা অন্যান্য সম্ভাব্য মিল (তুলনামূলক স্কোর):'
                      : 'Other Reference Candidates (Relative Similarity Score):'}
                  </span>
                  <div className="differential-pills">
                    {diagnosisResult.possibleDiseases.slice(1).map((cand, idx) => (
                      <span key={cand.id || idx} className="differential-pill">
                        {cleanDiseaseName(cand.name)}
                        {typeof cand.confidence === 'number'
                          ? ` (${formatNumber(cand.confidence <= 1 ? Math.round(cand.confidence * 100) : Math.round(cand.confidence))}%)`
                          : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* C. Visual Evidence (Original vs Annotated Comparison) */}
          {(() => {
            const originalEvidenceSrc = previewUrl || diagnosisResult.image || null;
            if (!originalEvidenceSrc && !diagnosisResult.annotated_image) return null;
            return (
              <section className="report-section" aria-labelledby="section-c-heading">
                <h4 id="section-c-heading" className="report-section-heading">
                  {language === 'bn' ? 'গ. ভিজ্যুয়াল প্রমাণ ও ক্ষত বিশ্লেষণ' : 'C. Visual Evidence Comparison'}
                </h4>
                <div className={`visual-evidence-grid ${originalEvidenceSrc && diagnosisResult.annotated_image ? 'two-up' : 'single-up'}`}>
                  {originalEvidenceSrc && (
                    <figure className="evidence-figure-card">
                      <div className="evidence-img-frame">
                        <img
                          src={originalEvidenceSrc}
                          alt={language === 'bn' ? 'কৃষকের আপলোড করা মূল ছবি' : 'Original uploaded crop image'}
                          className="evidence-img"
                        />
                      </div>
                      <figcaption className="evidence-caption">
                        <span>{language === 'bn' ? 'মূল আপলোড করা ছবি' : 'Original Uploaded Photo'}</span>
                      </figcaption>
                    </figure>
                  )}

                {diagnosisResult.annotated_image && (
                  <figure className="evidence-figure-card">
                    <div className="evidence-img-frame">
                      <img
                        src={diagnosisResult.annotated_image}
                        alt={language === 'bn' ? 'ক্ষত চিহ্নিত বিশ্লেষিত ছবি' : 'Annotated lesion detection overlay'}
                        className="evidence-img"
                      />
                    </div>
                    <figcaption className="evidence-caption highlighted">
                      <Eye size={14} aria-hidden="true" />
                      <span>
                        {language === 'bn'
                          ? 'ক্ষত চিহ্নিত বিশ্লেষণ (কম্পিউটার ভিশন)'
                          : 'Annotated Lesion Analysis'}
                      </span>
                    </figcaption>
                  </figure>
                )}
              </div>
            </section>
            );
          })()}

          {/* D. Symptoms and Explanation */}
          {(diagnosisResult.description || (!diagnosisResult.isHealthy && diagnosisResult.visibleSymptoms) || diagnosisResult.root_cause) && (
            <section className="report-section" aria-labelledby="section-d-heading">
              <h4 id="section-d-heading" className="report-section-heading">
                {language === 'bn' ? 'ঘ. রোগের ব্যাখ্যা ও দৃশ্যমান লক্ষণ' : 'D. Symptoms & Disease Explanation'}
              </h4>
              <div className="symptoms-stack">
                {diagnosisResult.description && (
                  <div className="data-item full-width">
                    <span className="data-label">
                      {diagnosisResult.isHealthy
                        ? (language === 'bn' ? 'পরীক্ষার সারসংক্ষেপ' : 'Inspection Summary')
                        : (language === 'bn' ? 'রোগটির পরিচিতি' : 'Disease Overview')}
                    </span>
                    <p className="ws-result-paragraph">{diagnosisResult.description}</p>
                  </div>
                )}

                {!diagnosisResult.isHealthy && diagnosisResult.visibleSymptoms && (
                  <div className="data-item full-width">
                    <span className="data-label">
                      {language === 'bn' ? 'দৃশ্যমান লক্ষণ' : 'Visible Symptoms'}
                    </span>
                    <p className="ws-result-paragraph">{diagnosisResult.visibleSymptoms}</p>
                  </div>
                )}

                {diagnosisResult.root_cause && (
                  <div className="data-item full-width">
                    <span className="data-label">
                      {diagnosisResult.isHealthy
                        ? (language === 'bn' ? 'আবহাওয়াজনিত ঝুঁকি মূল্যায়ন' : 'Weather Risk Assessment')
                        : (language === 'bn' ? 'সম্ভাব্য কারণ' : 'Probable Cause & Climate Trigger')}
                    </span>
                    <p className="ws-result-paragraph">{diagnosisResult.root_cause}</p>
                  </div>
                )}
                {diagnosisResult.gbifOccurrence && (
                  <div className="data-item full-width">
                    <span className="data-label">
                      {language === 'bn'
                        ? 'আন্তর্জাতিক জীববৈচিত্র্য ও প্যাথোজেন রেকর্ড (GBIF API)'
                        : 'Global Biodiversity & Pathogen Registry (GBIF API)'}
                    </span>
                    <p className="ws-result-paragraph" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.9rem' }}>
                      <span>
                        <em>{diagnosisResult.gbifOccurrence.scientificName}</em> —{' '}
                        {language === 'bn'
                          ? `বাংলাদেশে নথিভুক্ত: ${formatNumber(diagnosisResult.gbifOccurrence.bdRecords)}টি · বিশ্বব্যাপী নথিভুক্ত: ${formatNumber(diagnosisResult.gbifOccurrence.globalRecords)}টি`
                          : `Bangladesh records: ${diagnosisResult.gbifOccurrence.bdRecords} · Global records: ${diagnosisResult.gbifOccurrence.globalRecords}`}
                      </span>
                      {diagnosisResult.gbifOccurrence.gbifUrl && (
                        <a
                          href={diagnosisResult.gbifOccurrence.gbifUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--onkur-brand)', fontWeight: 600, textDecoration: 'underline', fontSize: '0.88rem' }}
                        >
                          {language === 'bn' ? 'GBIF-এ দেখুন ↗' : 'View on GBIF ↗'}
                        </a>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* E. Recommended Actions */}
          {(organicPoints.length > 0 || chemicalPoints.length > 0 || diagnosisResult.commercialMedicines?.length > 0 || diagnosisResult.sprayAdvice) && (
            <section className="report-section" aria-labelledby="section-e-heading">
              <h4 id="section-e-heading" className="report-section-heading">
                {language === 'bn' ? 'ঙ. করণীয় ও প্রতিকার ব্যবস্থা' : 'E. Recommended Actions & Precautions'}
              </h4>

              <div className="grid-2 remedy-grid">
                {organicPoints.length > 0 && (
                  <div className="remedy-card organic">
                    <div className="remedy-title remedy-title-between">
                      <div className="remedy-title-group">
                        <Leaf size={18} className="text-emerald" aria-hidden="true" />
                        <span>
                          {diagnosisResult.isHealthy
                            ? (language === 'bn' ? 'প্রতিরোধমূলক পরিচর্যা' : 'Preventive Field Care')
                            : (language === 'bn' ? 'জৈব ও প্রাকৃতিক পরিচর্যা' : 'Organic & Cultural Control')}
                        </span>
                      </div>
                      <span className="source-provenance-pill">
                        {diagnosisResult.inDatabase === false
                          ? (language === 'bn' ? 'এআই পরামর্শ (অযাচাইকৃত)' : 'AI Suggestion (Unverified)')
                          : (language === 'bn' ? 'তথ্যভাণ্ডার / সিস্টেম নির্দেশনা' : 'System Guidance')}
                      </span>
                    </div>
                    <ul className="remedy-bullet-list">
                      {organicPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {(diagnosisResult.commercialMedicines?.length > 0 || chemicalPoints.length > 0) && (
                  <div className="remedy-card chemical">
                    <div className="remedy-title remedy-title-between">
                      <div className="remedy-title-group">
                        <FlaskConical size={18} className="text-blue" aria-hidden="true" />
                        <span>
                          {diagnosisResult.inDatabase === false
                            ? (language === 'bn' ? 'সাধারণ রাসায়নিক নির্দেশিকা (অযাচাইকৃত)' : 'General Chemical Guidance (Unverified)')
                            : (language === 'bn' ? 'যাচাইকৃত রাসায়নিক তথ্য ও বালাইনাশক' : 'Verified Dataset Chemical Options')}
                        </span>
                      </div>
                      {Number(diagnosisResult.phiDays) > 0 ? (
                        <span className="phi-badge">
                          {language === 'bn'
                            ? `নিরাপদ বিরতি (PHI): ${formatNumber(diagnosisResult.phiDays)} দিন`
                            : `PHI: ${diagnosisResult.phiDays} Days`}
                        </span>
                      ) : (
                        <span className="phi-badge phi-unspecified">
                          {language === 'bn'
                            ? 'PHI উল্লেখ নেই — লেবেল দেখুন'
                            : 'PHI Not Provided — Check Label'}
                        </span>
                      )}
                    </div>

                    {diagnosisResult.inDatabase === false && (
                      <p className="unverified-remedy-warning">
                        {language === 'bn'
                          ? 'রোগটি যাচাইকৃত তালিকায় নিশ্চিত না হওয়ায় নিচে কেবল সাধারণ তথ্য দেখানো হয়েছে। কৃষি কর্মকর্তার যাচাই ছাড়া প্রয়োগ করবেন না।'
                          : 'This match is outside our verified pathology catalog. Treat chemical guidance below as tentative until confirmed locally.'}
                      </p>
                    )}

                    {diagnosisResult.commercialMedicines && diagnosisResult.commercialMedicines.length > 0 ? (
                      <div className="medicine-list">
                        {diagnosisResult.commercialMedicines.map((med, idx) => {
                          const rawDosage = activeReportLang === 'bn'
                            ? (med.dosage_bn || med.dosage_en)
                            : (med.dosage_en || med.dosage_bn);
                          const hasPrice = med.approx_price_bdt !== undefined && med.approx_price_bdt !== null && med.approx_price_bdt !== '';
                          return (
                            <div
                              key={idx}
                              className={`medicine-card ${med.is_recommended ? 'is-recommended' : 'is-alternative'}`}
                            >
                              <div className="medicine-card-header">
                                <div>
                                  <div className="medicine-brand-name">
                                    {med.brand_name}
                                    {med.company && <span className="medicine-company">({med.company})</span>}
                                  </div>
                                  {med.generic_name && (
                                    <div className="medicine-generic">
                                      <span className="medicine-generic-label">
                                        {language === 'bn' ? 'সক্রিয় উপাদান: ' : 'Active ingredient: '}
                                      </span>
                                      <span>{med.generic_name}</span>
                                    </div>
                                  )}
                                </div>
                                {(med.badge_bn || med.badge_en || typeof med.is_recommended === 'boolean') && (
                                  <span className={`medicine-badge ${med.is_recommended ? 'recommended' : 'alternative'}`}>
                                    {language === 'bn'
                                      ? (med.badge_bn || (med.is_recommended ? 'প্রস্তাবিত' : 'বিকল্প'))
                                      : (med.badge_en || (med.is_recommended ? 'Recommended' : 'Alternative'))}
                                  </span>
                                )}
                              </div>

                              <div className="medicine-card-footer">
                                <div className="medicine-dosage">
                                  <span className="medicine-dosage-label">
                                    {language === 'bn' ? 'প্রয়োগ মাত্রা (তথ্যভাণ্ডার অনুযায়ী): ' : 'Listed Dosage: '}
                                  </span>
                                  <span>
                                    {rawDosage || (language === 'bn' ? 'উল্লেখ নেই — প্যাকেটের লেবেল দেখুন' : 'Not listed — verify label')}
                                  </span>
                                </div>
                                {hasPrice && (
                                  <div className="medicine-price-pill">
                                    {language === 'bn'
                                      ? `আনুমানিক মূল্য: ৳${formatNumber(med.approx_price_bdt)}`
                                      : `Approx. Retail: ৳${med.approx_price_bdt}`}
                                    {med.pack_size ? ` (${med.pack_size})` : ''}
                                  </div>
                                )}
                              </div>
                              {diagnosisResult.inDatabase !== false && !diagnosisResult.offline && (
                                <MedicinePriceReport med={med} language={language} district={intakeUnion} />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <ul className="remedy-bullet-list">
                        {chemicalPoints.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    )}
                    {diagnosisResult.labelCheck && (
                      <div className="label-check-note">
                        <AlertTriangle size={15} aria-hidden="true" />
                        <span>
                          {diagnosisResult.labelNote || (language === 'bn'
                            ? 'ওষুধগুলো এই রোগে কার্যকর সক্রিয় উপাদান দেখে বাছাই করা। কেনার ও স্প্রে করার আগে প্যাকেটের গায়ে আপনার ফসলের নাম ও মাত্রা মিলিয়ে নিন, সন্দেহ হলে উপসহকারী কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।'
                            : 'These medicines were chosen by the active ingredient that works on this disease. Before buying and spraying, check that the pack label lists your crop and its dose; if unsure, ask your local agriculture officer.')}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {diagnosisResult.sprayAdvice && (
                <div className="spray-advice-strip">
                  <CloudRain size={18} className="spray-advice-icon" aria-hidden="true" />
                  <div className="spray-advice-body">
                    <strong>{language === 'bn' ? 'সিস্টেম প্রদত্ত স্প্রে ও আবহাওয়া নির্দেশনা: ' : 'Generated Spray Guidance: '}</strong>
                    <span>{diagnosisResult.sprayAdvice}</span>
                  </div>
                </div>
              )}

              {/* Explicitly Separated General Precautions Block (Distinct from Dataset/Backend Treatment) */}
              <div className="safety-precautions-card" role="note" aria-labelledby="general-safety-heading">
                <div className="safety-precautions-header">
                  <div className="safety-precautions-title">
                    <ShieldAlert size={17} aria-hidden="true" />
                    <h5 id="general-safety-heading">
                      {language === 'bn'
                        ? 'সাধারণ সুরক্ষা ও ব্যবহারবিধি'
                        : 'General Protective Precautions'}
                    </h5>
                  </div>
                  <span className="safety-kind-pill">
                    {language === 'bn' ? 'সার্বজনীন সুরক্ষা সতর্কতা' : 'Standard Safety Notice'}
                  </span>
                </div>
                <ul className="safety-precautions-list">
                  <li>
                    {language === 'bn'
                      ? 'ব্যক্তিগত সুরক্ষা: যেকোনো বালাইনাশক মেশানো ও স্প্রে করার সময় হাতমোজা, মাস্ক ও পূর্ণহাতা পোশাক পরুন এবং শিশু ও গবাদিপশুর নাগালের বাইরে রাখুন।'
                      : 'Personal protection: Wear gloves, mask, and protective sleeves when mixing or spraying, and keep products away from children and livestock.'}
                  </li>
                  <li>
                    {language === 'bn'
                      ? 'লেবেল ও PHI যাচাই: প্রকৃত ব্যবহারের আগে ওষুধের মূল প্যাকেটের নির্দেশিত মাত্রা ও ফসল তোলার নিরাপদ বিরতি (PHI) মিলিয়ে নিন—উপরে উল্লিখিত বাজারদর ও তথ্য কেবল সহায়ক রেফারেন্স।'
                      : 'Verify product label & PHI: Always confirm the approved dosage and Pre-Harvest Interval printed on the package before applying any chemical.'}
                  </li>
                  <li>
                    {language === 'bn'
                      ? 'বিশেষজ্ঞ পরামর্শ: রোগটি পুরোপুরি নিশ্চিত না হলে বা উপসর্গ জটিল মনে হলে স্প্রে করার আগে স্থানীয় উপসহকারী কৃষি কর্মকর্তা (SAAO)-এর সাথে পরামর্শ করুন।'
                      : 'Expert confirmation: Because visual model results can be uncertain, consult your local agricultural extension officer (SAAO) before spraying when symptoms overlap.'}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* Connected Next-Step Actions */}
          {setActiveTab && (
            <footer className="report-next-steps" aria-label={language === 'bn' ? 'পরবর্তী কার্যক্রম' : 'Connected next actions'}>
              <div className="next-steps-text">
                <strong>
                  {language === 'bn' ? 'পরবর্তী ধাপ: এই ফলাফলের ভিত্তিতে কাজ এগিয়ে নিন' : 'Next Steps With This Diagnosis'}
                </strong>
                <span>
                  {language === 'bn'
                    ? 'মাঠের আবহাওয়া অনুযায়ী স্প্রে সময়সূচি দেখুন অথবা ডিজিটাল ক্রপ পাসপোর্ট তৈরি করুন।'
                    : 'Check weather-calibrated spray timing or generate your Digital Crop Passport.'}
                </span>
              </div>
              <div className="next-steps-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setActiveTab('task3')}
                >
                  <CloudRain size={16} aria-hidden="true" />
                  <span>{language === 'bn' ? 'আবহাওয়া ও স্প্রে পরামর্শ দেখুন' : 'View Weather & Spray Advisory'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setActiveTab('task5')}
                >
                  <FileText size={16} aria-hidden="true" />
                  <span>{language === 'bn' ? 'ডিজিটাল ক্রপ পাসপোর্ট তৈরি করুন' : 'Create Digital Crop Passport'}</span>
                </button>
              </div>
            </footer>
          )}
        </article>
      )}
    </div>
  );
}
