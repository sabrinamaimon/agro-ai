import React, { useState, useEffect } from 'react';
import { 
  Upload, AlertTriangle, ShieldCheck, CheckCircle2, Image as ImageIcon, 
  RefreshCw, ArrowRight, Eye, Trash2, Search, SlidersHorizontal, 
  Leaf, FlaskConical, CloudRain, AlertCircle, WifiOff, Download, Loader2
} from 'lucide-react';
import { diagnoseCropImage } from '../services/api';
import { diagnoseOffline, offlineReady, prepareOffline } from '../services/offlineScan';
import CropCategoryDropdown from './CropCategoryDropdown';
import CropSearchDropdown from './CropSearchDropdown';
import PlantPartDropdown from './PlantPartDropdown';
import { BANGLADESH_CROPS, CROP_CATEGORIES } from '../data/bangladeshCrops';
import MedicinePriceReport from './MedicinePriceReport';

const POPULAR_CROPS = [
  { id: 'rice', nameBn: 'ধান', nameEn: 'Rice (ধান)', category: 'cereal', icon: '🌾' },
  { id: 'potato', nameBn: 'আলু', nameEn: 'Potato (আলু)', category: 'vegetable', icon: '🥔' },
  { id: 'tomato', nameBn: 'টমেটো', nameEn: 'Tomato (টমেটো)', category: 'vegetable', icon: '🍅' },
  { id: 'brinjal', nameBn: 'বেগুন', nameEn: 'Brinjal (বেগুন)', category: 'vegetable', icon: '🍆' },
  { id: 'chilli', nameBn: 'মরিচ', nameEn: 'Chilli (মরিচ)', category: 'vegetable', icon: '🌶️' },
  { id: 'mango', nameBn: 'আম', nameEn: 'Mango (আম)', category: 'fruit', icon: '🥭' }
];

