import { useState, useEffect, useCallback, useRef } from 'react';
import { Navigation, MapPin, X, AlertCircle, CheckCircle2, RefreshCw, ShieldCheck, Info } from 'lucide-react';
import { fetchWeatherAdvisory } from '../services/api';
import { findNearestDistrict } from '../data/bangladeshDistricts';

const AGRICULTURAL_HUBS = [
  { nameBn: 'বগুড়া সদর', nameEn: 'Bogura Sadar', descBn: 'শস্য অঞ্চল', descEn: 'Grain Hub', lat: 24.8465, lon: 89.3777 },
  { nameBn: 'রংপুর সদর', nameEn: 'Rangpur Sadar', descBn: 'আলু হাব', descEn: 'Potato Hub', lat: 25.7439, lon: 89.2752 },
  { nameBn: 'দিনাজপুর সদর', nameEn: 'Dinajpur Sadar', descBn: 'ধান ও লিচু', descEn: 'Paddy & Litchi', lat: 25.6279, lon: 88.6332 },
  { nameBn: 'রাজশাহী সদর', nameEn: 'Rajshahi Sadar', descBn: 'আম ও রবিশস্য', descEn: 'Mango & Crops', lat: 24.3636, lon: 88.6241 },
  { nameBn: 'যশোর সদর', nameEn: 'Jashore Sadar', descBn: 'সবজি ভান্ডার', descEn: 'Vegetables Hub', lat: 23.1664, lon: 89.2081 },
  { nameBn: 'ময়মনসিংহ সদর', nameEn: 'Mymensingh Sadar', descBn: 'ধান ও মৎস্য', descEn: 'Paddy & Fishery', lat: 24.7471, lon: 90.4203 },
  { nameBn: 'কুমিল্লা সদর', nameEn: 'Cumilla Sadar', descBn: 'ধান ও রবিশস্য', descEn: 'Paddy & Rabi', lat: 23.4682, lon: 91.1788 },
  { nameBn: 'পাবনা সদর', nameEn: 'Pabna Sadar', descBn: 'পেঁয়াজ হাব', descEn: 'Onion Hub', lat: 24.0064, lon: 89.2372 },
  { nameBn: 'ঢাকা সেন্ট্রাল', nameEn: 'Dhaka Central', descBn: 'সদর অঞ্চল', descEn: 'Capital Hub', lat: 23.8103, lon: 90.4125 },
  { nameBn: 'বরিশাল সদর', nameEn: 'Barishal Sadar', descBn: 'ধানের অঞ্চল', descEn: 'Delta Paddy', lat: 22.7010, lon: 90.3535 },
  { nameBn: 'সিলেট সদর', nameEn: 'Sylhet Sadar', descBn: 'চা ও হাওর', descEn: 'Tea & Haor', lat: 24.8949, lon: 91.8687 },
  { nameBn: 'নাটোর সদর', nameEn: 'Natore Sadar', descBn: 'রসুন ও ফসল', descEn: 'Garlic & Crops', lat: 24.4102, lon: 88.9796 }
];

