import { useState, useRef, useEffect, useMemo } from 'react';
import {
  MessageSquare,
  Send,
  Bot,
  User,
  Volume2,
  Pause,
  Square,
  Copy,
  Check,
  CornerDownLeft,
  Mic,
  MicOff,
  X,
  RefreshCw,
  MapPin,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  RotateCcw,
  Leaf,
  CloudRain,
  Sprout,
  TrendingUp
} from 'lucide-react';
import onkurLogo from '../assets/onkur-logo.png';
import { API_BASE_URL, sendAgroChatPrompt, requestAudioTTS, transcribeVoiceAudio } from '../services/api';
import { formatLocationDisplay } from '../data/bangladeshDistricts';

function formatClockTime(date, language) {
  return date.toLocaleTimeString(language === 'bn' ? 'bn-BD' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatRecordingTimer(seconds, language) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  const text = `${mins}:${secs}`;
  if (language === 'bn') {
    const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return text.replace(/\d/g, (d) => bn[parseInt(d, 10)]);
  }
  return text;
}

function renderInlineFormatting(text) {
  if (!text) return null;
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function pickNoticeText(notice, isBn) {
  if (!notice) return '';
  if (typeof notice === 'string') return notice;
  return isBn ? notice.bn : notice.en;
}

function classifyBlockTone(trimmed) {
  const clean = String(trimmed || '').replace(/^\*\*|\*\*/g, '').trim();
  if (/^(⚠️|🚨|সতর্কতা|দ্রষ্টব্য|নিরাপদ বিরতি|বিশেষ দ্রষ্টব্য|Warning|Caution|Precaution|Important Safety|PHI)/i.test(clean)) {
    return 'precaution';
  }
  if (/^(🌿|🌱|জৈব|পরিচর্যা|Organic|Preventive)/i.test(clean)) {
    return 'organic';
  }
  if (/^(📋|💊|✅|করণীয়|পরামর্শ|ওষুধ|সার|প্রয়োগ মাত্রা|Recommended|Action|Dosage|Summary)/i.test(clean)) {
    return 'action';
  }
  return 'neutral';
}

function AssistantResponseContent({ text }) {
  const blocks = useMemo(() => {
    if (!text) return [];
    const normalized = String(text).replace(/\r\n/g, '\n').trim();
    const lines = normalized.split('\n');
    const result = [];
    let currentList = null;

    const flushList = () => {
      if (currentList) {
        result.push(currentList);
        currentList = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }

      // Markdown heading (### Heading)
      const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        flushList();
        result.push({ type: 'heading', text: headingMatch[1], tone: classifyBlockTone(headingMatch[1]) });
        continue;
      }

      // Unordered bullet (- / * / •)
      const bulletMatch = line.match(/^(?:•|-|\*)\s+(.+)$/);
      if (bulletMatch) {
        if (!currentList || currentList.ordered) {
          flushList();
          currentList = { type: 'list', ordered: false, items: [] };
        }
        currentList.items.push(bulletMatch[1]);
        continue;
      }

      // Ordered list (1. / ১. / 1) )
      const orderedMatch = line.match(/^(?:\d+|[০-৯]+)[.)]\s+(.+)$/);
      if (orderedMatch) {
        if (!currentList || !currentList.ordered) {
          flushList();
          currentList = { type: 'list', ordered: true, items: [] };
        }
        currentList.items.push(orderedMatch[1]);
        continue;
      }

      flushList();
      result.push({
        type: 'paragraph',
        text: line,
        tone: classifyBlockTone(line)
      });
    }

    flushList();
    return result;
  }, [text]);

  if (!blocks.length) {
    return <p className="message-text">{text}</p>;
  }

  return (
    <div className="chat-rich-response">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className={`chat-resp-heading tone-${block.tone}`}>
              {renderInlineFormatting(block.text)}
            </h4>
          );
        }
        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag key={idx} className={`chat-resp-list ${block.ordered ? 'is-ordered' : 'is-bullet'}`}>
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineFormatting(item)}</li>
              ))}
            </Tag>
          );
        }
        if (block.tone === 'precaution') {
          return (
            <div key={idx} className="chat-resp-callout is-precaution">
              <AlertTriangle size={15} aria-hidden="true" />
              <p>{renderInlineFormatting(block.text)}</p>
            </div>
          );
        }
        if (block.tone === 'organic') {
          return (
            <div key={idx} className="chat-resp-callout is-organic">
              <Sprout size={15} aria-hidden="true" />
              <p>{renderInlineFormatting(block.text)}</p>
            </div>
          );
        }
        if (block.tone === 'action') {
          return (
            <div key={idx} className="chat-resp-callout is-action">
              <Sparkles size={15} aria-hidden="true" />
              <p>{renderInlineFormatting(block.text)}</p>
            </div>
          );
        }
        return (
          <p key={idx} className="chat-resp-paragraph">
            {renderInlineFormatting(block.text)}
          </p>
        );
      })}
    </div>
  );
}