export default function LeafScanner({ language, intakeCrop, intakeUnion, onDiagnosisComplete }) {
  // Enforced flow states:
  // Step 1: Upload photo first
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageFileName, setImageFileName] = useState('');
  const [imageFileSize, setImageFileSize] = useState('');

  // Step 2: Crop Category (Cereals, Vegetables, Spices, Fruits, Betel, Oilseeds & Pulses, Cash & Plantation)
  const [selectedCategory, setSelectedCategory] = useState(null);

  // Step 3: Target Crop (Filtered strictly by selectedCategory)
  const [selectedCrop, setSelectedCrop] = useState(null);

  // Step 4: Plant Part / Organ (Leaf, Fruit, Stem, Root, Auto)
  const [selectedPart, setSelectedPart] = useState('leaf');

  // Diagnostics & Status
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [diagnosisResult, setDiagnosisResult] = useState(null);
  // Offline scanning: true once the models and result cards are saved on the phone
  const [offlineOk, setOfflineOk] = useState(false);
  const [downloadingOffline, setDownloadingOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = () => offlineReady().then((ok) => alive && setOfflineOk(ok)).catch(() => {});
    check();
    window.addEventListener('onkur-offline-ready', check);   // main.jsx saves the files in the background
    return () => { alive = false; window.removeEventListener('onkur-offline-ready', check); };
  }, []);

  // Sync if intakeCrop changes from Voice Intake (Task 1)
  useEffect(() => {
    if (intakeCrop && !selectedCrop) {
      const lower = intakeCrop.toLowerCase().trim();
      const matched = BANGLADESH_CROPS.find(c => 
        c.id === lower || 
        c.nameBn === intakeCrop || 
        c.nameEn.toLowerCase() === lower ||
        lower.includes(c.id) ||
        lower.includes(c.nameBn)
      );
      if (matched) {
        setSelectedCategory(matched.category);
        setSelectedCrop(`${matched.nameEn} (${matched.nameBn})`);
      }
    }
  }, [intakeCrop]);

  // Handle Category Change -> Reset crop and diagnosis
  const handleCategoryChange = (catId) => {
    setSelectedCategory(catId);
    setSelectedCrop(null); // Reset crop when category changes
    setDiagnosisResult(null);
  };

  const toBengaliDigits = (num) => {
    if (num === null || num === undefined) return '';
    const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return num.toString().replace(/\d/g, (d) => bengaliDigits[parseInt(d, 10)]);
  };

  // Handle Photo Selection (Does NOT auto-run analysis)
  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setErrorMessage(null);
    setSelectedImage(file);
    setImageFileName(file.name);
    setImageFileSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
    setPreviewUrl(URL.createObjectURL(file));
  };

  // Remove uploaded image
  const handleClearImage = (e) => {
    e.stopPropagation();
    setSelectedImage(null);
    setPreviewUrl(null);
    setImageFileName('');
    setImageFileSize('');
    setDiagnosisResult(null);
  };

  // Streamlined 1-Click Validation: Photo is the only strict requirement!
  // A photo and the crop are both needed: the crop decides which diseases can be named
  const isFormValid = Boolean(previewUrl && selectedCrop);

  // Quick 1-click crop select helper
  const handleQuickCropSelect = (popCrop) => {
    setSelectedCategory(popCrop.category);
    setSelectedCrop(popCrop.nameEn);
    setDiagnosisResult(null);
  };

  // Run Diagnosis when user clicks the active search button
  const handleRunSearch = async () => {
    if (!isFormValid || loading) return;

    setLoading(true);
    setErrorMessage(null);
    try {
      const unionParam = intakeUnion || 'বাংলাদেশ';
      const effectiveCrop = selectedCrop;
      const effectivePart = selectedPart || 'auto';

      // Online: the server (our models + vision AI + weather). No internet, or the server cannot be
      // reached: our models run on the phone instead, for the crops and parts they cover.
      let result = null;
      const offline = async () => {
        const r = await diagnoseOffline(selectedImage, effectiveCrop, effectivePart, language).catch((e) => {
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
      if (!navigator.onLine) {
        result = await offline();
      } else {
        try {
          result = await diagnoseCropImage(
            selectedImage, 
            null, 
            effectiveCrop, 
            unionParam, 
            language, 
            effectivePart
          );
        } catch (err) {
          if (err.response) throw err;      // the server answered with an error: not a connection problem
          result = await offline();
        }
      }
      setDiagnosisResult(result);
      if (onDiagnosisComplete) onDiagnosisComplete(result);
    } catch (err) {
      console.error('Diagnosis failed:', err);
      setErrorMessage(err.offlineUnsupported
        ? (language === 'bn'
          ? 'ইন্টারনেট সংযোগ নেই। ইন্টারনেট ছাড়া শুধু অঙ্কুরের মডেলের ফসলগুলোর রোগ নির্ণয় করা যায়, আর তার জন্য আগে একবার ইন্টারনেটসহ সাইটটি খুলে রাখতে হয়। ইন্টারনেট পেলে আবার চেষ্টা করুন।'
          : 'No internet connection. Without internet only the crops in ONKUR\'s own models can be diagnosed, and the site must have been opened once with internet first. Please try again when you are online.')
        : (language === 'bn' 
          ? 'রোগ বিশ্লেষণে সমস্যা হয়েছে। দয়া করে সার্ভার কানেকশন চেক করে পুনরায় চেষ্টা করুন।' 
          : 'Diagnosis failed. Please check connection and retry.'));
    } finally {
      setLoading(false);
    }
  };

  const getSeverityBadge = (severity) => {
    const s = severity?.toLowerCase();
    if (s === 'healthy') {
      return { class: 'severity-healthy', labelBn: 'সুস্থ (Healthy)', labelEn: 'Healthy' };
    } else if (s === 'mild') {
      return { class: 'severity-mild', labelBn: 'হালকা (Mild)', labelEn: 'Mild' };
    } else if (s === 'moderate') {
      return { class: 'severity-moderate', labelBn: 'মাঝারি (Moderate)', labelEn: 'Moderate' };
    } else if (s === 'severe') {
      return { class: 'severity-severe', labelBn: 'তীব্র (Severe)', labelEn: 'Severe' };
    } else {
      return { class: 'severity-critical', labelBn: 'মারাত্মক (Critical)', labelEn: 'Critical' };
    }
  };

  return (
    <div className="card task-card scanner-premium-card">
      {/* Production-Grade Clean Header */}
      <div className="card-header border-b pb-3">
        <h2>{language === 'bn' ? 'ফসলের রোগ নির্ণয়' : 'Crop Disease Diagnosis'}</h2>
        <p className="card-desc">
          {language === 'bn' 
            ? 'আক্রান্ত উদ্ভিদাংশের ছবি ও বিবরণ প্রদান করে সঠিক রোগ ও বিজ্ঞানসম্মত প্রতিকার জানুন' 
            : 'Upload affected plant photo and specify crop details for accurate disease diagnosis and treatment plan'}
        </p>
      </div>

      {/* Main Sequential Workflow Container */}
      <div className="scanner-workflow-flow mt-4">

        {/* STEP 1: Upload Photo First */}
        <div className="workflow-step-box">
          <div className="step-header">
            <div className={`step-circle ${previewUrl ? 'completed' : 'active'}`}>
              {previewUrl ? <CheckCircle2 size={16} /> : (language === 'bn' ? '১' : '1')}
            </div>
            <div className="step-title-group">
              <h3 className="step-heading">
                {language === 'bn' ? '১ম ধাপ: আক্রান্ত উদ্ভিদাংশের ছবি আপলোড করুন' : 'Step 1: Upload Plant Photo'}
              </h3>
              <span className="step-subheading">
                {language === 'bn' 
                  ? 'রোগাক্রান্ত পাতা, ফল, কাণ্ড বা পুরো গাছের একটি স্পষ্ট ছবি দিন' 
                  : 'Take or upload a clear photo of the infected leaf, fruit, stem, or root'}
              </span>
            </div>
          </div>

          <div className="step-content">
            <div className="upload-dropzone-wrapper">
              <input 
                type="file" 
                accept="image/*" 
                id="crop-photo-upload" 
                onChange={handleImageSelect}
                style={{ display: 'none' }}
              />

              {!previewUrl ? (
                <label htmlFor="crop-photo-upload" className="dropzone-label">
                  <div className="dropzone-inner">
                    <div className="dropzone-icon-circle">
                      <Upload size={26} className="text-emerald" />
                    </div>
                    <h4 className="dropzone-title">
                      {language === 'bn' ? 'ছবি আপলোড করতে ক্লিক করুন বা ফাইল টেনে আনুন' : 'Click to browse or drag & drop plant photo'}
                    </h4>
                    <span className="dropzone-hint">
                      {language === 'bn' 
                        ? 'সাপোর্টেড ফরম্যাট: JPG, PNG, WEBP (সর্বোচ্চ ১০ মেগাবাইট)' 
                        : 'Supported formats: JPG, PNG, WEBP (Max 10MB)'}
                    </span>
                  </div>
                </label>
              ) : (
                <div className="upload-preview-card">
                  <div className="preview-img-container">
                    <img 
                      src={diagnosisResult?.annotated_image || previewUrl} 
                      alt="Crop specimen" 
                      className="preview-img" 
                    />
                    {diagnosisResult?.annotated_image && (
                      <span className="cv-overlay-pill">
                        <Eye size={14} />
                        <span>{language === 'bn' ? 'ক্ষত চিহ্নিত বাউন্ডিং বক্স' : 'Lesion Overlays'}</span>
                      </span>
                    )}
                  </div>
                  <div className="preview-meta">
                    <div className="meta-left">
                      <strong className="meta-filename">{imageFileName || 'uploaded_specimen.jpg'}</strong>
                      <span className="meta-filesize">{imageFileSize || 'Image Ready'}</span>
                      <span className="meta-status-badge">
                        <CheckCircle2 size={14} />
                        <span>{language === 'bn' ? 'ছবি প্রস্তুত' : 'Image Loaded'}</span>
                      </span>
                    </div>
                    <div className="meta-actions">
                      <label htmlFor="crop-photo-upload" className="btn-action-outline">
                        <RefreshCw size={14} />
                        <span>{language === 'bn' ? 'পরিবর্তন' : 'Change'}</span>
                      </label>
                      <button 
                        type="button" 
                        className="btn-action-danger" 
                        onClick={handleClearImage}
                        title={language === 'bn' ? 'ছবি মুছুন' : 'Remove Image'}
                      >
                        <Trash2 size={14} />
                        <span>{language === 'bn' ? 'মুছুন' : 'Remove'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* How to take a photo the model reads well (it learned from close-ups of single leaves) */}
            <ul className="photo-tips mt-2">
              {(language === 'bn'
                ? ['একটা আক্রান্ত পাতা কাছ থেকে তুলুন, পাতাটা যেন ছবির বেশিরভাগ জুড়ে থাকে',
                   'দিনের আলোতে তুলুন, ছায়া বা ফ্ল্যাশ এড়িয়ে চলুন',
                   'দাগ বা ক্ষত যেন স্পষ্ট দেখা যায়, ছবি ঝাপসা না হয়']
                : ['Photograph one infected leaf up close so it fills most of the frame',
                   'Use daylight; avoid deep shade and flash',
                   'Keep the spots in focus; avoid blurry photos']
              ).map((tip) => <li key={tip}>{tip}</li>)}
            </ul>

            {/* Quick 1-Click Popular Crop Selection */}
            <div className="quick-crops-bar mt-3">
              <span className="text-xs text-gray font-serif-bn font-bold block mb-1">
                {language === 'bn' ? 'জনপ্রিয় ফসল (১-ক্লিক নির্বাচন):' : 'Popular Crops (1-Click Select):'}
              </span>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {POPULAR_CROPS.map((pop) => {
                  const isSelected = selectedCrop && selectedCrop.toLowerCase().includes(pop.id);
                  return (
                    <button
                      key={pop.id}
                      type="button"
                      onClick={() => handleQuickCropSelect(pop)}
                      style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '6px',
                        border: isSelected ? '1.5px solid #059669' : '1px solid #E2E8F0',
                        background: isSelected ? '#ECFDF5' : '#FFFFFF',
                        color: isSelected ? '#065F46' : '#334155',
                        fontWeight: isSelected ? 600 : 500,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <span>{pop.icon}</span>
                      <span>{language === 'bn' ? pop.nameBn : pop.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* STEP 2 & 3: Crop Category & Target Crop (Side-by-Side Grid) */}
        <div className="grid-2 step-grid-row mt-3">
          {/* STEP 2: Crop Category */}
          <div className="workflow-step-box">
            <div className="step-header">
              <div className={`step-circle ${selectedCategory ? 'completed' : previewUrl ? 'active' : 'pending'}`}>
                {selectedCategory ? <CheckCircle2 size={16} /> : (language === 'bn' ? '২' : '2')}
              </div>
              <div className="step-title-group">
                <h3 className="step-heading">
                  {language === 'bn' ? '২য় ধাপ: ফসলের ধরন' : 'Step 2: Crop Category'}
                </h3>
                <span className="step-subheading">
                  {language === 'bn' 
                    ? 'শস্য, সবজি, মসলা, ফল, পান, তেলবীজ ইত্যাদি' 
                    : 'Select category to filter crops'}
                </span>
              </div>
            </div>

            <div className="step-content compact">
              <CropCategoryDropdown 
                language={language}
                selectedCategory={selectedCategory}
                onSelectCategory={handleCategoryChange}
              />
            </div>
          </div>

          {/* STEP 3: Specific Crop */}
          <div className="workflow-step-box">
            <div className="step-header">
              <div className={`step-circle ${selectedCrop ? 'completed' : selectedCategory ? 'active' : 'pending'}`}>
                {selectedCrop ? <CheckCircle2 size={16} /> : (language === 'bn' ? '৩' : '3')}
              </div>
              <div className="step-title-group">
                <h3 className="step-heading">
                  {language === 'bn' ? '৩য় ধাপ: ফসল নির্বাচন' : 'Step 3: Select Crop'}
                </h3>
                <span className="step-subheading">
                  {language === 'bn' 
                    ? (selectedCategory ? 'নির্বাচিত ক্যাটাগরির অন্তর্ভুক্ত ফসল' : 'আগে ২য় ধাপে ধরন নির্বাচন করুন')
                    : 'Choose your specific crop'}
                </span>
              </div>
            </div>

            <div className="step-content compact">
              <CropSearchDropdown 
                language={language}
                selectedCategory={selectedCategory}
                selectedCrop={selectedCrop}
                onSelectCrop={(cropFormatted) => {
                  setSelectedCrop(cropFormatted);
                  setDiagnosisResult(null);
                }}
              />
            </div>
          </div>
        </div>

        {/* STEP 4: Select Plant Part / Organ (With explicit accuracy instruction) */}
        <div className="workflow-step-box mt-3">
          <div className="step-header">
            <div className={`step-circle ${selectedPart ? 'completed' : selectedCrop ? 'active' : 'pending'}`}>
              {selectedPart ? <CheckCircle2 size={16} /> : (language === 'bn' ? '৪' : '4')}
            </div>
            <div className="step-title-group">
              <h3 className="step-heading">
                {language === 'bn' 
                  ? '৪র্থ ধাপ: আক্রান্ত উদ্ভিদাংশ বা অঙ্গ নির্বাচন করুন (নিখুঁত ফলাফলের জন্য অবশ্যই সঠিক অঙ্গ নির্বাচন করুন)' 
                  : 'Step 4: Select Infected Plant Part (Select accurately for precision diagnosis)'}
              </h3>
              <span className="step-subheading">
                {language === 'bn' 
                  ? 'ছবিটি উদ্ভিদের কোন অংশের? পাতা, ফল, কাণ্ড নাকি শেকড়' 
                  : 'Which plant part is photographed? Leaf, fruit, stem, or root'}
              </span>
            </div>
          </div>

          <div className="step-content">
            <PlantPartDropdown 
              language={language}
              selectedPart={selectedPart}
              onSelectPart={(partId) => {
                setSelectedPart(partId);
                setDiagnosisResult(null); // Reset old diagnosis if part changes
              }}
            />
          </div>
        </div>

        {/* STEP 5: Trigger Search & Analyze Button */}
        <div className="workflow-action-box mt-4">
          <button
            type="button"
            className={`btn-diagnose-action ${isFormValid && !loading ? 'active' : 'disabled'}`}
            disabled={!isFormValid || loading}
            onClick={handleRunSearch}
          >
            {loading ? (
              <>
                <RefreshCw size={20} className="spin" />
                <span>{language === 'bn' ? 'রোগতত্ত্ব বিশ্লেষণ ও যাচাইকরণ চলছে...' : 'Analyzing Pathology...'}</span>
              </>
            ) : (
              <>
                <Search size={20} />
                <span>
                  {language === 'bn' 
                    ? 'রোগ অনুসন্ধান করুন' 
                    : 'Diagnose Crop Pathology'}
                </span>
                <ArrowRight size={18} />
              </>
            )}
          </button>

          {offlineOk ? (
            <div className="offline-ready-pill mt-2">
              <WifiOff size={14} />
              <span>
                {language === 'bn'
                  ? 'ইন্টারনেট ছাড়াও কাজ করবে: অঙ্কুরের মডেলের ফসলগুলোর রোগ ফোনেই নির্ণয় হবে'
                  : 'Works without internet too: crops in ONKUR\'s models are diagnosed on the phone'}
              </span>
            </div>
          ) : (
            <button
              type="button"
              className="offline-ready-pill offline-download-pill mt-2"
              disabled={downloadingOffline}
              onClick={async () => {
                setDownloadingOffline(true);
                try {
                  const ok = await prepareOffline({ force: true });
                  if (ok) {
                    setOfflineOk(true);
                    window.dispatchEvent(new Event('onkur-offline-ready'));
                  }
                } catch {
                  setErrorMessage(
                    language === 'bn'
                      ? 'অফলাইন মডেল ডাউনলোড ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
                      : 'Offline download failed. Please check your internet connection.'
                  );
                } finally {
                  setDownloadingOffline(false);
                }
              }}
            >
              {downloadingOffline ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
              <span>
                {downloadingOffline
                  ? (language === 'bn' ? 'অফলাইন মডেল ডাউনলোড হচ্ছে...' : 'Downloading offline models...')
                  : (language === 'bn'
                      ? 'ইন্টারনেট ছাড়া পরবর্তীতে রোগ নির্ণয় করতে চাইলে ডাউনলোড করুন'
                      : 'Download for offline crop diagnosis later without internet')}
              </span>
            </button>
          )}

          {/* Helper / Validation Guidance */}
          {!isFormValid && (
            <div className="action-guidance-pill mt-2">
              <AlertTriangle size={15} />
              <span>
                {!previewUrl
                  ? (language === 'bn'
                    ? 'রোগ বিশ্লেষণ শুরু করতে প্রথমে আক্রান্ত পাতা বা গাছের একটি ছবি দিন'
                    : 'Please upload a plant photo in Step 1 to diagnose')
                  : (language === 'bn'
                    ? 'কোন ফসলের ছবি তা বেছে নিন — ফসল জানা থাকলে রোগ নির্ণয় অনেক বেশি নির্ভুল হয়'
                    : 'Choose which crop this is — knowing the crop makes the diagnosis far more accurate')}
              </span>
            </div>
          )}
        </div>

      </div>

      {/* Error Notification */}
      {errorMessage && (
        <div className="alert-strip warning mt-4">
          <AlertTriangle size={18} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* STEP 6: Verified Diagnostic Result Card */}
      {diagnosisResult && !loading && (
        <div className="result-box premium-result-card mt-4 animate-fade-in">
          <div className="result-top-bar">
            <div className="result-top-left">
              <span className="result-badge-pill">
                <CheckCircle2 size={15} />
                <span>{language === 'bn' ? 'এআই রোগ বিশ্লেষণ ফলাফল' : 'AI Diagnostic Result'}</span>
              </span>
              <h3 className="result-title mt-1">
                {diagnosisResult.name}
              </h3>
              <span className="result-scientific-name">
                {diagnosisResult.pathogen}
              </span>
            </div>

            <div className="result-top-right">
              {diagnosisResult.severity && (() => {
                const b = getSeverityBadge(diagnosisResult.severity);
                return (
                  <span className={`badge-severity-pill ${b.class}`}>
                    {language === 'bn' ? b.labelBn : b.labelEn}
                  </span>
                );
              })()}
            </div>
          </div>

          {diagnosisResult.diagnosedBy && diagnosisResult.diagnosedBy.startsWith('onkur-leaf-model') && (
            <div className="model-badge mt-3">
              <CheckCircle2 size={16} />
              <span>
                {language === 'bn'
                  ? `অঙ্কুরের নিজস্ব মডেলে শনাক্ত (বাংলাদেশের মাঠের ছবিতে প্রশিক্ষিত)${diagnosisResult.modelConfidence != null ? ` · নিশ্চয়তা ${toBengaliDigits(Math.round(diagnosisResult.modelConfidence * 100))}%` : ''}`
                  : `Identified by ONKUR's own model (trained on Bangladeshi field photos)${diagnosisResult.modelConfidence != null ? ` · confidence ${Math.round(diagnosisResult.modelConfidence * 100)}%` : ''}`}
              </span>
            </div>
          )}

          {diagnosisResult.offline && (
            <div className="offline-banner mt-3">
              <WifiOff size={18} />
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

          {diagnosisResult.inDatabase === false && (
            <div className="unlisted-banner mt-3">
              <AlertTriangle size={18} />
              <span>
                {diagnosisResult.careOnly
                  ? (language === 'bn'
                    ? 'এই সমস্যায় রাসায়নিক স্প্রে কাজ করে না বা দরকার নেই। নিচের পরিচর্যাগুলো মেনে চলুন; সন্দেহ হলে উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                    : 'A chemical spray does not help with this problem. Follow the care steps below; if unsure, ask your local agriculture officer.')
                  : diagnosisResult.diagnosedBy && diagnosisResult.diagnosedBy.startsWith('onkur-leaf-model')
                  ? (language === 'bn'
                    ? 'এই রোগের জন্য যাচাই করা নির্দিষ্ট ওষুধ এখনো আমাদের তালিকায় যোগ হয়নি, তাই এই ধরনের রোগের সাধারণ পরামর্শ দেওয়া হলো। স্প্রে করার আগে উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                    : 'A verified disease-specific medicine for this disease is not in our list yet, so guidance for this type of problem is shown. Ask your local agriculture officer before spraying.')
                  : (language === 'bn'
                    ? 'এই রোগটি আমাদের যাচাই করা রোগ-তালিকায় নেই। এআই ছবি দেখে নাম শনাক্ত করেছে, তাই নির্দিষ্ট ওষুধের বদলে সাধারণ পরামর্শ দেওয়া হলো। স্প্রে করার আগে উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                    : 'This disease is not in our verified list. The AI named it from the photo, so general guidance is shown instead of a disease-specific medicine. Ask your local agriculture officer before spraying.')}
              </span>
            </div>
          )}

          <div className="grid-2 mt-4">
            <div className="data-item">
              <span className="data-label">{language === 'bn' ? 'শনাক্তকৃত ফসল' : 'Diagnosed Crop'}</span>
              <span className="data-value font-bold">{diagnosisResult.cropType}</span>
            </div>

            <div className="data-item">
              <span className="data-label">{language === 'bn' ? 'আক্রান্ত উদ্ভিদাংশ' : 'Infected Organ'}</span>
              <span className="data-value highlight font-bold">
                {diagnosisResult.plantPart || (language === 'bn' ? 'পাতা (Leaf)' : 'Leaf')}
              </span>
            </div>

            {diagnosisResult.damagePercentage != null && (<>
            <div className="data-item">
              <span className="data-label">{language === 'bn' ? 'শারীরিক ক্ষতির মাত্রা (Surface Damage)' : 'Surface Area Damage'}</span>
              <span className={`data-value ${diagnosisResult.isHealthy ? 'success' : 'danger'} font-bold`}>
                {diagnosisResult.damagePercentage}% {language === 'bn' ? 'ক্ষেত্রফল আক্রান্ত' : 'Surface Area'}
              </span>
            </div>

            <div className="data-item">
              <span className="data-label">{language === 'bn' ? 'চিহ্নিত ক্ষত গুচ্ছ (Lesion Spots)' : 'Pinpointed Lesions'}</span>
              <span className="data-value">
                {language === 'bn' 
                  ? `${diagnosisResult.bounding_boxes?.length || 0} টি ক্লাস্টার` 
                  : `${diagnosisResult.bounding_boxes?.length || 0} Clusters`}
              </span>
            </div>
            </>)}

            {!diagnosisResult.isHealthy && diagnosisResult.visibleSymptoms && (
              <div className="data-item full-width">
                <span className="data-label">{language === 'bn' ? 'ছবিতে দেখা লক্ষণ' : 'Seen in Photo'}</span>
                <p className="text-sm mt-1 text-gray-800">{diagnosisResult.visibleSymptoms}</p>
              </div>
            )}

            {diagnosisResult.description && (
              <div className="data-item full-width">
                <span className="data-label">
                  {diagnosisResult.isHealthy
                    ? (language === 'bn' ? 'পরীক্ষার ফলাফল' : 'Inspection Result')
                    : (language === 'bn' ? 'রোগের লক্ষণ ও বিবরণ' : 'Clinical Symptoms & Description')}
                </span>
                <p className="text-sm mt-1 leading-relaxed text-gray-800">
                  {diagnosisResult.description}
                </p>
              </div>
            )}

            {diagnosisResult.root_cause && (
              <div className="data-item full-width">
                <span className="data-label">
                  {diagnosisResult.isHealthy
                    ? (language === 'bn' ? 'আবহাওয়াজনিত রোগের ঝুঁকি' : 'Weather Disease Risk')
                    : (language === 'bn' ? 'আবহাওয়া প্রভাব ও সংক্রমণের কারণ' : 'Climate Trigger & Root Cause')}
                </span>
                <p className="text-sm mt-1 leading-relaxed text-gray-800">
                  {diagnosisResult.root_cause}
                </p>
              </div>
            )}
          </div>

          {/* Actionable Remedies Grid */}
          {(diagnosisResult.organicRemedy || diagnosisResult.chemicalRemedy) && (
            <div className="grid-2 mt-4 font-serif-bn">
              {diagnosisResult.organicRemedy && (
                <div className="remedy-card organic p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <div className="remedy-title flex items-center gap-2 text-emerald-900 font-bold mb-2">
                    <Leaf size={18} className="text-emerald-600" />
                    <span className="text-base font-bold">
                      {diagnosisResult.isHealthy
                        ? (language === 'bn' ? 'রোগ প্রতিরোধে পরিচর্যা' : 'Preventive Care')
                        : (language === 'bn' ? 'জৈব ও প্রাকৃতিক প্রতিকার' : 'Organic Control')}
                    </span>
                  </div>
                  <p className="text-sm text-gray-800 whitespace-pre-line leading-relaxed font-medium">
                    {diagnosisResult.organicRemedy}
                  </p>
                </div>
              )}

              {diagnosisResult.chemicalRemedy && (
                <div className="remedy-card chemical p-3.5 rounded-xl border border-blue-200 bg-blue-50/50">
                  <div className="remedy-title flex items-center justify-between text-blue-900 font-bold mb-2.5">
                    <div className="flex items-center gap-2">
                      <FlaskConical size={18} className="text-blue-600" />
                      <span className="text-base font-bold">
                        {diagnosisResult.inDatabase === false
                          ? (language === 'bn' ? 'সাধারণ রাসায়নিক পরামর্শ' : 'General Chemical Guidance')
                          : (language === 'bn' ? 'অনুমোদিত রাসায়নিক ও ছত্রাকনাশক' : 'Chemical Control')}
                      </span>
                    </div>
                    {diagnosisResult.phiDays > 0 && (
                      <span className="text-xs px-2.5 py-0.5 rounded font-semibold bg-blue-100 text-blue-900 border border-blue-300">
                        {language === 'bn' ? `নিরাপদ বিরতি (PHI): ${toBengaliDigits(diagnosisResult.phiDays)} দিন` : `PHI: ${diagnosisResult.phiDays} Days`}
                      </span>
                    )}
                  </div>

                  {diagnosisResult.commercialMedicines && diagnosisResult.commercialMedicines.length > 0 ? (
                    <div className="space-y-3">
                      {diagnosisResult.commercialMedicines.map((med, idx) => (
                        <div 
                          key={idx} 
                          className={`p-3 rounded-lg border ${med.is_recommended ? 'bg-white border-blue-300 shadow-sm' : 'bg-slate-50 border-slate-200'}`}
                        >
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div>
                              <div className="text-base font-bold text-gray-950">
                                {med.brand_name}
                                <span className="text-xs font-normal text-gray-600 ml-1.5">
                                  ({med.company})
                                </span>
                              </div>
                              <div className="text-xs text-gray-700 mt-0.5">
                                <span className="font-semibold text-slate-800">{language === 'bn' ? 'সক্রিয় উপাদান: ' : 'Active: '}</span>
                                <span>{med.generic_name}</span>
                              </div>
                            </div>
                            <span 
                              className={`text-xs px-2.5 py-0.5 rounded font-bold whitespace-nowrap ${
                                med.is_recommended 
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300' 
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {language === 'bn' 
                                ? (med.badge_bn || (med.is_recommended ? 'গোল্ড স্ট্যান্ডার্ড' : 'বিকল্প ব্র্যান্ড')) 
                                : (med.badge_en || (med.is_recommended ? 'Gold Standard' : 'Alternative'))}
                            </span>
                          </div>

                          <div className="mt-2 pt-2 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap text-xs">
                            <div className="text-gray-900 font-medium text-xs leading-relaxed">
                              <span className="text-blue-800 font-bold">{language === 'bn' ? 'প্রয়োগ মাত্রা: ' : 'Dose: '}</span>
                              <span>{language === 'bn' ? med.dosage_bn : (med.dosage_en || med.dosage_bn)}</span>
                            </div>
                            {med.approx_price_bdt && (
                              <div className="font-bold text-xs text-blue-900 bg-blue-100 px-2.5 py-1 rounded">
                                {language === 'bn' 
                                  ? `খুচরা বাজারদর: ৳${toBengaliDigits(med.approx_price_bdt)} টাকা` 
                                  : `Retail: ৳${med.approx_price_bdt}`} {med.pack_size ? `(${med.pack_size})` : ''}
                              </div>
                            )}
                          </div>
                          {diagnosisResult.inDatabase !== false && !diagnosisResult.offline && (
                            <MedicinePriceReport med={med} language={language} district={intakeUnion} />
                          )}
                        </div>
                      ))}
                      {diagnosisResult.labelCheck && (
                        <div className="label-check-note">
                          <AlertTriangle size={15} />
                          <span>
                            {diagnosisResult.labelNote || (language === 'bn'
                              ? 'ওষুধগুলো এই রোগে কার্যকর সক্রিয় উপাদান দেখে বাছাই করা। কেনার ও স্প্রে করার আগে প্যাকেটের গায়ে আপনার ফসলের নাম ও মাত্রা মিলিয়ে নিন, সন্দেহ হলে উপসহকারী কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।'
                              : 'These medicines were chosen by the active ingredient that works on this disease. Before buying and spraying, check that the pack label lists your crop and its dose; if unsure, ask your local agriculture officer.')}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-gray-900 font-medium whitespace-pre-line leading-relaxed space-y-2">
                      {diagnosisResult.chemicalRemedy}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {diagnosisResult.sprayAdvice && (
            <div className="spray-advice-strip mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2">
              <CloudRain size={18} className="text-amber-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs text-amber-900 leading-relaxed">
                <strong>{language === 'bn' ? 'স্প্রে করার সময়সূচী ও সতর্কতা: ' : 'Spray Advisory: '}</strong>
                <span>{diagnosisResult.sprayAdvice}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
