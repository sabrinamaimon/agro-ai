import React, { useState, useRef } from 'react';
import { Volume2, Download, Share2, FileText, CheckCircle, AlertOctagon, ArrowRight, ShieldCheck } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { requestAudioTTS } from '../services/api';

export default function CropPassport({ language, intake, diagnosis, price, gpsLocation, setActiveTab, onLoadDemo }) {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const audioRef = useRef(null);

  if (!diagnosis) {
    return (
      <div className="card task-card placeholder-card">
        <FileText size={48} color="#059669" />
        <h3 className="mt-2">{language === 'bn' ? 'ডিজিটাল ক্রপ পাসপোর্ট (Digital Field Passport)' : 'Digital Crop Passport'}</h3>
        <p className="text-gray mt-1">
          {language === 'bn' 
            ? 'ডিজিটাল ক্রপ পাসপোর্ট ও বাংলা অডিও ব্রিফিং পেতে রোগ শনাক্তকরণ সম্পন্ন করুন অথবা স্যাম্পল ভেরিফাইড পাসপোর্ট লোড করুন।'
            : 'Please run Visual Crop Disease Detection to generate your verified digital field passport, or inspect a sample verified field passport.'}
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          {setActiveTab && (
            <button className="btn btn-primary" onClick={() => setActiveTab('task2')}>
              <span>{language === 'bn' ? 'রোগ নির্ণয় করতে যান' : 'Go to Leaf Scanner'}</span>
              <ArrowRight size={16} />
            </button>
          )}
          {onLoadDemo && (
            <button 
              type="button" 
              className="btn btn-outline" 
              style={{ borderColor: 'var(--onkur-brand)', color: 'var(--onkur-forest)', background: 'var(--onkur-sage)', fontWeight: 600 }}
              onClick={() => onLoadDemo('rice')}
            >
              <ShieldCheck size={16} color="var(--onkur-brand)" />
              <span>{language === 'bn' ? '📋 স্যাম্পল ভেরিফাইড পাসপোর্ট দেখুন' : 'View Sample Verified Passport'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const activeDiagnosis = diagnosis;
  const farmerLocation = gpsLocation?.areaName || intake?.geographic_union || activeDiagnosis.union || (language === 'bn' ? 'মাঠের স্থানীয় অঞ্চল, বাংলাদেশ' : 'Field Local Hub, Bangladesh');

  const fallbackSpeech = (textToSpeak) => {
    if (!('speechSynthesis' in window)) {
      alert(language === 'bn' ? 'ব্রাউজার অডিও ভয়েস সমর্থিত নয়।' : 'Speech synthesis not supported in browser.');
      setIsPlayingAudio(false);
      setIsGeneratingAudio(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = language === 'bn' ? 'bn-BD' : 'en-US';
    utterance.rate = 0.9;
    utterance.onend = () => { setIsPlayingAudio(false); setIsGeneratingAudio(false); };
    utterance.onerror = () => { setIsPlayingAudio(false); setIsGeneratingAudio(false); };
    window.speechSynthesis.speak(utterance);
  };

  const playBengaliAudio = async () => {
    if (isPlayingAudio) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsPlayingAudio(false);
      return;
    }

    const healthyText = language === 'bn'
      ? `কৃষি পরামর্শ: আপনার ${activeDiagnosis.cropType} খেতের পরীক্ষিত অংশ সুস্থ, কোনো রোগের লক্ষণ পাওয়া যায়নি। এখন কোনো ওষুধ স্প্রে করার দরকার নেই। রোগ প্রতিরোধের পরামর্শ: ${activeDiagnosis.organicRemedy}`
      : `Advisory: The inspected part of your ${activeDiagnosis.cropType} is healthy, no disease symptoms were found. No spray is needed now. Preventive care: ${activeDiagnosis.organicRemedy}`;

    const textToSpeak = activeDiagnosis.isHealthy ? healthyText : language === 'bn'
      ? `জরুরী কৃষি পরামর্শ: আপনার ${activeDiagnosis.cropType} খেতে ${activeDiagnosis.name} শনাক্ত হয়েছে। পাতার ক্ষতির পরিমাণ শতকরা ${activeDiagnosis.damagePercentage} ভাগ। প্রস্তাবিত প্রতিকার: ${activeDiagnosis.chemicalRemedy}। স্প্রে পরামর্শ: ${activeDiagnosis.sprayAdvice}। ফসল কাটার পূর্বে ন্যূনতম ${activeDiagnosis.phiDays} দিন স্প্রে বন্ধ রাখুন।`
      : `Critical Advisory: Diagnosed ${activeDiagnosis.name} on ${activeDiagnosis.cropType} with ${activeDiagnosis.damagePercentage}% surface damage. Recommended chemical treatment: ${activeDiagnosis.chemicalRemedy}. ${activeDiagnosis.sprayAdvice}. Maintain mandatory ${activeDiagnosis.phiDays} days pre-harvest interval.`;

    setIsGeneratingAudio(true);

    try {
      const ttsResult = await requestAudioTTS(textToSpeak, language);
      setIsGeneratingAudio(false);
      if (ttsResult && ttsResult.audio_url) {
        const audioUrl = ttsResult.audio_url.startsWith('http') 
          ? ttsResult.audio_url 
          : `http://localhost:8000${ttsResult.audio_url}`;
        const audio = new Audio(audioUrl);
        audioRef.current = audio;
        setIsPlayingAudio(true);
        audio.onended = () => setIsPlayingAudio(false);
        audio.onerror = () => {
          fallbackSpeech(textToSpeak);
        };
        await audio.play();
        return;
      }
    } catch (e) {
      console.warn("Edge-TTS unavailable, falling back to browser speech", e);
      setIsGeneratingAudio(false);
    }

    setIsPlayingAudio(true);
    fallbackSpeech(textToSpeak);
  };

  const downloadPDF = () => {
    const element = document.getElementById('field-health-card');
    if (!element) return;

    const opt = {
      margin:       0.5,
      filename:     `AgroAI_Digital_Crop_Passport_${Date.now()}.pdf`,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2 },
      jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(element).save();
  };

  const shareViaWhatsApp = () => {
    // Build plain text, then URL-encode it once: raw "%", "+", "&", "#" or newlines in the
    // remedy text (e.g. "Mancozeb 64%") would otherwise corrupt or truncate the message
    const lines = activeDiagnosis.isHealthy
      ? [
          '*অঙ্কুর (Onkur) Field Health Card*',
          `🌾 Crop: ${activeDiagnosis.cropType}`,
          `✅ Status: Healthy (${activeDiagnosis.damagePercentage}%)`,
          `🌿 Prevention: ${activeDiagnosis.organicRemedy || ''}`,
          `🕒 Spray: ${activeDiagnosis.sprayAdvice}`,
        ]
      : [
          '*অঙ্কুর (Onkur) Field Health Card*',
          `🌾 Crop: ${activeDiagnosis.cropType}`,
          `🦠 Pathology: ${activeDiagnosis.name}`,
          `⚠️ Damage: ${activeDiagnosis.damagePercentage}%`,
          `💊 Chemical: ${activeDiagnosis.chemicalRemedy}`,
          `🕒 Spray: ${activeDiagnosis.sprayAdvice}`,
        ];
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(lines.join('\n'))}`, '_blank');
  };

  return (
    <div className="card task-card">
      <div className="card-header">
        <h2>{language === 'bn' ? 'বাংলা অডিও ব্রিফিং ও ডিজিটাল ক্রপ পাসপোর্ট' : 'Bengali Audio Advisory & Digital Crop Passport'}</h2>
      </div>

      <p className="card-desc">
        {language === 'bn'
          ? 'মাঠের ডিজিটাল স্বাস্থ্য সনদ: কৃষি সম্প্রসারণ অধিদপ্তর (DAE), ব্যাংক ঋণ এবং পাইকারি ক্রেতাদের কাছে ফসলের সঠিক মান ও রোগমুক্ত অবস্থা প্রমাণে এই ভেরিফাইড সনদ ব্যবহৃত হয়।'
          : 'Official Field Health Certificate: Verified field record for DAE, bank credit, and wholesale grain procurement.'}
      </p>

      {/* Audio Briefing Player Widget */}
      <div className="audio-player-widget">
        <button 
          className={`btn ${isPlayingAudio ? 'btn-danger' : 'btn-success'}`}
          onClick={playBengaliAudio}
          disabled={isGeneratingAudio}
        >
          {isGeneratingAudio ? (
            <Volume2 className="spin" size={20} />
          ) : (
            <Volume2 size={20} />
          )}
          <span>
            {isGeneratingAudio 
              ? (language === 'bn' ? 'অডিও তৈরি হচ্ছে...' : 'Generating Voice...')
              : isPlayingAudio 
                ? (language === 'bn' ? 'অডিও থামান (Stop Voice)' : 'Stop Audio') 
                : (language === 'bn' ? 'বাংলা ভয়েস ব্রিফিং শুনুন (Listen Bengali Audio)' : 'Play Spoken Bengali Audio')}
          </span>
        </button>

        <div className="action-row">
          <button className="btn btn-outline" onClick={downloadPDF}>
            <Download size={18} />
            <span>{language === 'bn' ? 'পাসপোর্ট PDF ডাউনলোড' : 'Download Passport PDF'}</span>
          </button>
          <button className="btn btn-whatsapp" onClick={shareViaWhatsApp}>
            <Share2 size={18} />
            <span>WhatsApp Share</span>
          </button>
        </div>
      </div>

      {/* Printable Digital Crop Passport Card Target */}
      <div id="field-health-card" className="crop-passport-card mt-4">
        <div className="passport-header">
          <div className="passport-brand">
            <FileText size={24} color="#059669" />
            <div>
              <h3>অঙ্কুর (Onkur) Digital Crop Passport (ফিল্ড হেলথ কার্ড)</h3>
              <p className="text-xs">Smart Agricultural Field Intelligence Document</p>
            </div>
          </div>
          <div className="passport-qr-wrapper">
            <img 
              src={`https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=${encodeURIComponent(`AgroAI-Report-${activeDiagnosis.name}-${activeDiagnosis.severity}`)}`} 
              alt="Scan Report QR Code" 
              className="passport-qr-code" 
            />
            <span className="passport-id">ID: #AGRO-{Math.floor(100000 + Math.random() * 900000)}</span>
          </div>
        </div>

        <div className="passport-grid mt-3">
          <div className="p-item">
            <span className="p-label">FARMER / LOCATION</span>
            <span className="p-val">{farmerLocation}</span>
          </div>

          <div className="p-item">
            <span className="p-label">DIAGNOSED PATHOGEN & ORGAN</span>
            <span className={`p-val ${activeDiagnosis.isHealthy ? 'success' : 'danger'}`}>{activeDiagnosis.name} {activeDiagnosis.plantPart ? `[${activeDiagnosis.plantPart}]` : ''}</span>
          </div>

          <div className="p-item">
            <span className="p-label">DAMAGE SEVERITY</span>
            <span className={`p-val ${activeDiagnosis.isHealthy ? 'success' : 'warning'}`}>{activeDiagnosis.severity} ({activeDiagnosis.damagePercentage}% Surface Area)</span>
          </div>

          <div className="p-item">
            <span className="p-label">PRE-HARVEST INTERVAL</span>
            <span className="p-val success">{activeDiagnosis.isHealthy ? 'Not applicable (no spray needed)' : `${activeDiagnosis.phiDays} Days Mandatory PHI`}</span>
          </div>
        </div>

        {activeDiagnosis?.annotated_image && (
          <div className="passport-image-preview mt-3" style={{ textAlign: 'center' }}>
            <img 
              src={activeDiagnosis.annotated_image} 
              alt="Lesion Bounding Overlays" 
              style={{ maxHeight: '160px', borderRadius: '8px', border: '1px solid #10B981', display: 'inline-block' }} 
            />
            <p className="text-xs text-gray mt-1">OpenCV Physical Lesion Bounding Overlay</p>
          </div>
        )}

        <div className="passport-box mt-3">
          <h5>{activeDiagnosis.isHealthy ? 'PREVENTIVE CARE' : 'DOSAGE & WEATHER SPRAY SCHEDULE'}</h5>
          <p className="text-sm" style={{ whiteSpace: 'pre-line' }}>{activeDiagnosis.isHealthy ? activeDiagnosis.organicRemedy : activeDiagnosis.chemicalRemedy}</p>
          <p className={`text-xs mt-1 ${activeDiagnosis.isHealthy ? 'text-emerald' : 'text-danger'}`}>{activeDiagnosis.isHealthy ? '✅' : '⚠️'} {activeDiagnosis.sprayAdvice}</p>
        </div>

        <div className="passport-footer mt-3">
          <span>Official AI Field Diagnostic Certificate</span>
          <span>Verified by অঙ্কুর (Onkur) System</span>
        </div>
      </div>
    </div>
  );
}