export default function AIChatPrompt({ language, gpsLocation, onIntakeComplete }) {
  const isBn = language === 'bn';

  const [messages, setMessages] = useState([]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  // Voice recording state: 'idle' | 'recording' | 'processing' | 'ready' | 'error' | 'denied'
  const [voiceState, setVoiceState] = useState('idle');
  const [voiceNotice, setVoiceNotice] = useState(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Audio playback state per assistant message index
  const [activeAudioMsgIdx, setActiveAudioMsgIdx] = useState(null);
  const [audioStatus, setAudioStatus] = useState('idle'); // 'idle' | 'generating' | 'playing' | 'paused'
  const [audioSourceKind, setAudioSourceKind] = useState(null); // 'server' | 'browser' | null
  const [audioNotice, setAudioNotice] = useState(null);
  const msgCounterRef = useRef(0);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const voiceActionModeRef = useRef('finish'); // 'finish' | 'cancel'
  const submitLockRef = useRef(false);

  const audioRef = useRef(null);
  const audioObjectUrlRef = useRef(null);
  const speechWatchdogRef = useRef(null);

  const locationDisplay = useMemo(() => {
    const formatted = formatLocationDisplay(gpsLocation, language, {
      fallbackBn: '',
      fallbackEn: ''
    });
    if (formatted) return formatted;
    return isBn ? 'বাংলাদেশ (সাধারণ পরামর্শ)' : 'Bangladesh (General Advisory)';
  }, [gpsLocation, language, isBn]);

  const starterCategories = useMemo(
    () =>
      isBn
        ? [
            {
              id: 'disease',
              label: 'রোগ ও পোকামাকড়',
              icon: Leaf,
              prompt: 'আলুর ব্লাইট রোগের সবচেয়ে কার্যকর চিকিৎসা ও ডোজ কী?'
            },
            {
              id: 'weather',
              label: 'আবহাওয়া ও স্প্রে',
              icon: CloudRain,
              prompt: 'মেঘলা বা বৃষ্টির সম্ভাবনার সময় ধানে স্প্রে করার সঠিক নিয়ম কী?'
            },
            {
              id: 'fertilizer',
              label: 'সার ও পরিচর্যা',
              icon: Sprout,
              prompt: 'বোরো ধানের জমিতে কতদিন পর কোন সার কী পরিমাণ দিতে হয়?'
            },
            {
              id: 'market',
              label: 'ফসল সংরক্ষণ ও বাজার',
              icon: TrendingUp,
              prompt: 'বেগুনের ডগা ও ফল ছিদ্রকারী পোকা দমনে নিরাপদ বিরতি (PHI) কত দিন?'
            }
          ]
        : [
            {
              id: 'disease',
              label: 'Crop Diseases & Pests',
              icon: Leaf,
              prompt: 'How do I treat Potato Late Blight organically and chemically?'
            },
            {
              id: 'weather',
              label: 'Weather & Spray Care',
              icon: CloudRain,
              prompt: 'What precautions apply before spraying fungicide when rain is possible?'
            },
            {
              id: 'fertilizer',
              label: 'Fertilizer Schedule',
              icon: Sprout,
              prompt: 'What is the ideal fertilizer timing and schedule for Boro Rice?'
            },
            {
              id: 'market',
              label: 'Pests & Harvest PHI',
              icon: TrendingUp,
              prompt: 'What is recommended for Eggplant shoot & fruit borer and safe PHI?'
            }
          ],
    [isBn]
  );

  // Stop active voice timer and media streams safely
  const cleanupRecordingHandles = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore browser stop edge cases
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore recorder stop edge cases
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    audioChunksRef.current = [];
  };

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
    setActiveAudioMsgIdx(null);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupRecordingHandles();
      if (speechWatchdogRef.current) {
        clearTimeout(speechWatchdogRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Auto-scroll when messages update or loading starts
  useEffect(() => {
    if (messages.length > 0 || loading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages, loading]);

  const syncTextareaHeight = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  };

  const handleInputChange = (e) => {
    setInputPrompt(e.target.value);
    syncTextareaHeight(textareaRef.current);
    if (voiceState === 'ready' && !e.target.value.trim()) {
      setVoiceState('idle');
      setVoiceNotice(null);
    }
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendPrompt();
    }
  };

  const handleSendPrompt = async (overrideText) => {
    const rawQuery = typeof overrideText === 'string' ? overrideText : inputPrompt;
    const query = rawQuery.trim();
    if (!query || loading || submitLockRef.current) return;

    submitLockRef.current = true;
    msgCounterRef.current += 1;
    const msgId = `msg-${msgCounterRef.current}`;
    const userMessage = {
      id: msgId,
      sender: 'user',
      text: query,
      time: formatClockTime(new Date(), language)
    };

    setMessages((prev) => [...prev, userMessage]);
    if (typeof overrideText !== 'string') {
      setInputPrompt('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
    if (voiceState === 'ready' || voiceState === 'error' || voiceState === 'denied') {
      setVoiceState('idle');
      setVoiceNotice(null);
    }
    setInterimTranscript('');
    setAudioNotice(null);
    setLoading(true);

    try {
      const locParam = formatLocationDisplay(gpsLocation, language, {
        fallbackBn: 'বাংলাদেশ',
        fallbackEn: 'Bangladesh'
      });
      const data = await sendAgroChatPrompt(query, language, locParam);
      if (!data || typeof data.response !== 'string' || !data.response.trim()) {
        throw new Error('Empty chat response from backend');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: data.response,
          time: formatClockTime(new Date(), language),
          isError: false
        }
      ]);
    } catch (err) {
      console.error('Agro Chat request failed:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text: isBn
            ? 'দুঃখিত, এই মুহূর্তে এআই সার্ভার থেকে পরামর্শ আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
            : 'Sorry, we could not reach the advisory server right now. Check your connection and retry.',
          time: formatClockTime(new Date(), language),
          isError: true,
          retryQuery: query
        }
      ]);
    } finally {
      setLoading(false);
      submitLockRef.current = false;
    }
  };

  const handleRetryFailedMessage = (retryQuery) => {
    if (!retryQuery || loading || submitLockRef.current) return;
    handleSendPrompt(retryQuery);
  };

  const handleResetChat = () => {
    stopAllAudio();
    cleanupRecordingHandles();
    setMessages([]);
    setVoiceState('idle');
    setVoiceNotice(null);
    setAudioNotice(null);
    setInterimTranscript('');
    setRecordingSeconds(0);
    setInputPrompt('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  // Start real recording timer only once browser confirms recording started
  const beginElapsedTimer = () => {
    setRecordingSeconds(0);
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recordTimerRef.current = setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
  };

  const populateTranscriptIntoComposer = (text, detectedCategory = null) => {
    const cleanText = (text || '').trim();
    if (!cleanText) {
      setVoiceState('error');
      setVoiceNotice({
        bn: 'কোনো স্পষ্ট কথা শোনা যায়নি। অনুগ্রহ করে আবার বলুন বা লিখে জানান।',
        en: 'No clear speech was detected. Please speak again or type your question.'
      });
      return;
    }
    setInputPrompt(cleanText);
    setVoiceState('ready');
    setVoiceNotice(
      detectedCategory
        ? {
            bn: `ভয়েস লেখা প্রস্তুত (বিষয়: ${detectedCategory}) — চাইলে সম্পাদনা করে পাঠান।`,
            en: `Transcription ready (${detectedCategory}) — review or edit before sending.`
          }
        : {
            bn: 'ভয়েস লেখা প্রস্তুত — চাইলে সম্পাদনা করুন বা "পাঠান" চাপুন।',
            en: 'Transcription ready — review, edit if needed, or press Send.'
          }
    );
    requestAnimationFrame(() => {
      syncTextareaHeight(textareaRef.current);
      textareaRef.current?.focus();
    });
  };

  const startVoiceRecording = async () => {
    if (loading || voiceState === 'recording' || voiceState === 'processing') return;

    setVoiceNotice(null);
    setInterimTranscript('');
    voiceActionModeRef.current = 'finish';

    const SpeechRecognition =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = isBn ? 'bn-BD' : 'en-US';
        recognition.continuous = false;
        recognition.interimResults = true;
        let finalText = '';

        recognition.onstart = () => {
          setVoiceState('recording');
          beginElapsedTimer();
        };

        recognition.onresult = (event) => {
          let interim = '';
          let finalized = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            if (res.isFinal) {
              finalized += `${res[0].transcript} `;
            } else {
              interim += `${res[0].transcript} `;
            }
          }
          if (finalized.trim()) {
            finalText = finalized.trim();
          }
          setInterimTranscript(interim.trim());
        };

        recognition.onerror = (event) => {
          cleanupRecordingHandles();
          if (voiceActionModeRef.current === 'cancel') {
            setVoiceState('idle');
            return;
          }
          const errCode = event?.error || '';
          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            setVoiceState('denied');
            setVoiceNotice({
              bn: 'মাইক্রোফোন ব্যবহারের অনুমতি বন্ধ রয়েছে। ব্রাউজারের অ্যাড্রেস বার থেকে অনুমতি দিয়ে আবার চেষ্টা করুন।',
              en: 'Microphone permission was denied. Enable microphone access in your browser settings and try again.'
            });
          } else if (errCode === 'audio-capture') {
            setVoiceState('error');
            setVoiceNotice({
              bn: 'ডিভাইসে সচল মাইক্রোফোন পাওয়া যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
              en: 'No working microphone device was detected.'
            });
          } else if (errCode === 'no-speech') {
            setVoiceState('error');
            setVoiceNotice({
              bn: 'কোনো কথা শোনা যায়নি। মাইক্রোফোনের কাছে পরিষ্কারভাবে বলুন।',
              en: 'No speech detected. Please speak clearly closer to your microphone.'
            });
          } else {
            setVoiceState('error');
            setVoiceNotice({
              bn: 'ভয়েস শনাক্তকরণে সাময়িক সমস্যা হয়েছে। আবার চেষ্টা করুন অথবা লিখে জানান।',
              en: 'Voice recognition encountered an error. Please retry or type your message.'
            });
          }
        };

        recognition.onend = () => {
          if (recordTimerRef.current) {
            clearInterval(recordTimerRef.current);
            recordTimerRef.current = null;
          }
          setInterimTranscript('');
          if (voiceActionModeRef.current === 'cancel') {
            setVoiceState('idle');
            setVoiceNotice(null);
            return;
          }
          if (finalText.trim()) {
            populateTranscriptIntoComposer(finalText);
          } else {
            setVoiceState((prev) => {
              if (prev === 'denied' || prev === 'error') return prev;
              return 'idle';
            });
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        return;
      } catch (err) {
        console.warn('SpeechRecognition start failed:', err);
        cleanupRecordingHandles();
      }
    }

    // Fallback to MediaRecorder -> existing backend /api/intake-voice Whisper endpoint
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        audioChunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstart = () => {
          setVoiceState('recording');
          beginElapsedTimer();
        };

        recorder.onstop = async () => {
          if (recordTimerRef.current) {
            clearInterval(recordTimerRef.current);
            recordTimerRef.current = null;
          }
          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((t) => t.stop());
            mediaStreamRef.current = null;
          }
          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];

          if (voiceActionModeRef.current === 'cancel' || chunks.length === 0) {
            setVoiceState('idle');
            setVoiceNotice(null);
            return;
          }

          setVoiceState('processing');
          try {
            const audioBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
            const extracted = await transcribeVoiceAudio(audioBlob, language, gpsLocation);
            if (onIntakeComplete && extracted) {
              onIntakeComplete(extracted);
            }
            populateTranscriptIntoComposer(extracted?.raw_transcript || '', extracted?.query_category);
          } catch (uploadErr) {
            console.error('Audio transcription failed:', uploadErr);
            setVoiceState('error');
            setVoiceNotice({
              bn: 'ভয়েস অডিও রূপান্তর করা যায়নি। অনুগ্রহ করে আবার বলুন বা লিখে পাঠান।',
              en: 'Could not transcribe recorded audio. Please try again or type your question.'
            });
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        return;
      } catch (permErr) {
        cleanupRecordingHandles();
        const isDenied = permErr?.name === 'NotAllowedError' || permErr?.name === 'PermissionDeniedError';
        setVoiceState(isDenied ? 'denied' : 'error');
        setVoiceNotice(
          isDenied
            ? {
                bn: 'মাইক্রোফোন ব্যবহারের অনুমতি বন্ধ রয়েছে। অনুগ্রহ করে ব্রাউজারে অনুমতি দিন।',
                en: 'Microphone access was blocked. Allow microphone permission in browser settings.'
              }
            : {
                bn: 'এই ডিভাইসে মাইক্রোফোন চালু করা যায়নি। আপনি সরাসরি লিখে প্রশ্ন করতে পারেন।',
                en: 'Microphone unavailable on this device. Please type your agricultural question.'
              }
        );
        return;
      }
    }

    setVoiceState('error');
    setVoiceNotice({
      bn: 'এই ব্রাউজারে সরাসরি ভয়েস রেকর্ড সমর্থিত নয়। নিচে বাংলা বা ইংরেজিতে লিখে প্রশ্ন করুন।',
      en: 'Voice recording is not supported in this browser. Please type your question below.'
    });
  };

  const stopVoiceRecording = (shouldCancel = false) => {
    voiceActionModeRef.current = shouldCancel ? 'cancel' : 'finish';

    if (recognitionRef.current) {
      try {
        if (shouldCancel) {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current.stop();
        }
      } catch {
        cleanupRecordingHandles();
        setVoiceState('idle');
      }
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupRecordingHandles();
        setVoiceState('idle');
      }
    } else {
      cleanupRecordingHandles();
      setVoiceState('idle');
    }
  };

  const startBrowserSpeech = (text, msgIndex) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      stopAllAudio();
      setAudioNotice({
        bn: 'সার্ভার অডিও পাওয়া যায়নি এবং এই ব্রাউজারে ভয়েস প্লেব্যাক সমর্থিত নয়।',
        en: 'Audio playback is unavailable because server TTS failed and browser speech is unsupported.'
      });
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isBn ? 'bn-BD' : 'en-US';
    utterance.rate = 0.94;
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
      setActiveAudioMsgIdx(msgIndex);
      setAudioSourceKind('browser');
      setAudioStatus('playing');
    };

    utterance.onend = () => {
      settled = true;
      clearWatchdog();
      setAudioStatus('idle');
      setAudioSourceKind(null);
      setActiveAudioMsgIdx(null);
    };

    utterance.onerror = () => {
      settled = true;
      clearWatchdog();
      stopAllAudio();
      setAudioNotice({
        bn: 'অডিও চালানো সম্ভব হয়নি।',
        en: 'Audio playback could not start in this browser.'
      });
    };

    speechWatchdogRef.current = setTimeout(() => {
      if (!settled && !window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        stopAllAudio();
        setAudioNotice({
          bn: 'অডিও প্লেব্যাক শুরু করা যায়নি।',
          en: 'Could not start audio playback.'
        });
      }
    }, 2500);

    window.speechSynthesis.speak(utterance);
  };

  const handleToggleMessageAudio = async (text, msgIndex) => {
    // Same message toggle pause/resume
    if (activeAudioMsgIdx === msgIndex) {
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
              setAudioNotice(isBn ? 'অডিও পুনরায় চালু করা যায়নি।' : 'Could not resume audio.');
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
        return;
      }
    }

    // Stop any previous message playback before starting a new one
    stopAllAudio();
    setAudioNotice(null);
    setActiveAudioMsgIdx(msgIndex);
    setAudioStatus('generating');

    const cleanSpeechText = String(text || '').replace(/\*\*/g, '');

    try {
      const ttsResult = await Promise.race([
        requestAudioTTS(cleanSpeechText, language),
        new Promise((_, reject) => setTimeout(() => reject(new Error('TTS timeout')), 15000))
      ]);

      if (ttsResult?.audio_url) {
        const audioUrl = ttsResult.audio_url.startsWith('http')
          ? ttsResult.audio_url
          : `${API_BASE_URL}${ttsResult.audio_url.startsWith('/') ? '' : '/'}${ttsResult.audio_url}`;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        let probe;
        try {
          probe = await fetch(audioUrl, { signal: controller.signal });
        } finally {
          clearTimeout(timer);
        }

        const contentLen = Number(probe.headers.get('content-length') || 0);
        if (!probe.ok || (probe.headers.get('content-length') !== null && contentLen === 0)) {
          throw new Error('Server returned empty audio');
        }
        const audioBlob = await probe.blob();
        if (!audioBlob || audioBlob.size === 0) {
          throw new Error('Empty audio payload');
        }

        const objectAudioUrl = URL.createObjectURL(audioBlob);
        audioObjectUrlRef.current = objectAudioUrl;
        const audio = new Audio(objectAudioUrl);
        audioRef.current = audio;
        audio.onended = () => stopAllAudio();
        audio.onerror = () => {
          stopAllAudio();
          startBrowserSpeech(cleanSpeechText, msgIndex);
        };

        await audio.play();
        setAudioSourceKind('server');
        setAudioStatus('playing');
        return;
      }
      throw new Error('Missing audio_url');
    } catch (err) {
      console.warn('Server TTS unavailable, trying browser speech fallback:', err);
      startBrowserSpeech(cleanSpeechText, msgIndex);
    }
  };

  const copyToClipboard = async (text, idx) => {
    const clean = String(text || '');
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(clean);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 2000);
    }
  };

  const hasConversation = messages.length > 0;

  return (
    <section
      className="card task-card ai-chat-container ai-chat-card chat-shell-editorial"
      aria-label={isBn ? 'এআই কৃষি চ্যাট ও ভয়েস পরামর্শ' : 'AI Agricultural Chat & Voice Advisory'}
    >
      {/* Editorial Chat Header */}
      <header className="chat-header-bar">
        <div className="chat-identity-group">
          <img src={onkurLogo} alt="অঙ্কুর" className="chat-brand-mark" />
          <div>
            <h2>{isBn ? 'এআই কৃষি চ্যাট ও ভয়েস পরামর্শ' : 'AI Agricultural Chat & Voice'}</h2>
            <p className="card-desc">
              {isBn
                ? 'ফসলের রোগ, সার, সেচ ও স্প্রে বিষয়ে সরাসরি বাংলা, ইংরেজি বা বাংলিশে জিজ্ঞাসা করুন।'
                : 'Ask about crop diseases, fertilizers, irrigation, or spray care in Bangla, English, or Banglish.'}
            </p>
          </div>
        </div>

        <div className="chat-header-meta">
          <span className="chat-location-chip" title={locationDisplay}>
            <MapPin size={14} aria-hidden="true" />
            <span>{locationDisplay}</span>
          </span>

          {hasConversation && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleResetChat}
              disabled={loading}
              aria-label={isBn ? 'নতুন আলোচনা শুরু করুন' : 'Start new conversation'}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>{isBn ? 'নতুন চ্যাট' : 'New Chat'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Conversation Stream */}
      <div
        className="chat-messages-box"
        role="log"
        aria-live="polite"
        aria-label={isBn ? 'চ্যাট কথোপকথন' : 'Conversation history'}
      >
        {!hasConversation ? (
          /* Initial Welcoming Empty State */
          <div className="chat-empty-stage">
            <div className="chat-empty-intro">
              <div className="chat-empty-badge" aria-hidden="true">
                <Bot size={22} />
              </div>
              <h3>
                {isBn
                  ? 'আসসালামু আলাইকুম! আমি আপনার অঙ্কুর কৃষি সহকারী।'
                  : 'Welcome! Ask your Onkur Agricultural Assistant.'}
              </h3>
              <p>
                {isBn
                  ? 'মাঠের যেকোনো ফসল সংক্রান্ত প্রশ্ন নিচে লিখে বা মুখে বলুন—অঙ্কুর আপনাকে ধাপে ধাপে পরামর্শ দেবে।'
                  : 'Type your farming question below or use voice input for practical, Bangladesh-grounded agronomy guidance.'}
              </p>
            </div>

            <div className="chat-starter-grid" role="list">
              {starterCategories.map((item) => {
                const IconComponent = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    className="chat-starter-card"
                    onClick={() => handleSendPrompt(item.prompt)}
                    disabled={loading}
                  >
                    <span className="starter-card-topic">
                      <IconComponent size={15} aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    <span className="starter-card-prompt">{item.prompt}</span>
                  </button>
                );
              })}
            </div>

            <p className="chat-safety-note">
              <ShieldAlert size={14} aria-hidden="true" />
              <span>
                {isBn
                  ? 'এআই পরামর্শ প্রাথমিক দিকনির্দেশনা হিসেবে ব্যবহৃত হবে; গুরুতর ক্ষেত্রে স্থানীয় কৃষি কর্মকর্তার পরামর্শ নিন।'
                  : 'AI guidance serves as preliminary agronomic support; consult local agricultural extension officers for critical cases.'}
              </span>
            </p>
          </div>
        ) : (
          <>
            {messages.map((msg, index) => {
              const isUser = msg.sender === 'user';
              const isThisAudio = activeAudioMsgIdx === index;
              const isGeneratingThis = isThisAudio && audioStatus === 'generating';
              const isPlayingThis = isThisAudio && audioStatus === 'playing';
              const isPausedThis = isThisAudio && audioStatus === 'paused';

              return (
                <div
                  key={msg.id || index}
                  className={`chat-message-row ${isUser ? 'user-row' : 'ai-row'}`}
                >
                  <div className="chat-rich-avatar" aria-hidden="true">
                    {isUser ? (
                      <div className="avatar-icon-wrapper user">
                        <User size={18} />
                      </div>
                    ) : (
                      <div className="avatar-icon-wrapper ai">
                        <Bot size={19} />
                        <span className="online-indicator" />
                      </div>
                    )}
                  </div>

                  <div className={`chat-bubble-container ${isUser ? 'user-container' : 'ai-container'}`}>
                    <div className="chat-sender-label">
                      <span className="sender-name">
                        {isUser ? (
                          isBn ? 'আপনি' : 'You'
                        ) : (
                          <>
                            <span>{isBn ? 'অঙ্কুর' : 'Onkur'}</span>
                            <span className="ai-badge-tiny">{isBn ? 'কৃষি সহকারী' : 'AI'}</span>
                          </>
                        )}
                      </span>
                      {msg.time && <span className="message-time">{msg.time}</span>}
                    </div>

                    <div
                      className={`chat-bubble ${
                        isUser ? 'user-bubble' : msg.isError ? 'ai-bubble is-error-bubble' : 'ai-bubble'
                      }`}
                    >
                      {isUser ? (
                        <p className="message-text user-message-text">{msg.text}</p>
                      ) : msg.isError ? (
                        <div className="chat-error-body">
                          <div className="chat-error-line">
                            <AlertTriangle size={16} aria-hidden="true" />
                            <p>{msg.text}</p>
                          </div>
                          {msg.retryQuery && (
                            <button
                              type="button"
                              className="btn btn-retry btn-sm"
                              onClick={() => handleRetryFailedMessage(msg.retryQuery)}
                              disabled={loading}
                            >
                              <RefreshCw size={14} aria-hidden="true" />
                              <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <AssistantResponseContent text={msg.text} />
                      )}
                    </div>

                    {/* Assistant message toolbar: Audio (Play/Pause/Stop) + Copy */}
                    {!isUser && !msg.isError && (
                      <div className="ai-message-actions">
                        <button
                          type="button"
                          className={`bubble-action-btn ${isPlayingThis ? 'is-active' : ''}`}
                          onClick={() => handleToggleMessageAudio(msg.text, index)}
                          disabled={isGeneratingThis}
                          aria-label={
                            isGeneratingThis
                              ? isBn ? 'অডিও তৈরি হচ্ছে' : 'Generating audio'
                              : isPlayingThis
                                ? isBn ? 'অডিও বিরতি দিন' : 'Pause audio'
                                : isPausedThis
                                  ? isBn ? 'পুনরায় শুনুন' : 'Resume audio'
                                  : isBn ? 'অডিও শুনুন' : 'Listen to response'
                          }
                        >
                          {isGeneratingThis && <RefreshCw size={13} className="spin" aria-hidden="true" />}
                          {isPlayingThis && <Pause size={13} aria-hidden="true" />}
                          {!isGeneratingThis && !isPlayingThis && <Volume2 size={13} aria-hidden="true" />}
                          <span>
                            {isGeneratingThis
                              ? isBn ? 'তৈরি হচ্ছে...' : 'Loading...'
                              : isPlayingThis
                                ? isBn ? 'বিরতি দিন' : 'Pause'
                                : isPausedThis
                                  ? isBn ? 'চালু করুন' : 'Resume'
                                  : isBn ? 'শুনুন' : 'Listen'}
                          </span>
                        </button>

                        {(isPlayingThis || isPausedThis) && (
                          <button
                            type="button"
                            className="bubble-action-btn"
                            onClick={stopAllAudio}
                            aria-label={isBn ? 'অডিও বন্ধ করুন' : 'Stop audio'}
                          >
                            <Square size={12} aria-hidden="true" />
                            <span>{isBn ? 'থামান' : 'Stop'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          className="bubble-action-btn"
                          onClick={() => copyToClipboard(msg.text, index)}
                          aria-label={isBn ? 'পরামর্শ কপি করুন' : 'Copy advisory text'}
                        >
                          {copiedIndex === index ? (
                            <Check size={13} aria-hidden="true" />
                          ) : (
                            <Copy size={13} aria-hidden="true" />
                          )}
                          <span>
                            {copiedIndex === index
                              ? isBn ? 'কপি হয়েছে' : 'Copied'
                              : isBn ? 'কপি' : 'Copy'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="chat-message-row ai-row">
                <div className="chat-rich-avatar" aria-hidden="true">
                  <div className="avatar-icon-wrapper ai">
                    <Bot size={19} />
                    <span className="online-indicator" />
                  </div>
                </div>
                <div className="chat-bubble-container ai-container">
                  <div className="chat-sender-label">
                    <span className="sender-name">
                      <span>{isBn ? 'অঙ্কুর' : 'Onkur'}</span>
                      <span className="ai-badge-tiny">{isBn ? 'কৃষি সহকারী' : 'AI'}</span>
                    </span>
                  </div>
                  <div className="chat-bubble ai-bubble loading-bubble" role="status">
                    <RefreshCw className="spin" size={16} aria-hidden="true" />
                    <span>
                      {isBn
                        ? 'আপনার ফসল ও এলাকার তথ্য অনুযায়ী পরামর্শ তৈরি হচ্ছে...'
                        : 'Preparing agronomic advice for your query...'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Audio Feedback Strip */}
      {audioNotice && (
        <div className="alert-strip warning chat-inline-notice" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{pickNoticeText(audioNotice, isBn)}</span>
          <button
            type="button"
            className="btn-dismiss-notice"
            onClick={() => setAudioNotice(null)}
            aria-label={isBn ? 'বার্তা বন্ধ করুন' : 'Dismiss'}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Voice State Feedback Banner (Recording / Processing / Ready / Error / Permission Denied) */}
      {voiceState === 'recording' && (
        <div className="chat-voice-banner is-recording" role="status" aria-live="polite">
          <div className="voice-banner-main">
            <span className="voice-rec-dot" aria-hidden="true" />
            <div>
              <strong>
                {isBn ? 'ভয়েস রেকর্ড হচ্ছে...' : 'Recording voice...'} ({formatRecordingTimer(recordingSeconds, language)})
              </strong>
              {interimTranscript && (
                <p className="voice-interim-text">“{interimTranscript}”</p>
              )}
            </div>
          </div>
          <div className="voice-banner-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => stopVoiceRecording(false)}
            >
              <Square size={13} aria-hidden="true" />
              <span>{isBn ? 'শেষ করুন' : 'Finish'}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => stopVoiceRecording(true)}
            >
              <X size={13} aria-hidden="true" />
              <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
            </button>
          </div>
        </div>
      )}

      {voiceState === 'processing' && (
        <div className="chat-voice-banner is-processing" role="status">
          <RefreshCw size={16} className="spin" aria-hidden="true" />
          <span>
            {isBn ? 'ভয়েস কথাগুলো লেখায় রূপান্তর করা হচ্ছে...' : 'Transcribing your recorded speech...'}
          </span>
        </div>
      )}

      {(voiceState === 'ready' || voiceState === 'error' || voiceState === 'denied') && voiceNotice && (
        <div
          className={`chat-voice-banner ${
            voiceState === 'ready' ? 'is-ready' : 'is-error'
          }`}
          role={voiceState === 'ready' ? 'status' : 'alert'}
        >
          <div className="voice-banner-main">
            {voiceState === 'ready' ? <Check size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
            <span>{pickNoticeText(voiceNotice, isBn)}</span>
          </div>
          <button
            type="button"
            className="btn-dismiss-notice"
            onClick={() => {
              setVoiceState('idle');
              setVoiceNotice(null);
            }}
            aria-label={isBn ? 'বার্তা বন্ধ করুন' : 'Dismiss voice message'}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Compact starter strip once conversation is active */}
      {hasConversation && !loading && (
        <div className="chat-quick-prompts-row" aria-label={isBn ? 'দ্রুত নমুনা প্রশ্ন' : 'Quick follow-up topics'}>
          {starterCategories.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chat-quick-chip"
              onClick={() => handleSendPrompt(item.prompt)}
            >
              <MessageSquare size={12} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Modern Composer Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendPrompt();
        }}
        className="chat-modern-input-wrapper"
      >
        <label htmlFor="agro-chat-composer" className="sr-only">
          {isBn ? 'কৃষি বিষয়ক প্রশ্ন লিখুন' : 'Write your agricultural question'}
        </label>
        <textarea
          id="agro-chat-composer"
          ref={textareaRef}
          rows={2}
          className="chat-textarea"
          placeholder={
            isBn
              ? 'এখানে লিখুন (যেমন: আলুর পাতায় দাগ, ধানে কোন সার কখন দেবো...)'
              : 'Ask your question here (e.g. rice blast treatment, fertilizer timing...)'
          }
          value={inputPrompt}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={loading}
        />

        <div className="chat-input-bottom-bar">
          <span className="input-shortcut-hint">
            <CornerDownLeft size={13} aria-hidden="true" />
            <span>
              {isBn ? 'পাঠাতে Enter, নতুন লাইনের জন্য Shift+Enter' : 'Enter to send • Shift+Enter for new line'}
            </span>
          </span>

          <div className="chat-action-buttons">
            <button
              type="button"
              className={`btn-chat-mic ${voiceState === 'recording' ? 'listening' : ''}`}
              onClick={() => (voiceState === 'recording' ? stopVoiceRecording(false) : startVoiceRecording())}
              disabled={loading || voiceState === 'processing'}
              aria-pressed={voiceState === 'recording'}
              aria-label={
                voiceState === 'recording'
                  ? isBn ? 'রেকর্ডিং শেষ করুন' : 'Finish recording'
                  : isBn ? 'ভয়েসে প্রশ্ন বলুন' : 'Record voice question'
              }
            >
              {voiceState === 'recording' ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
              <span>
                {voiceState === 'recording'
                  ? isBn ? 'রেকর্ড শেষ' : 'Stop Voice'
                  : voiceState === 'processing'
                    ? isBn ? 'প্রক্রিয়াকরণ...' : 'Processing...'
                    : isBn ? 'ভয়েস' : 'Voice'}
              </span>
            </button>

            <button
              type="submit"
              className="btn-chat-send"
              disabled={loading || !inputPrompt.trim() || voiceState === 'recording'}
              aria-label={isBn ? 'প্রশ্ন পাঠান' : 'Send question'}
            >
              {loading ? <RefreshCw className="spin" size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
              <span>{isBn ? 'পাঠান' : 'Send'}</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