export default function GpsModal({ isOpen, onClose, currentGps, onGpsDetected, language }) {
  const [isDetecting, setIsDetecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [detectedData, setDetectedData] = useState(null);
  const closeTimerRef = useRef(null);
  const closeBtnRef = useRef(null);

  const handleDetectGps = useCallback(() => {
    if (!navigator.geolocation) {
      setErrorMsg(
        language === 'bn'
          ? 'আপনার ব্রাউজার বা ডিভাইসে জিপিএস সমর্থন করে না। নিচের তালিকা থেকে আপনার জেলা নির্বাচন করুন।'
          : 'Geolocation is not supported by your browser. Please choose your agricultural hub below.'
      );
      return;
    }

    setIsDetecting(true);
    setErrorMsg(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const nearest = findNearestDistrict(latitude, longitude);

        // Always populate both Bengali and English localized labels
        const instantAreaNameBn = `${nearest.nameBn} অঞ্চল`;
        const instantAreaNameEn = `${nearest.nameEn} Hub`;

        const initialGpsObj = {
          lat: latitude,
          lon: longitude,
          accuracy: Math.round(accuracy),
          areaName: instantAreaNameBn,
          areaNameEn: instantAreaNameEn,
          district: nearest.nameBn,
          isGps: true,
          timestamp: Date.now()
        };

        setDetectedData(initialGpsObj);
        setIsDetecting(false);
        onGpsDetected(initialGpsObj);

        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => {
          onClose();
        }, 600);

        // Asynchronously enrich with hyperlocal union/upazila if backend responds
        fetchWeatherAdvisory('GPS', language, latitude, longitude)
          .then((weather) => {
            if (weather && (weather.city || weather.upazila)) {
              const cityName = weather.city || '';
              const isInvalid = !cityName || cityName.includes('জিপিএস') || cityName.includes('GPS') || cityName.includes('°');
              const hasBengali = /[\u0980-\u09FF]/.test(cityName);

              const resolvedAreaNameBn = !isInvalid && hasBengali ? cityName : instantAreaNameBn;
              const rawEn = (weather.cityEn && !weather.cityEn.includes('°') && !weather.cityEn.includes('GPS'))
                ? weather.cityEn
                : (!isInvalid && !hasBengali ? cityName : instantAreaNameEn);

              const enrichedGps = {
                ...initialGpsObj,
                areaName: resolvedAreaNameBn,
                areaNameEn: rawEn,
                union: weather.union || '',
                upazila: weather.upazila || '',
                district: weather.district || nearest.nameBn
              };
              setDetectedData(enrichedGps);
              onGpsDetected(enrichedGps);
            }
          })
          .catch((err) => {
            console.warn('Background geocode enrichment skipped:', err);
          });
      },
      (err) => {
        setIsDetecting(false);
        console.warn('Geolocation error:', err);
        if (err.code === 1) {
          setErrorMsg(
            language === 'bn'
              ? 'লোকেশন পারমিশন বন্ধ আছে। অ্যাড্রেস বারের লোকেশন আইকনে ক্লিক করে "Allow" দিন অথবা নিচের তালিকা থেকে জেলা বেছে নিন।'
              : 'Location permission denied. Click the lock/location icon in your browser address bar to allow access, or select your district below.'
          );
        } else if (err.code === 2) {
          setErrorMsg(
            language === 'bn'
              ? 'ডিভাইসের জিপিএস সিগন্যাল পাওয়া যায়নি। ফোনের বা পিসির লোকেশন অন আছে কিনা দেখুন, অথবা নিচের জেলা নির্বাচন করুন।'
              : 'GPS position unavailable. Please check device location settings or select your district manually below.'
          );
        } else {
          setErrorMsg(
            language === 'bn'
              ? 'জিপিএস সংযোগে সময় বেশি লেগেছে। পুনরায় চেষ্টা করুন অথবা নিচের জেলা নির্বাচন করুন।'
              : 'GPS request timed out. Try again or select your agricultural hub manually below.'
          );
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
    );
  }, [language, onClose, onGpsDetected]);

  useEffect(() => {
    if (!isOpen || currentGps) return undefined;
    const t = setTimeout(() => {
      handleDetectGps();
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen, currentGps, handleDetectGps]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      const t = setTimeout(() => closeBtnRef.current?.focus(), 40);
      return () => {
        clearTimeout(t);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleSelectManualDistrict = useCallback((dist) => {
    const gpsObj = {
      lat: dist.lat,
      lon: dist.lon,
      accuracy: 50,
      areaName: `${dist.nameBn} (${dist.descBn})`,
      areaNameEn: `${dist.nameEn} (${dist.descEn})`,
      district: dist.nameBn,
      isGps: false,
      timestamp: Date.now()
    };
    setErrorMsg(null);
    setDetectedData(gpsObj);
    onGpsDetected(gpsObj);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 350);
  }, [onClose, onGpsDetected]);

  if (!isOpen) return null;

  const activeGps = detectedData || currentGps;

  return (
    <div className="location-modal-backdrop animate-fade-in" onClick={onClose}>
      <div
        className="gps-modal-card animate-scale-up"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gps-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="gps-modal-header">
          <div className="gps-radar-icon-box" aria-hidden="true">
            <Navigation size={22} className="text-emerald" />
          </div>
          <div className="gps-header-text">
            <h3 id="gps-modal-title">
              {language === 'bn' ? 'মাঠের লোকেশন ও আবহাওয়া সেটিংস' : 'Field Location & Weather Setup'}
            </h3>
            <p>
              {language === 'bn'
                ? 'সঠিক আবহাওয়া ও স্প্রে পরামর্শের জন্য জিপিএস ব্যবহার করুন অথবা নিচে থেকে আপনার জেলা বেছে নিন।'
                : 'Use GPS for local spray & weather alerts, or pick your agricultural district below.'}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label={language === 'bn' ? 'ডায়ালগ বন্ধ করুন' : 'Close location dialog'}
          >
            <X size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="gps-modal-body">
          {/* Radar Visual */}
          <div className="gps-radar-visual">
            <div className={`radar-scanner-circle ${isDetecting ? 'scanning' : ''}`}>
              <div className="radar-sweep" />
              <div className="radar-center-dot">
                <Navigation size={20} className={isDetecting ? 'spin' : ''} aria-hidden="true" />
              </div>
            </div>
            <span className="gps-radar-caption">
              {isDetecting
                ? (language === 'bn' ? 'বর্তমান অবস্থান খোঁজা হচ্ছে...' : 'Locating your current position...')
                : activeGps
                  ? (language === 'bn' ? 'বর্তমান অবস্থান সক্রিয় রয়েছে' : 'Field location synced')
                  : (language === 'bn' ? 'স্বয়ংক্রিয় জিপিএস বা ম্যানুয়াল জেলা নির্বাচন করুন' : 'Detect automatically or choose a hub below')}
            </span>
          </div>

          {/* Permission Guidance Hint */}
          {!errorMsg && (
            <div className="gps-permission-guide">
              <Info size={16} className="gps-guide-icon" aria-hidden="true" />
              <span>
                {language === 'bn'
                  ? 'ব্রাউজার লোকেশন পারমিশন চাইলে "Allow" দিন। জিপিএস না থাকলে সরাসরি জেলা তালিকা থেকেও এলাকা সেট করা যাবে।'
                  : 'Choose "Allow" if prompted by your browser. If GPS is unavailable, selecting a district below works immediately.'}
              </span>
            </div>
          )}

          {/* Error Alert Strip */}
          {errorMsg && (
            <div className="gps-error-box" role="alert">
              <AlertCircle size={20} className="text-danger flex-shrink-0" aria-hidden="true" />
              <div className="gps-error-text">
                <strong>{language === 'bn' ? 'পারমিশন বা সিগন্যাল সমস্যা:' : 'Location Access Notice:'}</strong>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Detected Location Box */}
          {activeGps && !isDetecting && (
            <div className="gps-success-box">
              <div className="success-header">
                <CheckCircle2 size={18} className="text-emerald" aria-hidden="true" />
                <strong>{language === 'bn' ? 'নির্বাচিত কৃষি এলাকা' : 'Selected Field Area'}</strong>
              </div>
              <div className="gps-coords-display">
                <div className="coord-row">
                  <span className="coord-label">{language === 'bn' ? 'স্থান:' : 'Location:'}</span>
                  <strong className="coord-val area-name">
                    {language === 'bn'
                      ? (activeGps.areaName || activeGps.areaNameEn)
                      : (activeGps.areaNameEn || activeGps.areaName)}
                  </strong>
                </div>
                <div className="coord-row">
                  <span className="coord-label">{language === 'bn' ? 'কোঅর্ডিনেট:' : 'Coords:'}</span>
                  <span className="coord-val">{activeGps.lat?.toFixed(4)}° N, {activeGps.lon?.toFixed(4)}° E</span>
                </div>
                {activeGps.accuracy && (
                  <div className="coord-row">
                    <span className="coord-label">{language === 'bn' ? 'নির্ভুল মাত্রা:' : 'Accuracy:'}</span>
                    <span className="coord-val accuracy-badge">
                      ±{activeGps.accuracy} {language === 'bn' ? 'মিটার' : 'meters'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Button + Manual Hub Selector */}
          <div className="gps-actions-wrapper">
            <button
              type="button"
              className="btn-gps-primary"
              onClick={handleDetectGps}
              disabled={isDetecting}
            >
              <RefreshCw size={17} className={isDetecting ? 'spin' : ''} aria-hidden="true" />
              <span>
                {isDetecting
                  ? (language === 'bn' ? 'অবস্থান খোঁজা হচ্ছে...' : 'Detecting Location...')
                  : activeGps
                    ? (language === 'bn' ? 'জিপিএস দিয়ে অবস্থান আপডেট করুন' : 'Refresh via GPS')
                    : (language === 'bn' ? 'জিপিএস দিয়ে অবস্থান খুঁজুন' : 'Detect via GPS')}
              </span>
            </button>

            <div className="manual-location-divider">
              <span>{language === 'bn' ? 'অথবা সরাসরি জেলা / শস্য অঞ্চল বেছে নিন (১২টি কেন্দ্র)' : 'Or Select Manually (12 Agricultural Hubs)'}</span>
            </div>

            {/* Quick District Grid */}
            <div className="manual-district-grid" role="group" aria-label={language === 'bn' ? 'কৃষি জেলা তালিকা' : 'Agricultural districts'}>
              {AGRICULTURAL_HUBS.map((dist) => {
                const isSelected = activeGps && (
                  activeGps.district === dist.nameBn ||
                  activeGps.areaName?.includes(dist.nameBn) ||
                  activeGps.areaNameEn?.includes(dist.nameEn)
                );
                return (
                  <button
                    key={dist.nameEn}
                    type="button"
                    className={`district-select-chip ${isSelected ? 'active' : ''}`}
                    aria-pressed={Boolean(isSelected)}
                    onClick={() => handleSelectManualDistrict(dist)}
                  >
                    <span className="district-chip-top">
                      <MapPin size={13} className={isSelected ? 'text-emerald' : 'text-muted'} aria-hidden="true" />
                      <span className="district-name">{language === 'bn' ? dist.nameBn : dist.nameEn}</span>
                    </span>
                    <span className="district-tag">{language === 'bn' ? dist.descBn : dist.descEn}</span>
                  </button>
                );
              })}
            </div>

            <div className="gps-privacy-note">
              <ShieldCheck size={14} className="text-emerald" aria-hidden="true" />
              <span>
                {language === 'bn'
                  ? 'আপনার অবস্থান সম্পূর্ণ নিরাপদ এবং শুধুমাত্র স্থানীয় আবহাওয়া ও স্প্রে পরামর্শে ব্যবহৃত হয়।'
                  : 'Your location is kept private and used only for local weather and spray advisories.'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
