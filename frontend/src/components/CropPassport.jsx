import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Volume2,
  Pause,
  Square,
  Download,
  Share2,
  FileText,
  ArrowRight,
  RefreshCw,
  ShieldAlert,
  Info,
  CheckCircle2,
  Copy,
  SlidersHorizontal,
  Server
} from 'lucide-react';
import html2pdf from 'html2pdf.js';
import QRCode from 'qrcode';
import onkurLogo from '../assets/onkur-logo.png';
import { API_BASE_URL, requestAudioTTS, generateCropPassport } from '../services/api';
import { formatLocationDisplay } from '../data/bangladeshDistricts';

// Persists stable client-side passport IDs & issue dates per unique record fingerprint across renders/tabs/languages
const PASSPORT_RECORD_CACHE = new Map();

function toBnDigits(value) {
  if (value === null || value === undefined) return '';
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (d) => digits[parseInt(d, 10)]);
}

function cleanDiseaseName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  let text = rawName.trim().replace(/\s+/g, ' ');
  const nestedMatch = text.match(/^(.+?)\s*\(([^()]*\([^()]+\)[^()]*)\)$/);
  if (nestedMatch) {
    text = `${nestedMatch[1].trim()} — ${nestedMatch[2].trim()}`;
  }
  return text;
}

function buildRecordFingerprint(diagnosis, locationText) {
  if (!diagnosis || typeof diagnosis !== 'object') return 'none';
  if (diagnosis._recordId) return diagnosis._recordId;
  const parts = [
    diagnosis.id || '',
    diagnosis.name || '',
    diagnosis.cropType || '',
    diagnosis.damagePercentage ?? '',
    diagnosis.severity || '',
    diagnosis.image ? String(diagnosis.image).slice(-48) : '',
    locationText || ''
  ];
  return parts.join('|');
}

function getOrCreateRecordMeta(fingerprint) {
  if (PASSPORT_RECORD_CACHE.has(fingerprint)) {
    return PASSPORT_RECORD_CACHE.get(fingerprint);
  }
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  let suffix;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    suffix = arr[0].toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  } else {
    suffix = Math.abs((fingerprint.length * 7919) ^ now.getTime()).toString(36).toUpperCase().slice(0, 6);
  }
  const meta = {
    passportId: `ONKUR-REC-${datePart}-${suffix}`,
    issuedAtIso: now.toISOString(),
    isServerBacked: false
  };
  PASSPORT_RECORD_CACHE.set(fingerprint, meta);
  return meta;
}

function formatIssueDate(isoString, language) {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return '—';
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = dt.getFullYear();
    const formatted = `${day}/${month}/${year}`;
    return language === 'bn' ? toBnDigits(formatted) : formatted;
  } catch {
    return '—';
  }
}

