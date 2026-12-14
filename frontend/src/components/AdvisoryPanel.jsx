import React, { useState, useEffect } from 'react';
import { 
  CloudRain, 
  Thermometer, 
  Droplets, 
  Wind, 
  Leaf, 
  FlaskConical, 
  Clock, 
  AlertTriangle, 
  CheckCircle, 
  MapPin, 
  RefreshCw, 
  ShieldAlert, 
  Sun, 
  Sparkles, 
  ChevronRight, 
  Camera,
  Calendar,
  Waves,
  Navigation
} from 'lucide-react';
import { fetchWeatherAdvisory } from '../services/api';
import { findNearestDistrict } from '../data/bangladeshDistricts';

export default function AdvisoryPanel({ 
  language, 
  diagnosis, 
  gpsLocation, 
  onOpenGpsModal, 
  setActiveTab 
}) {
  const [weatherData, setWeatherData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  const DEFAULT_AGRO_HUB = {
    lat: 24.8465,
    lon: 89.3777,
    areaName: language === 'bn' ? 'বগুড়া কৃষি জোন (ডিফল্ট)' : 'Bogura Agro Hub (Default)'
  };

  const activeGps = (gpsLocation?.lat && gpsLocation?.lon) ? gpsLocation : DEFAULT_AGRO_HUB;

  const loadWeather = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const lat = activeGps.lat;
      const lon = activeGps.lon;
      const data = await fetchWeatherAdvisory('GPS', language, lat, lon);
      setWeatherData(data);
    } catch (err) {
      console.error('Failed to load weather advisory:', err);
      setFetchError(language === 'bn' ? 'আবহাওয়া তথ্য লোড করতে সমস্যা হয়েছে।' : 'Failed to load weather data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWeather();
  }, [gpsLocation, language]);

  const locationDisplay = (() => {
    const raw = gpsLocation?.areaName || weatherData?.city;
    if (raw && !raw.includes('জিপিএস') && !raw.includes('GPS') && !raw.includes('°')) {
      return raw;
    }
    if (gpsLocation?.district && !gpsLocation.district.includes('°')) {
      return language === 'bn' ? `${gpsLocation.district} অঞ্চল` : `${gpsLocation.district} Hub`;
    }
    const lat = gpsLocation?.lat || weatherData?.lat || activeGps.lat;
    const lon = gpsLocation?.lon || weatherData?.lon || activeGps.lon;
    if (lat && lon) {
      const nearest = findNearestDistrict(lat, lon);
      return language === 'bn' ? `${nearest.nameBn} অঞ্চল` : `${nearest.nameEn} Hub`;
    }
    return activeGps.areaName;
  })();

  const getStatusBadge = (status) => {
    switch (status) {
      case 'safe':
      case 'favorable':
        return {
          levelKey: 'safe',
          level: 1,
          levelText: language === 'bn' ? 'অনুকূল' : 'Optimal',
          label: language === 'bn' ? 'অনুকূল ও নিরাপদ' : 'Favorable / Safe',
          icon: CheckCircle
        };
      case 'warning':
      case 'caution':
      case 'irrigate':
      case 'medium':
        return {
          levelKey: 'warning',
          level: 2,
          levelText: language === 'bn' ? 'সতর্কতা' : 'Caution',
          label: language === 'bn' ? 'সতর্কতা প্রয়োজন' : 'Caution Advised',
          icon: AlertTriangle
        };
      case 'danger':
      case 'pause':
      case 'high':
        return {
          levelKey: 'danger',
          level: 3,
          levelText: language === 'bn' ? 'উচ্চ ঝুঁকি' : 'High Risk',
          label: language === 'bn' ? 'উচ্চ ঝুঁকি / স্থগিত রাখুন' : 'High Risk / Hold Off',
          icon: ShieldAlert
        };
      default:
        return {
          levelKey: 'safe',
          level: 1,
          levelText: language === 'bn' ? 'স্বাভাবিক' : 'Normal',
          label: language === 'bn' ? 'স্বাভাবিক' : 'Normal',
          icon: CheckCircle
        };
    }
  };

  return (
    <div className="card task-card weather-panel-container animate-fade-in">
      {/* Top Header with GPS Calibrate and Refresh */}
      <div className="weather-panel-header">
        <div className="header-title-block">
          <h2>
            {language === 'bn' 
              ? 'মাঠের কৃষি আবহাওয়া ও পূর্বাভাস' 
              : 'Field Agro Weather & Advisory'}
          </h2>
          <p className="header-desc">
            {language === 'bn' 
              ? 'আপনার ফসলের মাঠের তাৎক্ষণিক আবহাওয়া ও সঠিক কৃষি পরামর্শ' 
              : 'Real-time field weather forecasts and crop care advisory'}
          </p>
        </div>

        <div className="header-actions-block">
          <button 
            type="button" 
            className="location-selector-btn"
            onClick={onOpenGpsModal}
            title={language === 'bn' ? 'বর্তমান অবস্থান পরিবর্তন করুন' : 'Change Location'}
          >
            <Navigation size={16} className="text-emerald" />
            <span className="location-btn-text">{locationDisplay}</span>
            <span className="location-change-tag">
              {gpsLocation ? (language === 'bn' ? 'জিপিএস পরিবর্তন' : 'GPS') : (language === 'bn' ? 'জিপিএস চালু করুন' : 'Enable GPS')}
            </span>
          </button>

          {gpsLocation && (
            <button 
              type="button" 
              className="refresh-btn" 
              onClick={loadWeather} 
              disabled={isLoading}
              title={language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh Weather'}
            >
              <RefreshCw size={16} className={isLoading ? 'spin' : ''} />
            </button>
          )}
        </div>
      </div>

      {/* When GPS is not enabled: Show clear, friendly GPS gate card */}
      {!gpsLocation && (
        <div className="weather-gps-gate-card mt-4 animate-scale-up">
          <div className="gate-icon-circle animate-pulse">
            <Navigation size={36} />
          </div>
          <h3>
            {language === 'bn' 
              ? 'আবহাওয়া ও পূর্বাভাস পেতে জিপিএস চালু করুন' 
              : 'Turn on GPS to view field weather updates'}
          </h3>
          <p>
            {language === 'bn' 
              ? 'আপনার ফসলের মাঠের সঠিক তাপমাত্রা, বৃষ্টিপাতের সম্ভাবনা ও জরুরি স্প্রে পরামর্শ জানতে ডিভাইসের জিপিএস চালু করুন।' 
              : 'To view accurate field temperature, rainfall forecasts, and safe spraying advisory, please enable your device GPS.'}
          </p>

          <button 
            type="button" 
            className="btn-gps-primary gate-cta-btn" 
            onClick={onOpenGpsModal}
          >
            <Navigation size={18} />
            <span>{language === 'bn' ? 'জিপিএস চালু করুন' : 'Enable GPS'}</span>
          </button>

          <div className="gate-features-grid mt-4">
            <div className="gate-feature-item">
              <CloudRain size={18} className="text-blue" />
              <span>{language === 'bn' ? 'মাঠের বৃষ্টিপাত পূর্বাভাস' : 'Field-level rain forecast'}</span>
            </div>
            <div className="gate-feature-item">
              <FlaskConical size={18} className="text-emerald" />
              <span>{language === 'bn' ? 'বালাইনাশক স্প্রে করার নিরাপদ সময়' : 'Safe spraying window'}</span>
            </div>
            <div className="gate-feature-item">
              <Waves size={18} className="text-cyan" />
              <span>{language === 'bn' ? 'মাটিতে সেচ প্রয়োগের পরামর্শ' : 'Soil irrigation advisory'}</span>
            </div>
            <div className="gate-feature-item">
              <Sun size={18} className="text-amber" />
              <span>{language === 'bn' ? 'ফসল কর্তন ও রোদে শুকানোর সুবিধা' : 'Harvesting & drying window'}</span>
            </div>
          </div>
        </div>
      )}

      {isLoading && !weatherData && (
        <div className="weather-loading-skeleton mt-3">
          <div className="skeleton-loader-text">
            <RefreshCw size={24} className="spin text-emerald" />
            <span>{language === 'bn' ? 'আবহাওয়া তথ্য লোড হচ্ছে...' : 'Loading weather data...'}</span>
          </div>
        </div>
      )}

      {fetchError && !weatherData && (
        <div className="alert-strip warning mt-3">
          <AlertTriangle size={18} />
          <span>{fetchError}</span>
          <button type="button" className="btn-retry" onClick={loadWeather}>
            {language === 'bn' ? 'পুনরায় চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}

      {weatherData && (
        <>
          {/* Location Badge */}
          <div className="microclimate-field-badge mt-3">
            <div className="badge-left">
              <MapPin size={16} className="text-emerald" />
              <span className="badge-title">
                {language === 'bn' ? 'বর্তমান অবস্থান:' : 'Current Location:'}
              </span>
              <strong className="badge-coords">
                {locationDisplay}
              </strong>
            </div>
            <span className="badge-subtext">
              {language === 'bn' 
                ? 'আপনার এলাকার তাৎক্ষণিক আবহাওয়ার সরাসরি আপডেট' 
                : 'Direct real-time weather updates for your area'}
            </span>
          </div>

          {/* Main Weather Hero Card */}
          <div className="weather-hero-card mt-2">
            <div className="hero-left">
              <div className="weather-icon-large">
                <span className="emoji-icon">{weatherData.conditionIcon || '⛅'}</span>
              </div>
              <div className="weather-main-details">
                <div className="temp-row">
                  <span className="current-temp">{weatherData.temperature}°C</span>
                  <span className="feels-like">
                    {language === 'bn' 
                      ? `অনুভূত হচ্ছে: ${weatherData.feelsLike}°C` 
                      : `Feels like: ${weatherData.feelsLike}°C`}
                  </span>
                </div>
                <h4 className="weather-condition-title">{weatherData.condition}</h4>
                <p className="weather-rain-forecast">
                  <CloudRain size={15} />
                  <span>{weatherData.rainForecast}</span>
                </p>
              </div>
            </div>

            <div className="hero-right-stats">
              <div className="stat-box">
                <div className="stat-label">
                  <Droplets size={16} className="text-blue" />
                  <span>{language === 'bn' ? 'আর্দ্রতা' : 'Humidity'}</span>
                </div>
                <strong className="stat-value">{weatherData.humidity}%</strong>
                <span className="stat-sub">{weatherData.humidity >= 80 ? (language === 'bn' ? 'উচ্চ' : 'High') : (language === 'bn' ? 'স্বাভাবিক' : 'Normal')}</span>
              </div>

              <div className="stat-box">
                <div className="stat-label">
                  <Wind size={16} className="text-teal" />
                  <span>{language === 'bn' ? 'বাতাসের গতি' : 'Wind Speed'}</span>
                </div>
                <strong className="stat-value">{weatherData.windSpeed} <small>{language === 'bn' ? 'কিমি/ঘণ্টা' : 'km/h'}</small></strong>
                <span className="stat-sub">{weatherData.windSpeed > 15 ? (language === 'bn' ? 'দমকা' : 'Gusty') : (language === 'bn' ? 'শান্ত' : 'Calm')}</span>
              </div>

              <div className="stat-box">
                <div className="stat-label">
                  <Clock size={16} className="text-purple" />
                  <span>{language === 'bn' ? 'আপডেট সময়' : 'Updated'}</span>
                </div>
                <strong className="stat-value">{weatherData.updatedAt || (language === 'bn' ? 'এখন' : 'Just now')}</strong>
                <span className="stat-sub">{language === 'bn' ? 'লাইভ ডাটা' : 'Live Data'}</span>
              </div>
            </div>
          </div>

          {/* 4 Agricultural Intelligence Advisories */}
          <div className="agro-advisories-section mt-4">
            <div className="section-header-advisory mb-3">
              <h3 className="section-title">
                <Leaf size={20} className="text-emerald" />
                <span>{language === 'bn' ? 'জরুরি মাঠ পর্যায়ের কৃষি নির্দেশনা' : 'Critical Field Agronomic Advisories'}</span>
              </h3>
              <span className="section-advisory-count">
                {language === 'bn' ? '৪টি গুরুত্বপূর্ণ সূচক' : '4 Critical Indicators'}
              </span>
            </div>

            <div className="agro-cards-stack">
              {/* 1. Spray Safety Advisory */}
              {weatherData.advisories?.spray && (() => {
                const spray = weatherData.advisories.spray;
                const badge = getStatusBadge(spray.status);
                const BadgeIcon = badge.icon;
                return (
                  <div key="spray" className={`advisory-card-premium status-${badge.levelKey}`}>
                    <div className="advisory-card-body">
                      <div className={`advisory-icon-squircle theme-spray status-${badge.levelKey}`}>
                        <FlaskConical size={22} />
                      </div>
                      <div className="advisory-content-wrap">
                        <div className="advisory-header-row">
                          <div className="advisory-title-box">
                            <span className="advisory-category-label">
                              {language === 'bn' ? 'কীটনাশক ও স্প্রে ব্যবস্থাপনা' : 'Crop Protection & Spraying'}
                            </span>
                            <h4 className="advisory-title">{spray.title}</h4>
                          </div>

                          <div className="status-indicator-cluster">
                            <div 
                              className={`status-micro-meter level-${badge.levelKey}`} 
                              title={`${language === 'bn' ? 'ঝুঁকি মাত্রা' : 'Risk Level'}: ${badge.levelText}`}
                            >
                              <span className={`meter-bar bar-1 ${badge.level >= 1 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-2 ${badge.level >= 2 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-3 ${badge.level >= 3 ? 'filled' : ''}`} />
                            </div>

                            <span className={`status-pill-studio status-${badge.levelKey}`}>
                              <span className="status-beacon">
                                <span className="beacon-ping" />
                                <span className="beacon-core" />
                              </span>
                              <BadgeIcon size={14} className="status-badge-icon" />
                              <span className="status-badge-label">{badge.label}</span>
                            </span>
                          </div>
                        </div>

                        <p className="advisory-desc-premium">{spray.desc}</p>

                        <div className="advisory-metrics-row">
                          <span className="metric-chip">
                            <Wind size={14} className="metric-icon-wind" />
                            <span className="metric-label">{language === 'bn' ? 'বাতাস:' : 'Wind:'}</span>
                            <strong className="metric-val">{weatherData.windSpeed} {language === 'bn' ? 'কিমি/ঘণ্টা' : 'km/h'}</strong>
                          </span>
                          <span className="metric-chip">
                            <CloudRain size={14} className="metric-icon-rain" />
                            <span className="metric-label">{language === 'bn' ? 'বৃষ্টির ঝুঁকি:' : 'Rain Risk:'}</span>
                            <strong className="metric-val">
                              {weatherData.rainInHours > 0 && weatherData.rainInHours <= 6 
                                ? (language === 'bn' ? `${weatherData.rainInHours} ঘণ্টার মধ্যে` : `In ${weatherData.rainInHours} hrs`)
                                : (language === 'bn' ? 'নেই' : 'Low')}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2. Irrigation Advisory */}
              {weatherData.advisories?.irrigation && (() => {
                const irr = weatherData.advisories.irrigation;
                const badge = getStatusBadge(irr.status);
                const BadgeIcon = badge.icon;
                return (
                  <div key="irrigation" className={`advisory-card-premium status-${badge.levelKey}`}>
                    <div className="advisory-card-body">
                      <div className={`advisory-icon-squircle theme-irrigation status-${badge.levelKey}`}>
                        <Droplets size={22} />
                      </div>
                      <div className="advisory-content-wrap">
                        <div className="advisory-header-row">
                          <div className="advisory-title-box">
                            <span className="advisory-category-label">
                              {language === 'bn' ? 'মাটির আর্দ্রতা ও সেচ ব্যবস্থাপনা' : 'Soil Moisture & Irrigation'}
                            </span>
                            <h4 className="advisory-title">{irr.title}</h4>
                          </div>

                          <div className="status-indicator-cluster">
                            <div 
                              className={`status-micro-meter level-${badge.levelKey}`} 
                              title={`${language === 'bn' ? 'ঝুঁকি মাত্রা' : 'Risk Level'}: ${badge.levelText}`}
                            >
                              <span className={`meter-bar bar-1 ${badge.level >= 1 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-2 ${badge.level >= 2 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-3 ${badge.level >= 3 ? 'filled' : ''}`} />
                            </div>

                            <span className={`status-pill-studio status-${badge.levelKey}`}>
                              <span className="status-beacon">
                                <span className="beacon-ping" />
                                <span className="beacon-core" />
                              </span>
                              <BadgeIcon size={14} className="status-badge-icon" />
                              <span className="status-badge-label">{badge.label}</span>
                            </span>
                          </div>
                        </div>

                        <p className="advisory-desc-premium">{irr.desc}</p>

                        <div className="advisory-metrics-row">
                          <span className="metric-chip">
                            <Droplets size={14} className="metric-icon-moist" />
                            <span className="metric-label">{language === 'bn' ? 'মাটির আর্দ্রতা:' : 'Moisture:'}</span>
                            <strong className="metric-val">{language === 'bn' ? 'চাহিদা পর্যবেক্ষণ' : 'Check Demand'}</strong>
                          </span>
                          <span className="metric-chip">
                            <Waves size={14} className="metric-icon-radar" />
                            <span className="metric-label">{language === 'bn' ? 'বৃষ্টিপাত রাডার:' : 'Rain Radar:'}</span>
                            <strong className="metric-val">{language === 'bn' ? '৪৮ ঘণ্টা নজরদারি' : '48h Watch'}</strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 3. Harvesting & Drying Advisory */}
              {weatherData.advisories?.harvestDrying && (() => {
                const hrv = weatherData.advisories.harvestDrying;
                const badge = getStatusBadge(hrv.status);
                const BadgeIcon = badge.icon;
                return (
                  <div key="harvest" className={`advisory-card-premium status-${badge.levelKey}`}>
                    <div className="advisory-card-body">
                      <div className={`advisory-icon-squircle theme-harvest status-${badge.levelKey}`}>
                        <Sun size={22} />
                      </div>
                      <div className="advisory-content-wrap">
                        <div className="advisory-header-row">
                          <div className="advisory-title-box">
                            <span className="advisory-category-label">
                              {language === 'bn' ? 'ফসল কর্তন ও মাড়াই সূচী' : 'Harvesting & Post-Harvest'}
                            </span>
                            <h4 className="advisory-title">{hrv.title}</h4>
                          </div>

                          <div className="status-indicator-cluster">
                            <div 
                              className={`status-micro-meter level-${badge.levelKey}`} 
                              title={`${language === 'bn' ? 'ঝুঁকি মাত্রা' : 'Risk Level'}: ${badge.levelText}`}
                            >
                              <span className={`meter-bar bar-1 ${badge.level >= 1 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-2 ${badge.level >= 2 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-3 ${badge.level >= 3 ? 'filled' : ''}`} />
                            </div>

                            <span className={`status-pill-studio status-${badge.levelKey}`}>
                              <span className="status-beacon">
                                <span className="beacon-ping" />
                                <span className="beacon-core" />
                              </span>
                              <BadgeIcon size={14} className="status-badge-icon" />
                              <span className="status-badge-label">{badge.label}</span>
                            </span>
                          </div>
                        </div>

                        <p className="advisory-desc-premium">{hrv.desc}</p>

                        <div className="advisory-metrics-row">
                          <span className="metric-chip">
                            <Sun size={14} className="metric-icon-sun" />
                            <span className="metric-label">{language === 'bn' ? 'রোদে শুকানো:' : 'Sun Drying:'}</span>
                            <strong className="metric-val">{language === 'bn' ? 'সুযোগ ও পরিস্থিতি' : 'Viability'}</strong>
                          </span>
                          <span className="metric-chip">
                            <Leaf size={14} className="metric-icon-leaf" />
                            <span className="metric-label">{language === 'bn' ? 'মাড়াই ও গুদাম:' : 'Storage:'}</span>
                            <strong className="metric-val">{language === 'bn' ? 'সুরক্ষিত রাখুন' : 'Keep Protected'}</strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 4. Disease Hazard Index */}
              {weatherData.advisories?.diseaseRisk && (() => {
                const dis = weatherData.advisories.diseaseRisk;
                const badge = getStatusBadge(dis.status);
                const BadgeIcon = badge.icon;
                return (
                  <div key="diseaseRisk" className={`advisory-card-premium status-${badge.levelKey}`}>
                    <div className="advisory-card-body">
                      <div className={`advisory-icon-squircle theme-disease status-${badge.levelKey}`}>
                        <ShieldAlert size={22} />
                      </div>
                      <div className="advisory-content-wrap">
                        <div className="advisory-header-row">
                          <div className="advisory-title-box">
                            <span className="advisory-category-label">
                              {language === 'bn' ? 'ছত্রাক ও রোগবালাই পূর্বাভাস' : 'Fungal & Disease Risk'}
                            </span>
                            <h4 className="advisory-title">{dis.title}</h4>
                          </div>

                          <div className="status-indicator-cluster">
                            <div 
                              className={`status-micro-meter level-${badge.levelKey}`} 
                              title={`${language === 'bn' ? 'ঝুঁকি মাত্রা' : 'Risk Level'}: ${badge.levelText}`}
                            >
                              <span className={`meter-bar bar-1 ${badge.level >= 1 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-2 ${badge.level >= 2 ? 'filled' : ''}`} />
                              <span className={`meter-bar bar-3 ${badge.level >= 3 ? 'filled' : ''}`} />
                            </div>

                            <span className={`status-pill-studio status-${badge.levelKey}`}>
                              <span className="status-beacon">
                                <span className="beacon-ping" />
                                <span className="beacon-core" />
                              </span>
                              <BadgeIcon size={14} className="status-badge-icon" />
                              <span className="status-badge-label">{badge.label}</span>
                            </span>
                          </div>
                        </div>

                        <p className="advisory-desc-premium">{dis.desc}</p>

                        <div className="advisory-metrics-row">
                          <span className="metric-chip">
                            <Droplets size={14} className="metric-icon-moist" />
                            <span className="metric-label">{language === 'bn' ? 'আর্দ্রতা:' : 'RH:'}</span>
                            <strong className="metric-val">{weatherData.humidity}%</strong>
                          </span>
                          <span className="metric-chip">
                            <ShieldAlert size={14} className="metric-icon-spore" />
                            <span className="metric-label">{language === 'bn' ? 'ছত্রাক বিস্তার:' : 'Fungal Proliferation:'}</span>
                            <strong className="metric-val">{language === 'bn' ? 'অনুকূল' : 'Favored'}</strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Climate Smart Disaster & Extreme Weather Risk Section (Sadia's Hackathon Track) */}
          {weatherData.disasterRisk && (
            <div className="disaster-risk-section mt-4">
              <div className="section-header-advisory mb-3">
                <h3 className="section-title">
                  <ShieldAlert size={20} className="text-emerald" />
                  <span>{language === 'bn' ? 'জলবায়ু ও দুর্যোগ ঝুঁকি আগাম পূর্বাভাস' : 'Climate & Agro-Disaster Early Warning'}</span>
                </h3>
                <span className="section-advisory-count">
                  {language === 'bn' ? 'বন্যা • খরা • কালবৈশাখী' : 'Flood • Drought • Cyclone'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                {/* 1. Flood Card */}
                {weatherData.disasterRisk.flood && (() => {
                  const f = weatherData.disasterRisk.flood;
                  const isDanger = f.status === 'danger';
                  const isWarning = f.status === 'warning';
                  const borderColor = isDanger ? '#EF4444' : isWarning ? '#F59E0B' : '#10B981';
                  const bgColor = isDanger ? '#FEF2F2' : isWarning ? '#FFFBEB' : '#F0FDF4';
                  return (
                    <div style={{ padding: '1rem', borderRadius: '10px', border: `1.5px solid ${borderColor}`, background: bgColor }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Waves size={20} color={borderColor} />
                          <strong style={{ fontSize: '0.95rem' }}>{f.title}</strong>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: borderColor, color: '#FFFFFF' }}>
                          {f.probability}% {language === 'bn' ? 'ঝুঁকি' : 'Risk'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--onkur-text-secondary)', marginBottom: '0.5rem', lineHeight: '1.45' }}>{f.desc}</p>
                      <div style={{ fontSize: '0.8rem', background: 'var(--onkur-surface)', padding: '0.5rem 0.65rem', borderRadius: '6px', border: '1px solid var(--onkur-border)' }}>
                        <strong style={{ color: 'var(--onkur-forest)' }}>{language === 'bn' ? '🚨 সতর্কতামূলক পদক্ষেপ:' : '🚨 Immediate Action:'}</strong>
                        <p style={{ margin: '0.25rem 0 0', color: 'var(--onkur-text-secondary)' }}>{f.action}</p>
                      </div>
                    </div>
                  );
                })()}

                {/* 2. Drought & Heat Card */}
                {weatherData.disasterRisk.drought && (() => {
                  const d = weatherData.disasterRisk.drought;
                  const isDanger = d.status === 'danger';
                  const isWarning = d.status === 'warning';
                  const borderColor = isDanger ? '#EF4444' : isWarning ? '#F59E0B' : '#10B981';
                  const bgColor = isDanger ? '#FEF2F2' : isWarning ? '#FFFBEB' : '#F0FDF4';
                  return (
                    <div style={{ padding: '1rem', borderRadius: '10px', border: `1.5px solid ${borderColor}`, background: bgColor }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Sun size={20} color={borderColor} />
                          <strong style={{ fontSize: '0.95rem' }}>{d.title}</strong>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: borderColor, color: '#FFFFFF' }}>
                          {d.probability}% {language === 'bn' ? 'ঝুঁকি' : 'Risk'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--onkur-text-secondary)', marginBottom: '0.5rem', lineHeight: '1.45' }}>{d.desc}</p>
                      <div style={{ fontSize: '0.8rem', background: 'var(--onkur-surface)', padding: '0.5rem 0.65rem', borderRadius: '6px', border: '1px solid var(--onkur-border)' }}>
                        <strong style={{ color: 'var(--onkur-forest)' }}>{language === 'bn' ? '💧 খরা ব্যবস্থাপনা:' : '💧 Drought Mitigation:'}</strong>
                        <p style={{ margin: '0.25rem 0 0', color: 'var(--onkur-text-secondary)' }}>{d.action}</p>
                      </div>
                    </div>
                  );
                })()}

                {/* 3. Storm / Cyclone Card */}
                {weatherData.disasterRisk.cyclone && (() => {
                  const c = weatherData.disasterRisk.cyclone;
                  const isDanger = c.status === 'danger';
                  const isWarning = c.status === 'warning';
                  const borderColor = isDanger ? '#EF4444' : isWarning ? '#F59E0B' : '#10B981';
                  const bgColor = isDanger ? '#FEF2F2' : isWarning ? '#FFFBEB' : '#F0FDF4';
                  return (
                    <div style={{ padding: '1rem', borderRadius: '10px', border: `1.5px solid ${borderColor}`, background: bgColor }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Wind size={20} color={borderColor} />
                          <strong style={{ fontSize: '0.95rem' }}>{c.title}</strong>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: borderColor, color: '#FFFFFF' }}>
                          {c.probability}% {language === 'bn' ? 'ঝুঁকি' : 'Risk'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--onkur-text-secondary)', marginBottom: '0.5rem', lineHeight: '1.45' }}>{c.desc}</p>
                      <div style={{ fontSize: '0.8rem', background: 'var(--onkur-surface)', padding: '0.5rem 0.65rem', borderRadius: '6px', border: '1px solid var(--onkur-border)' }}>
                        <strong style={{ color: 'var(--onkur-forest)' }}>{language === 'bn' ? '🌪️ ঝড় সুরক্ষা পরামর্শ:' : '🌪️ Storm Precaution:'}</strong>
                        <p style={{ margin: '0.25rem 0 0', color: 'var(--onkur-text-secondary)' }}>{c.action}</p>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* 24-Hour Hourly Weather Strip */}
          {weatherData.hourlyForecast && weatherData.hourlyForecast.length > 0 && (
            <div className="hourly-forecast-section mt-4">
              <div className="section-header-sub">
                <h4>
                  <Clock size={18} className="text-emerald" />
                  <span>{language === 'bn' ? 'আগামী ২৪ ঘণ্টার আবহাওয়া পরিক্রমা' : 'Next 24 Hours Agro Timeline'}</span>
                </h4>
                <span className="scroll-hint-text">
                  {language === 'bn' ? 'স্ক্রোল করুন ➔' : 'Scroll ➔'}
                </span>
              </div>

              <div className="hourly-strip-scroll">
                {weatherData.hourlyForecast.map((hour, idx) => (
                  <div key={idx} className="hourly-card">
                    <span className="hour-time">{hour.time}</span>
                    <span className="hour-icon">{hour.icon}</span>
                    <strong className="hour-temp">{hour.temp}°</strong>
                    <div className="hour-meta">
                      <span className="hour-rain" title="বৃষ্টির সম্ভাবনা">
                        <CloudRain size={12} />
                        {hour.rainProb}%
                      </span>
                      <span className="hour-hum" title="আর্দ্রতা">
                        <Droplets size={12} />
                        {hour.humidity}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5-Day Agro Daily Forecast */}
          {weatherData.dailyForecast && weatherData.dailyForecast.length > 0 && (
            <div className="daily-forecast-section mt-4">
              <div className="section-header-sub">
                <h4>
                  <Calendar size={18} className="text-emerald" />
                  <span>{language === 'bn' ? 'আগামী ৫ দিনের কৃষি আবহাওয়া পূর্বাভাস' : '5-Day Agricultural Weather Forecast'}</span>
                </h4>
              </div>

              <div className="daily-grid-cards">
                {weatherData.dailyForecast.map((day, idx) => (
                  <div key={idx} className={`daily-card ${idx === 0 ? 'today' : ''}`}>
                    <div className="daily-card-header">
                      <strong className="day-name">{day.day}</strong>
                      <span className="day-date">{day.date.split('-').slice(1).join('/')}</span>
                    </div>
                    <div className="daily-icon-wrap">
                      <span className="daily-icon">{day.icon}</span>
                      <span className="daily-condition">{day.condition}</span>
                    </div>
                    <div className="daily-temp-row">
                      <span className="max-temp">{day.maxTemp}°C</span>
                      <span className="min-temp">{day.minTemp}°C</span>
                    </div>
                    <div className="daily-rain-row">
                      <span className="daily-rain-prob">
                        <CloudRain size={13} />
                        {day.rainProb}% {language === 'bn' ? 'বৃষ্টির সম্ভাবনা' : 'Rain'}
                      </span>
                      {day.precipMm > 0 && (
                        <span className="daily-precip-sum">
                          {day.precipMm} {language === 'bn' ? 'মিমি' : 'mm'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Conditional Crop Disease Treatment Section */}
          {diagnosis ? (
            <div className="diagnosis-treatment-box mt-4">
              <div className="diagnosis-box-header">
                <Leaf size={20} className="text-emerald" />
                <div>
                  <h4>
                    {diagnosis.isHealthy
                      ? (language === 'bn' ? `ফসল সুস্থ: ${diagnosis.cropType || ''} — কোনো রোগ শনাক্ত হয়নি` : `Crop healthy: ${diagnosis.cropType || ''} — no disease detected`)
                      : language === 'bn' 
                      ? `শনাক্তকৃত রোগ: ${diagnosis.name} (${diagnosis.cropType || 'ফসলের চিকিৎসা'})` 
                      : `Target Diagnosis: ${diagnosis.name}`}
                  </h4>
                  <p className="subtext">
                    {diagnosis.isHealthy
                      ? (language === 'bn' ? 'কোনো ওষুধের প্রয়োজন নেই — শুধু রোগ প্রতিরোধের পরিচর্যা' : 'No medicine needed — preventive care only')
                      : language === 'bn' 
                      ? 'বর্তমান আবহাওয়ার ওপর ভিত্তি করে সুনির্দিষ্ট জৈব ও রাসায়নিক প্রতিকার ব্যবস্থা' 
                      : 'Weather-aligned organic & chemical treatment instructions'}
                  </p>
                </div>
              </div>

              <div className="grid-2 mt-3">
                <div className="remedy-card organic">
                  <div className="remedy-title">
                    <Leaf size={18} color="#10B981" />
                    <span>{diagnosis.isHealthy ? (language === 'bn' ? 'রোগ প্রতিরোধে পরিচর্যা (Preventive Care)' : 'Preventive Care') : language === 'bn' ? 'জৈব বা প্রাকৃতিক প্রতিকার (Organic Control)' : 'Non-Chemical Organic Control'}</span>
                  </div>
                  <p style={{ whiteSpace: 'pre-line' }}>{diagnosis.organicRemedy}</p>
                </div>

                {!diagnosis.isHealthy && (
                <div className="remedy-card chemical">
                  <div className="remedy-title">
                    <FlaskConical size={18} color="#3B82F6" />
                    <span>{language === 'bn' ? 'রাসায়নিক স্প্রে মাত্রা (Chemical Dosage)' : 'Chemical Dosage & Spray'}</span>
                  </div>
                  <p>{diagnosis.chemicalRemedy}</p>
                </div>
                )}
              </div>

              <div className="safety-schedule-box mt-3">
                <div className="schedule-header">
                  <Clock size={18} color="#EF4444" />
                  <span>{language === 'bn' ? 'আবহাওয়া-সামঞ্জস্যপূর্ণ স্প্রে সতর্কতা' : 'Weather-Adjusted Spray Alert'}</span>
                </div>
                <div className="alert-strip warning">
                  <AlertTriangle size={18} />
                  <span>{diagnosis.sprayAdvice || weatherData.spraySafety}</span>
                </div>
                {diagnosis.phiDays > 0 && (
                  <div className="phi-badge mt-2">
                    <CheckCircle size={16} color="#10B981" />
                    <span>
                      PHI (Pre-Harvest Interval): <strong>{diagnosis.phiDays} {language === 'bn' ? 'দিন ফসল কাটা নিষেধ' : 'Days mandatory waiting time before harvest'}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="scan-invitation-banner mt-4">
              <div className="invite-content">
                <div className="invite-icon">
                  <Camera size={26} className="text-emerald" />
                </div>
                <div className="invite-text">
                  <h4>{language === 'bn' ? 'আপনার ফসলে কোনো রোগবালাই দেখা দিচ্ছে?' : 'Noticing symptoms on your crops?'}</h4>
                  <p>
                    {language === 'bn' 
                      ? 'আক্রান্ত পাতা, কাণ্ড বা ফলের ছবি স্ক্যান করুন। তাৎক্ষণিক এআই রোগ নির্ণয় ও আবহাওয়ার সাথে সামঞ্জস্যপূর্ণ সঠিক স্প্রে প্রেসক্রিপশন পান।' 
                      : 'Scan affected leaves, stems, or fruits for instant AI diagnosis and weather-synchronized spray prescriptions.'}
                  </p>
                </div>
              </div>
              <button 
                type="button" 
                className="btn-scan-action"
                onClick={() => setActiveTab && setActiveTab('task2')}
              >
                <span>{language === 'bn' ? 'রোগ নির্ণয় করুন' : 'Diagnose Crop Now'}</span>
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