export default function CropPassport({
  language = 'bn',
  intake,
  diagnosis,
  price,
  gpsLocation,
  setActiveTab,
  onLoadDemo
}) {
  const isBn = language === 'bn';
  const formatNum = (v) => (isBn ? toBnDigits(v) : String(v));

  // Audio briefing state
  const [audioStatus, setAudioStatus] = useState('idle'); // 'idle' | 'generating' | 'playing' | 'paused'
  const [audioSourceKind, setAudioSourceKind] = useState(null); // 'server' | 'browser' | null
  const audioRef = useRef(null);
  const audioObjectUrlRef = useRef(null);
  const speechWatchdogRef = useRef(null);

  // PDF, server sync, share & inline status notices
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isRegisteringServer, setIsRegisteringServer] = useState(false);
  const [failedServerFingerprint, setFailedServerFingerprint] = useState(null);
  const [feedbackNotice, setFeedbackNotice] = useState(null); // { type: 'success' | 'warning' | 'danger' | 'info', text: string }

  // Optional farmer-provided metadata (defaults honestly to Not Provided)
  const [showOptionalForm, setShowOptionalForm] = useState(false);
  const [farmerName, setFarmerName] = useState('');
  const [cropVariety, setCropVariety] = useState('');
  const [harvestNote, setHarvestNote] = useState('');

  // Local QR Data URL & Server Passport Override
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [qrError, setQrError] = useState(false);
  const [serverRecordMeta, setServerRecordMeta] = useState(null);

  const locationDisplay = useMemo(() => {
    const formatted = formatLocationDisplay(gpsLocation, language, {
      fallbackBn: '',
      fallbackEn: ''
    });
    if (formatted) return formatted;
    if (intake?.geographic_union) return intake.geographic_union;
    if (diagnosis?.union) return diagnosis.union;
    return isBn ? 'উল্লেখ নেই (বাংলাদেশ)' : 'Not specified (Bangladesh)';
  }, [gpsLocation, language, intake, diagnosis, isBn]);

  const recordFingerprint = useMemo(
    () => buildRecordFingerprint(diagnosis, diagnosis?.union || ''),
    [diagnosis]
  );

  const localRecordMeta = useMemo(
    () => (diagnosis ? getOrCreateRecordMeta(recordFingerprint) : null),
    [diagnosis, recordFingerprint]
  );

  const activeRecordMeta = useMemo(() => {
    if (!localRecordMeta) return null;
    if (serverRecordMeta && serverRecordMeta.fingerprint === recordFingerprint) {
      return serverRecordMeta;
    }
    return localRecordMeta;
  }, [localRecordMeta, serverRecordMeta, recordFingerprint]);

  // Clean up any active audio when unmounting or switching records
  useEffect(() => {
    return () => {
      if (speechWatchdogRef.current) {
        clearTimeout(speechWatchdogRef.current);
        speechWatchdogRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
        audioObjectUrlRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [recordFingerprint]);

  const cropDisplay = useMemo(() => {
    if (!diagnosis) return '';
    if (diagnosis.cropType && diagnosis.cropType !== 'Auto-Detect') {
      return diagnosis.cropType;
    }
    if (intake?.crop_type) return intake.crop_type;
    if (price?.crop) return price.crop;
    return isBn ? 'স্বয়ংক্রিয়ভাবে নির্ধারিত (ছবি থেকে)' : 'Auto-detected from photo';
  }, [diagnosis, intake, price, isBn]);

  const diseaseDisplay = useMemo(() => {
    if (!diagnosis) return '';
    return cleanDiseaseName(diagnosis.name) || (isBn ? 'অনিশ্চিত বা অশনাক্তকৃত অবস্থা' : 'Unidentified visual finding');
  }, [diagnosis, isBn]);

  // Coarse district/region only for QR — never encode exact lat/lng coordinates, farmer name, or contact info
  const qrRegionDisplay = useMemo(() => {
    const rawRegion = gpsLocation?.districtEn || gpsLocation?.district || '';
    const candidate = rawRegion || (gpsLocation?.areaNameEn && !/°|\d+\.\d+/.test(gpsLocation.areaNameEn) ? gpsLocation.areaNameEn : '');
    if (candidate) return candidate;
    if (diagnosis?.union && !/°|\d+\.\d+/.test(diagnosis.union)) return diagnosis.union;
    return 'Bangladesh';
  }, [gpsLocation, diagnosis]);

  // Build compact portable QR snapshot payload locally (agricultural info only, no personal/GPS PII)
  const qrPayloadText = useMemo(() => {
    if (!diagnosis || !activeRecordMeta) return '';
    return [
      'ONKUR CROP RECORD SNAPSHOT',
      `ID: ${activeRecordMeta.passportId}`,
      `Date: ${activeRecordMeta.issuedAtIso.slice(0, 10)}`,
      `Region: ${qrRegionDisplay}`,
      `Crop: ${cropDisplay}`,
      `Finding: ${diagnosis.isHealthy ? 'No disease symptoms detected' : diseaseDisplay}`,
      `Severity: ${diagnosis.severity || 'Assessed'}${diagnosis.damagePercentage !== undefined ? ` (${diagnosis.damagePercentage}%)` : ''}`,
      Number(diagnosis.phiDays) > 0 && !diagnosis.isHealthy ? `PHI: ${diagnosis.phiDays} days` : null,
      activeRecordMeta.isServerBacked
        ? 'Status: Recorded on Onkur server (No public lookup URL)'
        : 'Status: Offline local snapshot (Not independently verified)'
    ].filter(Boolean).join('\n');
  }, [diagnosis, activeRecordMeta, qrRegionDisplay, cropDisplay, diseaseDisplay]);

  useEffect(() => {
    if (!qrPayloadText) return undefined;
    let active = true;
    QRCode.toDataURL(qrPayloadText, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#183D2B',
        light: '#FFFEFA'
      }
    })
      .then((url) => {
        if (!active) return;
        setQrDataUrl(url);
        setQrError(false);
      })
      .catch((err) => {
        console.warn('Local QR generation failed:', err);
        if (!active) return;
        setQrDataUrl(null);
        setQrError(true);
      });
    return () => {
      active = false;
    };
  }, [qrPayloadText]);

  // Empty State (When No Diagnosis Record Is Available Yet)
  if (!diagnosis) {
    return (
      <div className="card task-card passport-empty-state animate-fade-in">
        <div className="passport-empty-icon" aria-hidden="true">
          <FileText size={32} />
        </div>
        <h2>{isBn ? 'ডিজিটাল ক্রপ পাসপোর্ট' : 'Digital Crop Passport'}</h2>
        <p className="passport-empty-lead">
          {isBn
            ? 'আপনার ফসলের গুরুত্বপূর্ণ তথ্য ও স্বাস্থ্য রেকর্ড সংরক্ষণ করুন একটি ডিজিটাল পরিচয়পত্রে।'
            : 'Preserve essential crop health records, spray history context, and traceability notes in one digital document.'}
        </p>

        <div className="passport-missing-box" role="note">
          <strong>
            {isBn ? 'পাসপোর্ট তৈরির জন্য ফসলের স্বাস্থ্য তথ্য প্রয়োজন' : 'Crop Diagnosis Required to Build a Complete Record'}
          </strong>
          <p>
            {isBn
              ? 'ডিজিটাল ক্রপ পাসপোর্টে ফসলের রোগ শনাক্তকরণ, আক্রান্ত অংশ ও করণীয় পরামর্শ যুক্ত থাকে। প্রথমে "এআই রোগ নির্ণয়" পাতায় গিয়ে ফসলের ছবি পরীক্ষা করুন অথবা স্যাম্পল পাসপোর্ট দেখে নিন।'
              : 'A crop passport brings together your crop inspection, severity, and treatment record. Run a photo inspection in Crop Disease Diagnosis first, or inspect a sample demo record below.'}
          </p>
        </div>

        <div className="passport-empty-actions">
          {setActiveTab && (
            <button type="button" className="btn btn-primary" onClick={() => setActiveTab('task2')}>
              <span>{isBn ? 'এআই রোগ নির্ণয়ে যান' : 'Go to Crop Disease Diagnosis'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
          {onLoadDemo && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => onLoadDemo('rice')}
            >
              <span>{isBn ? 'স্যাম্পল ডেমো পাসপোর্ট দেখুন' : 'Preview Sample Demo Passport'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const stopAllAudio = () => {
    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setAudioStatus('idle');
    setAudioSourceKind(null);
  };

  const togglePauseAudio = () => {
    if (audioSourceKind === 'server' && audioRef.current) {
      if (audioStatus === 'playing') {
        audioRef.current.pause();
        setAudioStatus('paused');
      } else if (audioStatus === 'paused') {
        audioRef.current
          .play()
          .then(() => setAudioStatus('playing'))
          .catch(() => {
            stopAllAudio();
            setFeedbackNotice({
              type: 'warning',
              text: isBn ? 'অডিও পুনরায় চালু করা যায়নি।' : 'Could not resume audio playback.'
            });
          });
      }
      return;
    }
    if (audioSourceKind === 'browser' && 'speechSynthesis' in window) {
      if (audioStatus === 'playing') {
        window.speechSynthesis.pause();
        setAudioStatus('paused');
      } else if (audioStatus === 'paused') {
        window.speechSynthesis.resume();
        setAudioStatus('playing');
      }
    }
  };

  const buildNarrationScript = () => {
    if (diagnosis.isHealthy) {
      return isBn
        ? `অঙ্কুর ডিজিটাল ক্রপ পাসপোর্ট সারাংশ। আপনার ${cropDisplay} ফসলের পরীক্ষিত অংশে কোনো রোগের লক্ষণ মেলেনি। প্রতিরোধমূলক পরিচর্যা: ${diagnosis.organicRemedy || 'নিয়মিত মাঠ পর্যবেক্ষণ অব্যাহত রাখুন।'}`
        : `Onkur Digital Crop Passport summary. Inspected ${cropDisplay} showed no disease symptoms. Preventive care: ${diagnosis.organicRemedy || 'Maintain routine field checks.'}`;
    }
    const remedyText = diagnosis.chemicalRemedy || diagnosis.organicRemedy || '';
    const phiClause = Number(diagnosis.phiDays) > 0
      ? (isBn ? `ফসল তোলার আগে ${formatNum(diagnosis.phiDays)} দিন নিরাপদ বিরতি মেনে চলুন।` : `Observe ${diagnosis.phiDays} days mandatory pre-harvest interval.`)
      : '';
    return isBn
      ? `অঙ্কুর ডিজিটাল ক্রপ পাসপোর্ট সারাংশ। ফসল: ${cropDisplay}। শনাক্তকৃত সম্ভাব্য সমস্যা: ${diseaseDisplay}। ${diagnosis.damagePercentage !== undefined ? `আক্রান্ত মাত্রা: শতকরা ${formatNum(diagnosis.damagePercentage)} ভাগ।` : ''} ${remedyText ? `পরামর্শ: ${remedyText}।` : ''} ${diagnosis.sprayAdvice || ''} ${phiClause}`
      : `Onkur Digital Crop Passport summary. Crop: ${cropDisplay}. Identified condition: ${diseaseDisplay}. ${diagnosis.damagePercentage !== undefined ? `Estimated affected area: ${diagnosis.damagePercentage}%.` : ''} ${remedyText ? `Guidance: ${remedyText}.` : ''} ${diagnosis.sprayAdvice || ''} ${phiClause}`;
  };

  const startBrowserSpeech = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAudioStatus('idle');
      setAudioSourceKind(null);
      setFeedbackNotice({
        type: 'warning',
        text: isBn
          ? 'এই ব্রাউজারে অডিও ভয়েস প্লেব্যাক সমর্থিত নয় এবং সার্ভার অডিও পাওয়া যায়নি।'
          : 'Audio narration is unavailable right now because server TTS failed and browser speech synthesis is unsupported.'
      });
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isBn ? 'bn-BD' : 'en-US';
    utterance.rate = 0.92;
    let settled = false;

    const clearWatchdog = () => {
      if (speechWatchdogRef.current) {
        clearTimeout(speechWatchdogRef.current);
        speechWatchdogRef.current = null;
      }
    };

    utterance.onstart = () => {
      settled = true;
      clearWatchdog();
      setAudioSourceKind('browser');
      setAudioStatus('playing');
    };
    utterance.onend = () => {
      settled = true;
      clearWatchdog();
      setAudioStatus('idle');
      setAudioSourceKind(null);
    };
    utterance.onerror = () => {
      settled = true;
      clearWatchdog();
      setAudioStatus('idle');
      setAudioSourceKind(null);
      setFeedbackNotice({
        type: 'warning',
        text: isBn ? 'অডিও চালানো সম্ভব হয়নি।' : 'Audio playback could not start in this browser.'
      });
    };

    // Guard against browsers where speak() silently fails without firing onstart/onerror
    speechWatchdogRef.current = setTimeout(() => {
      if (!settled && !window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        setAudioStatus('idle');
        setAudioSourceKind(null);
        setFeedbackNotice({
          type: 'warning',
          text: isBn ? 'অডিও প্লেব্যাক শুরু করা যায়নি।' : 'Could not start audio playback.'
        });
      }
    }, 2500);

    window.speechSynthesis.speak(utterance);
  };

  const handlePlayAudio = async () => {
    if (audioStatus === 'playing' || audioStatus === 'paused') {
      togglePauseAudio();
      return;
    }

    const script = buildNarrationScript();
    setFeedbackNotice(null);
    setAudioStatus('generating');

    try {
      const ttsResult = await Promise.race([
        requestAudioTTS(script, language),
        new Promise((_, reject) => setTimeout(() => reject(new Error('TTS request timeout')), 15000))
      ]);
      if (ttsResult?.audio_url) {
        const audioUrl = ttsResult.audio_url.startsWith('http')
          ? ttsResult.audio_url
          : `${API_BASE_URL}${ttsResult.audio_url.startsWith('/') ? '' : '/'}${ttsResult.audio_url}`;

        // Verify audio endpoint serves non-empty audio within 15s (backend writes 0 bytes if edge-tts fails)
        const probeController = new AbortController();
        const probeTimer = setTimeout(() => probeController.abort(), 15000);
        let probe;
        try {
          probe = await fetch(audioUrl, { signal: probeController.signal });
        } finally {
          clearTimeout(probeTimer);
        }
        const contentLen = Number(probe.headers.get('content-length') || 0);
        if (!probe.ok || (probe.headers.get('content-length') !== null && contentLen === 0)) {
          throw new Error('Server returned empty audio');
        }
        const audioBlob = await probe.blob();
        if (!audioBlob || audioBlob.size === 0) {
          throw new Error('Empty TTS audio payload');
        }

        const objectAudioUrl = URL.createObjectURL(audioBlob);
        audioObjectUrlRef.current = objectAudioUrl;
        const audio = new Audio(objectAudioUrl);
        audioRef.current = audio;
        audio.onended = () => {
          stopAllAudio();
        };
        audio.onerror = () => {
          stopAllAudio();
          startBrowserSpeech(script);
        };
        await audio.play();
        setAudioSourceKind('server');
        setAudioStatus('playing');
        return;
      }
      throw new Error('Missing audio_url from server');
    } catch (err) {
      console.warn('Server TTS unavailable, falling back to browser speech:', err);
      startBrowserSpeech(script);
    }
  };

  const handleRegisterOnServer = async () => {
    if (isRegisteringServer) return;
    setIsRegisteringServer(true);
    setFailedServerFingerprint(null);
    setFeedbackNotice(null);

    try {
      const payload = {
        union: locationDisplay,
        pathogen: diseaseDisplay,
        severity: String(diagnosis.severity || 'Unknown'),
        damage_pct: Number(diagnosis.damagePercentage ?? 0),
        phi_days: Number(diagnosis.phiDays ?? 0),
        dosage: String(diagnosis.chemicalRemedy || diagnosis.organicRemedy || 'Not specified'),
        spray_schedule: String(diagnosis.sprayAdvice || 'Follow label and local weather advisory')
      };

      const res = await generateCropPassport(payload);
      if (!res?.passport_id) {
        throw new Error('Invalid server passport response');
      }

      const upgraded = {
        fingerprint: recordFingerprint,
        passportId: res.passport_id,
        issuedAtIso: activeRecordMeta.issuedAtIso,
        isServerBacked: true
      };
      PASSPORT_RECORD_CACHE.set(recordFingerprint, upgraded);
      setServerRecordMeta(upgraded);
      setFailedServerFingerprint(null);
      setFeedbackNotice({
        type: 'success',
        text: isBn
          ? `পাসপোর্ট রেকর্ড অঙ্কুর সার্ভারে সংরক্ষিত হয়েছে (রেফারেন্স আইডি: ${res.passport_id})। তবে পাবলিক অনলাইন যাচাই পোর্টাল এখনো চালু হয়নি।`
          : `Record saved on Onkur server (Reference ID: ${res.passport_id}). Note: Public online verification lookup is not yet available.`
      });
    } catch (err) {
      console.error('Passport registration failed:', err);
      setFailedServerFingerprint(recordFingerprint);
      setFeedbackNotice({
        type: 'danger',
        text: isBn
          ? 'সার্ভারে সংরক্ষণ ব্যর্থ হয়েছে (সার্ভার পাওয়া যায়নি)। আপনার স্থানীয় পাসপোর্ট আইডি ও PDF ডাউনলোড সচল রয়েছে।'
          : 'Server unavailable or save unsuccessful. Your locally generated passport ID and PDF download remain fully usable.'
      });
    } finally {
      setIsRegisteringServer(false);
    }
  };

  const handleDownloadPDF = async () => {
    const element = document.getElementById('field-health-card');
    if (!element || isExportingPdf) return;

    setIsExportingPdf(true);
    setFeedbackNotice(null);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      const imgs = Array.from(element.querySelectorAll('img'));
      await Promise.all(
        imgs.map(
          (img) =>
            new Promise((resolve) => {
              const finish = () => {
                if (typeof img.decode === 'function') {
                  img.decode().catch(() => {}).finally(resolve);
                } else {
                  resolve();
                }
              };
              if (img.complete) {
                finish();
              } else {
                img.onload = finish;
                img.onerror = resolve;
              }
            })
        )
      );

      element.classList.add('pdf-exporting');
      const opt = {
        margin: [8, 8, 10, 8],
        filename: `Onkur_Crop_Passport_${activeRecordMeta.passportId}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#FFFEFA',
          scrollX: 0,
          scrollY: 0,
          windowWidth: 960,
          onclone: (clonedDoc) => {
            const card = clonedDoc.getElementById('field-health-card');
            if (card) card.classList.add('pdf-exporting');
          }
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] }
      };

      await html2pdf().set(opt).from(element).save();

      setFeedbackNotice({
        type: 'success',
        text: isBn
          ? `ডিজিটাল ক্রপ পাসপোর্ট PDF ডাউনলোড সম্পন্ন হয়েছে (${activeRecordMeta.passportId})।`
          : `Crop Passport PDF downloaded (${activeRecordMeta.passportId}).`
      });
    } catch (err) {
      console.error('PDF export failed:', err);
      setFeedbackNotice({
        type: 'danger',
        text: isBn
          ? 'PDF ফাইল তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Failed to export the Crop Passport PDF. Please try again.'
      });
    } finally {
      element.classList.remove('pdf-exporting');
      setIsExportingPdf(false);
    }
  };

  const buildShareText = () => {
    const lines = [
      `*অঙ্কুর (Onkur) Digital Crop Passport*`,
      `🆔 Record ID: ${activeRecordMeta.passportId}`,
      `📅 Date: ${formatIssueDate(activeRecordMeta.issuedAtIso, language)}`,
      `📍 Location: ${locationDisplay}`,
      `🌾 Crop: ${cropDisplay}${cropVariety ? ` (${cropVariety})` : ''}`,
      diagnosis.isHealthy
        ? `✅ AI Inspection: Healthy (No disease symptoms found)`
        : `🦠 AI Inspection: ${diseaseDisplay} (${diagnosis.severity || 'Assessed'}, ${diagnosis.damagePercentage ?? '—'}%)`,
      diagnosis.phiDays > 0 && !diagnosis.isHealthy
        ? `⏳ PHI: ${diagnosis.phiDays} Days`
        : null,
      diagnosis.chemicalRemedy && !diagnosis.isHealthy
        ? `💊 Treatment Note: ${diagnosis.chemicalRemedy.split('\n')[0]}`
        : diagnosis.organicRemedy
          ? `🌿 Care Note: ${diagnosis.organicRemedy.split('\n')[0]}`
          : null,
      `ℹ️ Source: Onkur AI advisory record (No public verification URL)`
    ].filter(Boolean);
    return lines.join('\n');
  };

  const copyTextSafely = async (text) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // fallback below
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      return copied;
    } catch {
      return false;
    }
  };

  const handleShareWhatsApp = async () => {
    const text = buildShareText();
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');

    if (!popup) {
      if (await copyTextSafely(text)) {
        setFeedbackNotice({
          type: 'info',
          text: isBn
            ? 'WhatsApp পপ-আপ ব্লক থাকায় পাসপোর্টের সারাংশ ক্লিপবোর্ডে কপি করা হয়েছে—এখন যেকোনো চ্যাটে পেস্ট করে পাঠাতে পারবেন।'
            : 'Popup blocked—passport summary copied to your clipboard so you can paste it into WhatsApp.'
        });
        return;
      }
      setFeedbackNotice({
        type: 'warning',
        text: isBn
          ? 'ব্রাউজার নতুন ট্যাব খুলতে দেয়নি। নিচের "কপি" বোতাম ব্যবহার করুন।'
          : 'Your browser blocked opening WhatsApp. Use the Copy button instead.'
      });
      return;
    }

    setFeedbackNotice({
      type: 'success',
      text: isBn
        ? 'WhatsApp শেয়ারিং খোলা হয়েছে।'
        : 'Opened WhatsApp share window.'
    });
  };

  const handleCopySummary = async () => {
    const text = buildShareText();
    const ok = await copyTextSafely(text);
    if (ok) {
      setFeedbackNotice({
        type: 'success',
        text: isBn ? 'পাসপোর্টের সারাংশ ক্লিপবোর্ডে কপি হয়েছে।' : 'Passport summary copied to clipboard.'
      });
    } else {
      setFeedbackNotice({
        type: 'warning',
        text: isBn ? 'ক্লিপবোর্ডে কপি করা যায়নি।' : 'Could not access clipboard.'
      });
    }
  };

  const issuedDateFormatted = formatIssueDate(activeRecordMeta.issuedAtIso, language);
  const notProvidedLabel = isBn ? 'উল্লেখ নেই' : 'Not provided';
  const treatmentText = diagnosis.isHealthy
    ? (diagnosis.organicRemedy || (isBn ? 'প্রতিরোধমূলক নিয়মিত মাঠ পরিচর্যা বজায় রাখুন।' : 'Continue standard preventive field monitoring.'))
    : (diagnosis.chemicalRemedy || diagnosis.organicRemedy || notProvidedLabel);

  const serverSyncState = activeRecordMeta.isServerBacked
    ? 'saved'
    : isRegisteringServer
      ? 'saving'
      : failedServerFingerprint === recordFingerprint
        ? 'failed'
        : 'local';

  return (
    <div className="card task-card passport-page-shell animate-fade-in">
      {/* Section A — Compact Passport Introduction */}
      <header className="passport-intro-header">
        <div className="passport-intro-text">
          <h2>{isBn ? 'ডিজিটাল ক্রপ পাসপোর্ট' : 'Digital Crop Passport'}</h2>
          <p className="card-desc">
            {isBn
              ? 'আপনার ফসলের গুরুত্বপূর্ণ তথ্য ও স্বাস্থ্য রেকর্ড সংরক্ষণ করুন একটি ডিজিটাল পরিচয়পত্রে।'
              : 'Preserve essential crop details, AI diagnostic findings, and advisory records in one structured digital document.'}
          </p>
        </div>

        <div className="passport-intro-badges">
          <span
            className={`passport-origin-pill ${
              serverSyncState === 'saved'
                ? 'is-server'
                : serverSyncState === 'failed'
                  ? 'is-failed'
                  : 'is-local'
            }`}
          >
            {serverSyncState === 'saved'
              ? (isBn ? 'অঙ্কুর সার্ভারে সংরক্ষিত রেকর্ড' : 'Saved Server Record')
              : serverSyncState === 'saving'
                ? (isBn ? 'সার্ভারে সংরক্ষণ হচ্ছে...' : 'Saving to Server...')
                : serverSyncState === 'failed'
                  ? (isBn ? 'সার্ভার সংরক্ষণ ব্যর্থ — স্থানীয় রেকর্ড সচল' : 'Server Unavailable — Saved Locally')
                  : (isBn ? 'স্থানীয় রেকর্ড (সার্ভারে সংরক্ষিত নয়)' : 'Local Record (Not Saved Online)')}
          </span>
        </div>
      </header>

      {/* Action Controls: Audio Briefing, PDF Export, Server Save, Share */}
      <div className="passport-actions-bar">
        <div className="passport-audio-group">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePlayAudio}
            disabled={audioStatus === 'generating'}
          >
            {audioStatus === 'generating' && <RefreshCw size={16} className="spin" aria-hidden="true" />}
            {audioStatus === 'playing' && <Pause size={16} aria-hidden="true" />}
            {(audioStatus === 'idle' || audioStatus === 'paused') && <Volume2 size={16} aria-hidden="true" />}
            <span>
              {audioStatus === 'generating'
                ? (isBn ? 'অডিও তৈরি হচ্ছে...' : 'Generating Audio...')
                : audioStatus === 'playing'
                  ? (isBn ? 'বিরতি দিন' : 'Pause Audio')
                  : audioStatus === 'paused'
                    ? (isBn ? 'পুনরায় শুনুন' : 'Resume Audio')
                    : (isBn ? 'ভয়েস ব্রিফিং শুনুন' : 'Listen Voice Briefing')}
            </span>
          </button>

          {(audioStatus === 'playing' || audioStatus === 'paused') && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={stopAllAudio}
              aria-label={isBn ? 'অডিও বন্ধ করুন' : 'Stop audio'}
            >
              <Square size={14} aria-hidden="true" />
              <span>{isBn ? 'থামান' : 'Stop'}</span>
            </button>
          )}
        </div>

        <div className="passport-doc-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleDownloadPDF}
            disabled={isExportingPdf}
          >
            {isExportingPdf
              ? <RefreshCw size={16} className="spin" aria-hidden="true" />
              : <Download size={16} aria-hidden="true" />}
            <span>
              {isExportingPdf
                ? (isBn ? 'PDF তৈরি হচ্ছে...' : 'Exporting PDF...')
                : (isBn ? 'PDF ডাউনলোড' : 'Download PDF')}
            </span>
          </button>

          {!activeRecordMeta.isServerBacked && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleRegisterOnServer}
              disabled={isRegisteringServer}
            >
              {isRegisteringServer
                ? <RefreshCw size={16} className="spin" aria-hidden="true" />
                : <Server size={16} aria-hidden="true" />}
              <span>
                {isRegisteringServer
                  ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...')
                  : serverSyncState === 'failed'
                    ? (isBn ? 'আবার সার্ভারে চেষ্টা করুন' : 'Retry Server Save')
                    : (isBn ? 'সার্ভারে রেকর্ড রাখুন' : 'Save to Server')}
              </span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-whatsapp"
            onClick={handleShareWhatsApp}
          >
            <Share2 size={16} aria-hidden="true" />
            <span>{isBn ? 'WhatsApp শেয়ার' : 'Share WhatsApp'}</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleCopySummary}
            aria-label={isBn ? 'সারাংশ কপি করুন' : 'Copy passport summary'}
          >
            <Copy size={14} aria-hidden="true" />
            <span>{isBn ? 'কপি' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Optional Farmer-Provided Details Drawer */}
      <div className="passport-optional-wrap">
        <button
          type="button"
          className="passport-optional-toggle"
          onClick={() => setShowOptionalForm((v) => !v)}
          aria-expanded={showOptionalForm}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          <span>
            {isBn
              ? 'কৃষক ও ফসলের ঐচ্ছিক তথ্য যোগ/সম্পাদনা করুন (কৃষকের নাম, জাত, সংগ্রহ তথ্য)'
              : 'Add optional farmer & variety details (Farmer name, variety, harvest note)'}
          </span>
        </button>

        {showOptionalForm && (
          <div className="passport-optional-fields">
            <div>
              <label className="input-label" htmlFor="pp-farmer-name">
                {isBn ? 'কৃষকের নাম (ঐচ্ছিক)' : 'Farmer Name (Optional)'}
              </label>
              <input
                id="pp-farmer-name"
                type="text"
                className="ws-input"
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder={isBn ? 'যেমন: মোঃ আব্দুর রহিম' : 'e.g. Md. Abdur Rahim'}
              />
            </div>
            <div>
              <label className="input-label" htmlFor="pp-crop-variety">
                {isBn ? 'ফসলের জাত (ঐচ্ছিক)' : 'Crop Variety (Optional)'}
              </label>
              <input
                id="pp-crop-variety"
                type="text"
                className="ws-input"
                value={cropVariety}
                onChange={(e) => setCropVariety(e.target.value)}
                placeholder={isBn ? 'যেমন: ব্রি ধান-২৮ / ডায়মন্ড' : 'e.g. BRRI Dhan-28 / Diamant'}
              />
            </div>
            <div>
              <label className="input-label" htmlFor="pp-harvest-note">
                {isBn ? 'ফসল সংগ্রহ / মাঠের নোট (ঐচ্ছিক)' : 'Harvest / Plot Note (Optional)'}
              </label>
              <input
                id="pp-harvest-note"
                type="text"
                className="ws-input"
                value={harvestNote}
                onChange={(e) => setHarvestNote(e.target.value)}
                placeholder={isBn ? 'যেমন: ২ বিঘা জমি, বোরো মৌসুম' : 'e.g. 2 Bigha plot, Boro season'}
              />
            </div>
          </div>
        )}
      </div>

      {/* Inline Feedback Notice */}
      {feedbackNotice && (
        <div
          className={`alert-strip ${feedbackNotice.type} passport-feedback-strip`}
          role={feedbackNotice.type === 'danger' ? 'alert' : 'status'}
        >
          {feedbackNotice.type === 'success' && <CheckCircle2 size={17} aria-hidden="true" />}
          {feedbackNotice.type === 'danger' && <ShieldAlert size={17} aria-hidden="true" />}
          {(feedbackNotice.type === 'warning' || feedbackNotice.type === 'info') && <Info size={17} aria-hidden="true" />}
          <span>{feedbackNotice.text}</span>
        </div>
      )}

      {/* Section B — Contemporary Agricultural Document Centerpiece (#field-health-card) */}
      <article
        id="field-health-card"
        className="crop-passport-doc"
        aria-label={isBn ? 'ডিজিটাল ক্রপ পাসপোর্ট নথি' : 'Digital Crop Passport Document'}
      >
        {/* DOCUMENT HEADER */}
        <header className="doc-header">
          <div className="doc-brand-block">
            <img src={onkurLogo} alt="অঙ্কুর" className="doc-brand-logo" />
            <div>
              <div className="doc-brand-kicker">ONKUR • অঙ্কুর</div>
              <h3 className="doc-main-title">DIGITAL CROP PASSPORT</h3>
              <p className="doc-subtitle">
                {isBn
                  ? 'ফসলের স্বাস্থ্য ও পরিচর্যা ডিজিটাল রেকর্ড'
                  : 'Digital Crop Health & Agronomic Record'}
              </p>
            </div>
          </div>

          <div className="doc-identity-qr">
            <div className="doc-id-meta">
              <div className="doc-meta-pair">
                <span className="doc-meta-label">{isBn ? 'পাসপোর্ট আইডি' : 'Passport ID'}</span>
                <strong className="doc-passport-id">{activeRecordMeta.passportId}</strong>
              </div>
              <div className="doc-meta-pair">
                <span className="doc-meta-label">{isBn ? 'জারির তারিখ' : 'Issue Date'}</span>
                <strong className="doc-meta-val">{issuedDateFormatted}</strong>
              </div>
              <span
                className={`doc-record-type-tag ${
                  serverSyncState === 'saved'
                    ? 'is-server'
                    : serverSyncState === 'failed'
                      ? 'is-failed'
                      : ''
                }`}
              >
                {serverSyncState === 'saved'
                  ? (isBn ? 'অঙ্কুর সার্ভার রেকর্ড' : 'Saved Server Record')
                  : serverSyncState === 'failed'
                    ? (isBn ? 'স্থানীয় রেকর্ড (সার্ভার অপ্রাপ্ত)' : 'Local Only (Server Unavailable)')
                    : (isBn ? 'তৈরিকৃত স্থানীয় রেকর্ড' : 'Generated Local Record')}
              </span>
            </div>

            <div className="doc-qr-column">
              <div className="doc-qr-frame">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={isBn ? `পাসপোর্ট আইডি ${activeRecordMeta.passportId}-এর সারাংশ QR কোড` : `Offline summary QR code for ${activeRecordMeta.passportId}`}
                    className="doc-qr-img"
                  />
                ) : (
                  <div className="doc-qr-fallback">
                    {qrError
                      ? (isBn ? 'QR তৈরি হয়নি' : 'QR unavailable')
                      : (isBn ? 'QR লোড...' : 'Loading QR...')}
                  </div>
                )}
              </div>
              <span className="doc-qr-caption">
                {isBn ? 'সারাংশ দেখতে স্ক্যান করুন' : 'Scan to View Passport Summary'}
              </span>
            </div>
          </div>
        </header>

        <div className="doc-gold-rule" aria-hidden="true" />

        {/* SECTION 1 — Crop, Farmer & Location Metadata */}
        <section className="doc-section">
          <div className="doc-section-heading-row">
            <h4>{isBn ? '১. ফসল ও মাঠের পরিচিতি' : '1. Crop & Field Identification'}</h4>
            <span className="doc-provenance-chip source-farmer">
              {isBn ? 'কৃষক ও লোকেশন তথ্য' : 'Farmer & Location Data'}
            </span>
          </div>

          <dl className="doc-kv-grid">
            <div className="doc-kv-pair">
              <dt>{isBn ? 'ফসলের নাম' : 'Crop Name'}</dt>
              <dd>{cropDisplay}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'ফসলের জাত' : 'Variety'}</dt>
              <dd className={cropVariety ? '' : 'is-empty'}>{cropVariety.trim() || notProvidedLabel}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'কৃষকের নাম' : 'Farmer Name'}</dt>
              <dd className={farmerName ? '' : 'is-empty'}>{farmerName.trim() || notProvidedLabel}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'মাঠের অবস্থান' : 'Location'}</dt>
              <dd>{locationDisplay}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'কৃষকের মূল সমস্যা বিবরণ' : 'Reported Field Note'}</dt>
              <dd className={(intake?.issue_summary || harvestNote) ? '' : 'is-empty'}>
                {harvestNote.trim() || intake?.issue_summary || notProvidedLabel}
              </dd>
            </div>
            {price?.marketPrice && (
              <div className="doc-kv-pair">
                <dt>{isBn ? 'সংযুক্ত বাজারদর তথ্য' : 'Linked Market Benchmark'}</dt>
                <dd>
                  {price.crop}: ৳{formatNum(price.marketPrice)}
                  {price.district ? ` (${price.district})` : ''}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* SECTION 2 — AI-Generated Visual Crop Health Record */}
        <section className="doc-section">
          <div className="doc-section-heading-row">
            <h4>{isBn ? '২. এআই দৃশ্যমান স্বাস্থ্য মূল্যায়ন' : '2. AI-Generated Crop Health Assessment'}</h4>
            <span className="doc-provenance-chip source-ai">
              {isBn ? 'এআই মডেল নির্ণয় (যাচাইকৃত পরিদর্শন নয়)' : 'AI Model Output (Not an Official Inspection)'}
            </span>
          </div>

          <dl className="doc-kv-grid">
            <div className="doc-kv-pair">
              <dt>{isBn ? 'শনাক্তকৃত অবস্থা / রোগ' : 'Identified Condition'}</dt>
              <dd className={diagnosis.isHealthy ? 'val-healthy' : 'val-alert'}>{diseaseDisplay}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'আক্রান্ত উদ্ভিদাংশ' : 'Affected Plant Part'}</dt>
              <dd className={diagnosis.plantPart ? '' : 'is-empty'}>{diagnosis.plantPart || notProvidedLabel}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'তীব্রতার মাত্রা' : 'Assessed Severity'}</dt>
              <dd className={diagnosis.severity ? '' : 'is-empty'}>{diagnosis.severity || notProvidedLabel}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'দৃশ্যমান আক্রান্ত ক্ষেত্রফল' : 'Estimated Affected Area'}</dt>
              <dd className={diagnosis.damagePercentage !== undefined ? '' : 'is-empty'}>
                {diagnosis.damagePercentage !== undefined ? `${formatNum(diagnosis.damagePercentage)}%` : notProvidedLabel}
              </dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'রোগ নির্ণয়ের তারিখ' : 'Diagnosis Date'}</dt>
              <dd>{issuedDateFormatted}</dd>
            </div>
            <div className="doc-kv-pair">
              <dt>{isBn ? 'নিরাপদ বিরতি (PHI)' : 'Pre-Harvest Interval (PHI)'}</dt>
              <dd className={!diagnosis.isHealthy && !(Number(diagnosis.phiDays) > 0) ? 'is-empty' : ''}>
                {diagnosis.isHealthy
                  ? (isBn ? 'প্রযোজ্য নয় (স্প্রে প্রয়োজন নেই)' : 'Not applicable (no spray recommended)')
                  : Number(diagnosis.phiDays) > 0
                    ? (isBn ? `${formatNum(diagnosis.phiDays)} দিন ফসল কাটা থেকে বিরত থাকুন` : `${diagnosis.phiDays} days before harvest`)
                    : (isBn ? 'উল্লেখ নেই — প্যাকেটের লেবেল দেখুন' : 'Not provided — check product label')}
              </dd>
            </div>
          </dl>

          {diagnosis.annotated_image && (
            <figure className="doc-lesion-figure">
              <img
                src={diagnosis.annotated_image}
                alt={isBn ? 'ফসলের ক্ষত বিশ্লেষণের ছবি' : 'Annotated crop lesion evidence'}
                className="doc-lesion-img"
              />
              <figcaption>
                {isBn
                  ? 'সংযুক্ত দৃশ্যমান প্রমাণ: কম্পিউটার ভিশন ক্ষত চিহ্নিতকরণ'
                  : 'Visual Evidence: Computer-vision lesion overlay'}
              </figcaption>
            </figure>
          )}
        </section>

        {/* SECTION 3 — Treatment & Advisory Notes */}
        <section className="doc-section">
          <div className="doc-section-heading-row">
            <h4>
              {diagnosis.isHealthy
                ? (isBn ? '৩. প্রতিরোধমূলক পরিচর্যা পরামর্শ' : '3. Preventive Field Care Record')
                : (isBn ? '৩. প্রতিকার ও স্প্রে নির্দেশনা' : '3. Treatment & Spray Advisory Record')}
            </h4>
            <span className="doc-provenance-chip source-system">
              {isBn ? 'সিস্টেম প্রদত্ত পরামর্শ' : 'System Advisory Record'}
            </span>
          </div>

          <div className="doc-remedy-block">
            <p className="doc-remedy-copy">{treatmentText}</p>
            {diagnosis.organicRemedy && !diagnosis.isHealthy && (
              <p className="doc-organic-line">
                <strong>{isBn ? 'জৈব পরিচর্যা: ' : 'Organic Care: '}</strong>
                <span>{diagnosis.organicRemedy}</span>
              </p>
            )}
            {diagnosis.sprayAdvice && (
              <p className="doc-spray-line">
                <strong>{isBn ? 'স্প্রে সতর্কতা: ' : 'Spray Timing Note: '}</strong>
                <span>{diagnosis.sprayAdvice}</span>
              </p>
            )}
          </div>
        </section>

        {/* DOCUMENT FOOTER */}
        <footer className="doc-footer">
          <div className="doc-footer-col">
            <strong>{isBn ? 'তথ্যের উৎস ও সীমাবদ্ধতা: ' : 'Record Provenance & Verification Status: '}</strong>
            <span>
              {activeRecordMeta.isServerBacked
                ? (isBn
                  ? `অঙ্কুর সিস্টেমে রেকর্ডকৃত (আইডি: ${activeRecordMeta.passportId})। এটি একটি এআই-সহায়ক নথি—সরকারি বা স্বতন্ত্রভাবে যাচাইকৃত সনদ নয়।`
                  : `Recorded in Onkur database (${activeRecordMeta.passportId}). Advisory summary only—not an independently verified official certification.`)
                : (isBn
                  ? 'অঙ্কুর এআই নির্ণয় থেকে তৈরি স্থানীয় রেকর্ড। কোনো স্বতন্ত্র মাঠ পরিদর্শন বা সরকারি যাচাই সনদ নয়।'
                  : 'Locally generated Onkur advisory record. Not an independently verified field inspection certificate.')}
            </span>
          </div>
          <div className="doc-footer-col doc-qr-note">
            <strong>{isBn ? 'QR কোড তথ্য: ' : 'About QR Code: '}</strong>
            <span>
              {isBn
                ? 'এই QR কোডে শুধুমাত্র তৈরি করা রেকর্ডের সংক্ষিপ্ত অফলাইন সারাংশ সংরক্ষিত আছে; কোনো পাবলিক অনলাইন যাচাই লিংক বা সরকারি সনদ যুক্ত নয়।'
                : 'Encodes an offline snapshot of the generated agricultural summary. No public online verification link or official certification is implied.'}
            </span>
          </div>
        </footer>
      </article>
    </div>
  );
}
