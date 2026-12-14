import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CloudRain,
  Droplets,
  Wind,
  Leaf,
  FlaskConical,
  Clock,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sun,
  ChevronRight,
  Camera,
  Calendar,
  Waves,
  Navigation,
  Info,
  HelpCircle
} from 'lucide-react';
import { fetchWeatherAdvisory } from '../services/api';
import { formatLocationDisplay } from '../data/bangladeshDistricts';
import DiseaseAlert from './DiseaseAlert';

function toBnDigits(value) {
  if (value === null || value === undefined) return '';
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (d) => digits[parseInt(d, 10)]);
}

function hasNumber(v) {
  return typeof v === 'number' && !Number.isNaN(v);
}

function cleanDiagnosisName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  let text = rawName.trim().replace(/\s+/g, ' ');
  const nestedMatch = text.match(/^(.+?)\s*\(([^()]*\([^()]+\)[^()]*)\)$/);
  if (nestedMatch) {
    text = `${nestedMatch[1].trim()} — ${nestedMatch[2].trim()}`;
  }
  return text;
}

/**
 * Evaluates spray suitability conservatively from live backend weather fields and documented rules:
 * Threshold Provenance (all general advisory indicators, NOT product-specific legal limits):
 *  - Rain within <= 6 hours OR hourly rain probability >= 40% OR precipitation >= 0.2 mm -> backend weather_service.py (lines 313-328, spray_status="danger").
 *  - Wind speed > 15 km/h -> backend weather_service.py (line 329, spray_status="warning", general drift indicator).
 *  - Temperature >= 35°C -> backend weather_service.py (line 401, heat/evaporation stress indicator).
 *  - Returns 'insufficient' if any core metric (temp, humidity, wind, hourly forecast, or sprayStatus) is missing.
 */
function evaluateSprayDecision(weatherData, language) {
  const isBn = language === 'bn';
  const hourlyList = Array.isArray(weatherData?.hourlyForecast) ? weatherData.hourlyForecast : [];
  const backendSprayStatus = weatherData?.advisories?.spray?.status || weatherData?.sprayStatus;
  const hasCompleteCoreMetrics = Boolean(
    weatherData &&
    hasNumber(weatherData.windSpeed) &&
    hasNumber(weatherData.temperature) &&
    hasNumber(weatherData.humidity) &&
    hourlyList.length > 0 &&
    ['safe', 'warning', 'danger'].includes(backendSprayStatus)
  );

  if (!hasCompleteCoreMetrics) {
    return {
      verdict: 'insufficient',
      badgeLabel: isBn ? 'পর্যাপ্ত তথ্য নেই' : 'Insufficient Information',
      title: isBn ? 'পর্যাপ্ত আবহাওয়ার তথ্য পাওয়া যায়নি' : 'Insufficient Weather Data Available',
      reason: isBn
        ? 'নিরাপদ স্প্রে উপযোগিতা যাচাই করার জন্য প্রয়োজনীয় তাপমাত্রা, আর্দ্রতা, বাতাসের গতি বা ঘণ্টাভিত্তিক বৃষ্টির পূর্বাভাস সম্পূর্ণ পাওয়া যায়নি।'
        : 'Complete temperature, humidity, wind speed, and hourly rainfall forecast inputs are required before confirming favorable conditions.',
      guidance: isBn
        ? 'তথ্য রিফ্রেশ করুন অথবা মাঠের বাস্তব আবহাওয়া দেখে ও বালাইনাশকের প্যাকেটের নির্দেশনা মেনে সিদ্ধান্ত নিন।'
        : 'Refresh weather or inspect field conditions directly and follow the registered pesticide label.',
      factors: []
    };
  }

  const wind = Number(weatherData.windSpeed);
  const next1h = hourlyList[0];
  const next6hProbs = hourlyList.slice(0, 6).map((h) => Number(h.rainProb)).filter((n) => !Number.isNaN(n));
  const peakNext6hProb = next6hProbs.length > 0 ? Math.max(...next6hProbs) : null;
  const rainInHours = hasNumber(weatherData.rainInHours) ? weatherData.rainInHours : null;
  const currentPrecip = hasNumber(weatherData.currentPrecip) ? weatherData.currentPrecip : 0;
  const temp = Number(weatherData.temperature);
  const hum = Number(weatherData.humidity);

  const formatNum = (val) => (isBn ? toBnDigits(val) : String(val));
  const factors = [
    {
      label: isBn ? 'বাতাসের গতি (সাধারণ নির্দেশক)' : 'Wind Speed (Advisory Indicator)',
      value: `${formatNum(wind)} ${isBn ? 'কিমি/ঘণ্টা' : 'km/h'}`
    },
    ...(peakNext6hProb !== null
      ? [{
          label: isBn ? 'আগামী ৬ ঘণ্টায় বৃষ্টির সম্ভাবনা' : 'Rain Probability (Next 6h Peak)',
          value: `${formatNum(peakNext6hProb)}%`
        }]
      : []),
    {
      label: isBn ? 'তাপমাত্রা' : 'Temperature',
      value: `${formatNum(temp)}°C`
    },
    {
      label: isBn ? 'আর্দ্রতা' : 'Humidity',
      value: `${formatNum(hum)}%`
    }
  ];

  // 1. Avoid Spraying — grounded strictly in backend weather_service.py rain/precip checks (rainInHours <= 6, prob >= 40%)
  const next1hHighRain = next1h && hasNumber(next1h.rainProb) && next1h.rainProb >= 40;
  const rainSoon = rainInHours !== null && rainInHours > 0 && rainInHours <= 6;
  if (currentPrecip > 0 || next1hHighRain || rainSoon || backendSprayStatus === 'danger') {
    let reason;
    if (currentPrecip > 0) {
      reason = isBn
        ? 'বর্তমানে বৃষ্টিপাত হচ্ছে—এই অবস্থায় স্প্রে করলে ওষুধ ধুয়ে যাবে এবং কার্যকারিতা নষ্ট হতে পারে।'
        : 'Active rainfall is recorded; foliar spray applied now risks immediate wash-off.';
    } else if (next1hHighRain) {
      reason = isBn
        ? `আগামী এক ঘণ্টায় বৃষ্টির সম্ভাবনা (${formatNum(next1h.rainProb)}%) বেশি থাকায় স্প্রে স্থগিত রাখার পরামর্শ দেওয়া হচ্ছে।`
        : `Next-hour rain probability (${next1h.rainProb}%) meets the >= 40% rain-risk advisory threshold; postpone spraying.`;
    } else if (rainSoon) {
      reason = isBn
        ? `আগামী ${formatNum(rainInHours)} ঘণ্টার মধ্যে বৃষ্টির পূর্বাভাস${peakNext6hProb !== null ? ` (সর্বোচ্চ ${formatNum(peakNext6hProb)}%)` : ''} থাকায় স্প্রে স্থগিত রাখার পরামর্শ দেওয়া হচ্ছে।`
        : `Rain is forecast within ${rainInHours} hours (<= 6h rain-watch window); delay foliar spraying.`;
    } else {
      reason = weatherData.spraySafety || (isBn
        ? 'আগামী কয়েক ঘণ্টায় বৃষ্টির ঝুঁকি থাকায় স্প্রে স্থগিত রাখুন।'
        : 'Near-term rainfall risk makes spraying unsuitable.');
    }

    return {
      verdict: 'avoid',
      badgeLabel: isBn ? 'স্প্রে এড়িয়ে চলুন' : 'Avoid Spraying',
      title: isBn ? 'এই মুহূর্তে স্প্রে স্থগিত রাখুন' : 'Hold Off Spraying Right Now',
      reason,
      guidance: isBn
        ? 'বৃষ্টি থেমে পাতা শুকানোর পর ওষুধের প্যাকেটে উল্লিখিত বৃষ্টি-বিরতি সময় (rainfastness) অনুযায়ী স্প্রে করুন।'
        : 'Wait until foliage dries and follow product-label rainfastness intervals.',
      factors
    };
  }

  // 2. Caution Required — backend wind drift (> 15 km/h) or heat evaporation stress (>= 35°C)
  const highWind = wind > 15;
  const highHeat = temp >= 35;
  if (highWind || backendSprayStatus === 'warning' || highHeat) {
    const reasons = [];
    if (highWind) {
      reasons.push(isBn
        ? `বাতাসের গতি সাধারণ পরামর্শ সূচক (> ১৫ কিমি/ঘণ্টা) অতিক্রম করে ${formatNum(wind)} কিমি/ঘণ্টা হওয়ায় স্প্রে বাতাসে উড়ে যাওয়ার ঝুঁকি রয়েছে।`
        : `Wind speed (${wind} km/h) exceeds the > 15 km/h general drift indicator, increasing spray drift risk.`);
    }
    if (highHeat) {
      reasons.push(isBn
        ? `উচ্চ তাপমাত্রা (${formatNum(temp)}°C ≥ ৩৫°C) হওয়ায় স্প্রে দ্রুত বাষ্পীভূত হতে বা পাতায় তাপজনিত ক্ষতি হতে পারে।`
        : `Ambient temperature (${temp}°C >= 35°C) poses general evaporation and heat-stress risk.`);
    }
    return {
      verdict: 'caution',
      badgeLabel: isBn ? 'সতর্কতা প্রয়োজন' : 'Caution Required',
      title: isBn ? 'বিশেষ সতর্কতা ছাড়া স্প্রে করবেন না' : 'Proceed Only With Caution',
      reason: reasons.join(' ') || weatherData.spraySafety,
      guidance: isBn
        ? 'ভোর বা বিকেলে বাতাস শান্ত থাকলে স্প্রে করুন এবং ব্যবহারের আগে বালাইনাশকের প্যাকেটে দেওয়া আবহাওয়া নির্দেশনা যাচাই করুন।'
        : 'Prefer calmer morning/late-afternoon hours and verify exact weather limits on the product label.',
      factors
    };
  }

  // 3. Suitable Conditions — requires complete weather metrics + validated safe status
  return {
    verdict: 'suitable',
    badgeLabel: isBn ? 'উপযুক্ত পরিবেশ' : 'Suitable Conditions',
    title: isBn ? 'স্প্রে করার জন্য সাধারণ আবহাওয়া অনুকূল' : 'General Weather Conditions Appear Favorable',
    reason: isBn
      ? `বাতাস (${formatNum(wind)} কিমি/ঘণ্টা) সাধারণ ঝুঁকি সীমার নিচে এবং আগামী ৬ ঘণ্টায় বড় বৃষ্টির পূর্বাভাস (${peakNext6hProb !== null ? `${formatNum(peakNext6hProb)}%` : 'কম'}) নেই।`
      : `Wind (${wind} km/h <= 15 km/h) and next-6h rain probability (${peakNext6hProb !== null ? `${peakNext6hProb}%` : 'low'} < 40%) sit within general advisory bounds.`,
    guidance: isBn
      ? 'অনুমোদিত বালাইনাশকের প্যাকেটের নির্দিষ্ট তাপমাত্রা/বাতাসের সীমা এবং স্থানীয় কৃষি কর্মকর্তার (SAAO) পরামর্শ অনুযায়ী প্রয়োগ করুন।'
      : 'Check product-specific wind and temperature limits on the registered label and consult your local SAAO when uncertain.',
    factors
  };
}

function getDisasterSeverityMeta(item, language) {
  const isBn = language === 'bn';
  const status = item?.status;
  const prob = hasNumber(item?.probability) ? item.probability : null;

  if (status === 'danger' && prob !== null && prob >= 75) {
    return { level: 'critical', label: isBn ? 'সর্বোচ্চ সতর্কতা (Critical)' : 'Critical' };
  }
  if (status === 'danger') {
    return { level: 'high', label: isBn ? 'উচ্চ ঝুঁকি (High)' : 'High' };
  }
  if (status === 'warning' || status === 'medium') {
    return { level: 'moderate', label: isBn ? 'মাঝারি ঝুঁকি (Moderate)' : 'Moderate' };
  }
  return { level: 'low', label: isBn ? 'নিম্ন ঝুঁকি (Low)' : 'Low' };
}

export default function AdvisoryPanel({
  language = 'bn',
  diagnosis,
  gpsLocation,
  onOpenGpsModal,
  setActiveTab
}) {
  const isBn = language === 'bn';
  const [weatherData, setWeatherData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const formatNum = useCallback(
    (v) => (isBn ? toBnDigits(v) : String(v)),
    [isBn]
  );

  const defaultHub = useMemo(() => ({
    lat: 24.8465,
    lon: 89.3777,
    areaName: isBn ? 'বগুড়া কৃষি জোন (ডিফল্ট কেন্দ্র)' : 'Bogura Agro Hub (Default)'
  }), [isBn]);

  const hasSavedLocation = Boolean(gpsLocation?.lat && gpsLocation?.lon);
  const activeCoords = hasSavedLocation ? gpsLocation : defaultHub;

  const loadWeather = useCallback(() => {
    setIsLoading(true);
    setFetchError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const runFetch = async () => {
      try {
        const data = await fetchWeatherAdvisory('GPS', language, activeCoords.lat, activeCoords.lon);
        if (!active) return;
        if (!data || typeof data !== 'object') {
          throw new Error('Empty weather response');
        }
        setWeatherData(data);
        setFetchError(null);
      } catch (err) {
        if (!active) return;
        console.error('Failed to load weather advisory:', err);
        setFetchError(
          isBn
            ? 'আবহাওয়ার লাইভ তথ্য সংগ্রহ করা যায়নি। নেটওয়ার্ক সংযোগ দেখে পুনরায় চেষ্টা করুন।'
            : 'Could not retrieve weather updates from the server. Please check your connection and retry.'
        );
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    Promise.resolve().then(() => {
      if (!active) return;
      setIsLoading(true);
      setFetchError(null);
      runFetch();
    });

    return () => {
      active = false;
    };
  }, [activeCoords.lat, activeCoords.lon, language, isBn, reloadTick]);

  // Language-consistent location display via shared helper (identical to Navbar)
  const locationDisplay = useMemo(() => formatLocationDisplay(
    hasSavedLocation ? gpsLocation : null,
    language,
    {
      weatherData,
      fallbackBn: 'বগুড়া কৃষি জোন (ডিফল্ট কেন্দ্র)',
      fallbackEn: 'Bogura Agro Hub (Default)'
    }
  ), [hasSavedLocation, gpsLocation, language, weatherData]);

  const hourlyList = useMemo(
    () => (Array.isArray(weatherData?.hourlyForecast) ? weatherData.hourlyForecast : []),
    [weatherData]
  );
  const dailyList = useMemo(
    () => (Array.isArray(weatherData?.dailyForecast) ? weatherData.dailyForecast : []),
    [weatherData]
  );

  const nextRainProb = useMemo(() => {
    if (hourlyList.length > 0 && hasNumber(hourlyList[0].rainProb)) {
      return hourlyList[0].rainProb;
    }
    if (dailyList.length > 0 && hasNumber(dailyList[0].rainProb)) {
      return dailyList[0].rainProb;
    }
    return null;
  }, [hourlyList, dailyList]);

  const next48hPrecipSum = useMemo(() => {
    const sums = dailyList.slice(0, 2).map((d) => Number(d.precipMm)).filter((n) => !Number.isNaN(n));
    if (sums.length === 0) return null;
    return Math.round(sums.reduce((a, b) => a + b, 0) * 10) / 10;
  }, [dailyList]);

  const sprayDecision = useMemo(
    () => evaluateSprayDecision(weatherData, language),
    [weatherData, language]
  );

  // Build real, condition-relevant agricultural recommendations (no hardcoded dummy labels)
  const agronomicRecommendations = useMemo(() => {
    if (!weatherData) return [];
    const recs = [];
    const wind = hasNumber(weatherData.windSpeed) ? weatherData.windSpeed : null;
    const hum = hasNumber(weatherData.humidity) ? weatherData.humidity : null;
    const temp = hasNumber(weatherData.temperature) ? weatherData.temperature : null;

    // 1. Harvest & Crop Care / Moisture Management (from real backend harvestDrying advisory)
    if (weatherData.advisories?.harvestDrying) {
      const hrv = weatherData.advisories.harvestDrying;
      const isFavorable = hrv.status === 'favorable' || hrv.status === 'safe';
      recs.push({
        id: 'harvest',
        category: isBn ? 'ফসল কর্তন ও পরিচর্যা' : 'Harvesting & Crop Handling',
        status: isFavorable ? 'safe' : 'warning',
        statusLabel: isFavorable
          ? (isBn ? 'অনুকূল' : 'Favorable')
          : (isBn ? 'সতর্কতা' : 'Protect Grain'),
        condition: weatherData.condition || (isBn ? 'বর্তমান আকাশ অবস্থা' : 'Current sky condition'),
        action: hrv.desc,
        reason: dailyList[0]
          ? (isBn
            ? `আজ সর্বোচ্চ তাপমাত্রা ${formatNum(dailyList[0].maxTemp)}°C ও বৃষ্টির সম্ভাবনা ${formatNum(dailyList[0].rainProb)}%।`
            : `Today's forecast shows high ${dailyList[0].maxTemp}°C with ${dailyList[0].rainProb}% rain probability.`)
          : hrv.title,
        timeframe: dailyList[0]?.day || (isBn ? 'আজকের দিন' : 'Today'),
        icon: Sun
      });
    }

    // 2. Fungal & Moisture-Driven Disease Watch (strictly reflecting actual backend status)
    if (weatherData.advisories?.diseaseRisk) {
      const dis = weatherData.advisories.diseaseRisk;
      const riskLevel = dis.status === 'high' ? 'danger' : (dis.status === 'medium' ? 'warning' : 'safe');
      const statusText = dis.status === 'high'
        ? (isBn ? 'ঝুঁকি বেশি' : 'Elevated Risk')
        : dis.status === 'medium'
          ? (isBn ? 'মাঝারি সতর্কতা' : 'Moderate Watch')
          : (isBn ? 'স্বাভাবিক' : 'Low Risk');

      recs.push({
        id: 'diseaseRisk',
        category: isBn ? 'ফসলের আর্দ্রতা ও রোগ পর্যবেক্ষণ' : 'Humidity & Disease Watch',
        status: riskLevel,
        statusLabel: statusText,
        condition: (hum !== null && temp !== null)
          ? (isBn ? `আর্দ্রতা ${formatNum(hum)}% • তাপমাত্রা ${formatNum(temp)}°C` : `RH ${hum}% • Temp ${temp}°C`)
          : (isBn ? 'আর্দ্রতা ও তাপমাত্রাভিত্তিক সূচক' : 'Humidity & temperature signal'),
        action: dis.desc,
        reason: dis.status === 'high'
          ? (isBn
            ? 'আর্দ্রতা ৮০% বা তার বেশি ও উষ্ণ তাপমাত্রা ছত্রাক রোগ ছড়ানোর অনুকূল পরিবেশ তৈরি করে।'
            : 'High relative humidity with warm temperature creates favorable conditions for fungal spores.')
          : (isBn
            ? 'বর্তমান তাপমাত্রা ও আর্দ্রতা অনুযায়ী মাঠ পর্যায়ের রোগ ছড়ানোর প্রবণতা পরিমাপ করা হয়েছে।'
            : 'Assessed directly from current field temperature and relative humidity.'),
        timeframe: isBn ? 'আগামী ২৪ ঘণ্টা' : 'Next 24 hours',
        icon: ShieldAlert
      });
    }

    // 3. Rain Preparedness or High Wind Precaution (only surfaced when forecast/wind signals warrant it)
    const peak24hRain = hourlyList.length > 0
      ? Math.max(...hourlyList.map((h) => Number(h.rainProb) || 0))
      : nextRainProb;
    if ((peak24hRain !== null && peak24hRain >= 35) || (wind !== null && wind > 15)) {
      const isWindy = wind !== null && wind > 15;
      recs.push({
        id: 'weatherWatch',
        category: isWindy
          ? (isBn ? 'দমকা বাতাস ও বালাইনাশক সতর্কতা' : 'Wind & Field Precaution')
          : (isBn ? 'বৃষ্টির প্রস্তুতি ও পানি নিষ্কাশন' : 'Rainfall Preparedness'),
        status: (peak24hRain >= 60 || (wind !== null && wind >= 25)) ? 'danger' : 'warning',
        statusLabel: (peak24hRain >= 60 || (wind !== null && wind >= 25))
          ? (isBn ? 'উচ্চ সতর্কতা' : 'High Alert')
          : (isBn ? 'নজর রাখুন' : 'Monitor'),
        condition: isWindy
          ? (isBn ? `বাতাসের গতি ${formatNum(wind)} কিমি/ঘণ্টা` : `Wind ${wind} km/h`)
          : (isBn ? `আগামী ২৪ ঘণ্টায় বৃষ্টির সর্বোচ্চ সম্ভাবনা ${formatNum(peak24hRain)}%` : `Peak 24h rain chance ${peak24hRain}%`),
        action: isWindy
          ? (isBn
            ? 'সবজির মাচা ও কলা বাগানের খুঁটি পরীক্ষা করুন; বাতাস না কমা পর্যন্ত স্প্রে বন্ধ রাখুন।'
            : 'Check trellises and plant stakes; delay foliar spraying until winds calm down.')
          : (isBn
            ? 'জমির অতিরিক্ত পানি বের হওয়ার নালা পরিষ্কার রাখুন এবং ফসলের স্তূপ ঢেকে রাখুন।'
            : 'Keep field drainage channels clear and cover any harvested produce.'),
        reason: weatherData.rainForecast || (isBn ? 'আবহাওয়া পূর্বাভাস সংকেতের ওপর ভিত্তি করে' : 'Based on near-term forecast'),
        timeframe: isBn ? 'আগামী ৬–২৪ ঘণ্টা' : 'Next 6–24 hours',
        icon: CloudRain
      });
    }

    return recs;
  }, [weatherData, dailyList, hourlyList, nextRainProb, formatNum, isBn]);

  const irrigationInsight = useMemo(() => {
    const irr = weatherData?.advisories?.irrigation;
    if (!weatherData || !irr) return null;

    const statusMap = {
      pause: {
        tone: 'warning',
        label: isBn ? 'সেচ স্থগিত (বৃষ্টির সম্ভাবনা)' : 'Pause Irrigation (Rain Expected)'
      },
      irrigate: {
        tone: 'caution',
        label: isBn ? 'পরিমিত সেচ প্রয়োজন' : 'Moderate Irrigation Advised'
      },
      normal: {
        tone: 'safe',
        label: isBn ? 'স্বাভাবিক পর্যবেক্ষণ' : 'Routine Field Check'
      }
    };
    const meta = statusMap[irr.status] || statusMap.normal;

    const reasonText = next48hPrecipSum !== null
      ? (isBn
        ? `আগামী ৪৮ ঘণ্টায় আনুমানিক ${formatNum(next48hPrecipSum)} মিমি বৃষ্টিপাত এবং বর্তমান ${formatNum(weatherData.temperature)}°C তাপমাত্রা ও ${formatNum(weatherData.humidity)}% আর্দ্রতার ভিত্তিতে এই অনুমান করা হয়েছে।`
        : `Estimated from a 48h forecast precipitation sum of ${next48hPrecipSum} mm, current ${weatherData.temperature}°C temperature, and ${weatherData.humidity}% humidity.`)
      : (isBn
        ? 'বর্তমান তাপমাত্রা ও আর্দ্রতা সূচকের ভিত্তিতে এই আবহাওয়াভিত্তিক পরামর্শ দেওয়া হয়েছে।'
        : 'Derived from current weather temperature and humidity data.');

    return {
      tone: meta.tone,
      statusLabel: meta.label,
      action: irr.desc,
      reason: reasonText
    };
  }, [weatherData, next48hPrecipSum, formatNum, isBn]);

  const disasterItems = useMemo(() => {
    if (!weatherData?.disasterRisk) return [];
    const specs = [
      {
        key: 'flood',
        icon: Waves,
        affectedBn: 'বোরো/আমন ধান কাটা, নিচু জমির সবজি ও পানি নিষ্কাশন কার্যক্রম',
        affectedEn: 'Lowland rice harvesting, drainage, and root vegetable plots'
      },
      {
        key: 'drought',
        icon: Sun,
        affectedBn: 'চারা রোপণ, ফল ধারণ, সবজি ক্ষেত ও সেচ সময়সূচি',
        affectedEn: 'Seedling establishment, flowering stage, and irrigation frequency'
      },
      {
        key: 'cyclone',
        icon: Wind,
        affectedBn: 'বালাইনাশক স্প্রে, কলা/ফল বাগান, সবজির মাচা ও কাটা ফসল সংরক্ষণ',
        affectedEn: 'Foliar spraying, tall crops, vegetable trellises, and grain drying'
      }
    ];

    return specs
      .filter((s) => weatherData.disasterRisk[s.key])
      .map((s) => {
        const raw = weatherData.disasterRisk[s.key];
        const sev = getDisasterSeverityMeta(raw, language);
        return {
          ...s,
          raw,
          severity: sev,
          affected: isBn ? s.affectedBn : s.affectedEn
        };
      });
  }, [weatherData, language, isBn]);

  const hasPartialForecast = Boolean(weatherData && (hourlyList.length === 0 || dailyList.length === 0));

  return (
    <div className="card task-card weather-panel-container animate-fade-in">
      {/* Page Header & Coherent Location Control */}
      <header className="weather-panel-header">
        <div className="header-title-block">
          <h2>{isBn ? 'মাঠের কৃষি আবহাওয়া ও পূর্বাভাস' : 'Field Agro Weather & Forecast'}</h2>
          <p className="header-desc">
            {isBn
              ? 'মাঠের বর্তমান আবহাওয়া, স্প্রে উপযোগিতা যাচাই এবং পূর্বাভাসভিত্তিক কৃষি সিদ্ধান্ত সহায়তা'
              : 'Weather-calibrated agricultural spray decisions, irrigation estimates, and local forecasts'}
          </p>
        </div>

        <div className="header-actions-block">
          <button
            type="button"
            className="location-selector-btn"
            onClick={onOpenGpsModal}
            title={isBn ? 'জেলা বা জিপিএস অবস্থান পরিবর্তন করুন' : 'Change GPS or manual agricultural hub'}
          >
            <Navigation size={15} aria-hidden="true" />
            <span className="location-btn-text">{locationDisplay}</span>
            <span className="location-change-tag">
              {isBn ? 'পরিবর্তন' : 'Change'}
            </span>
          </button>

          <button
            type="button"
            className="refresh-btn"
            onClick={loadWeather}
            disabled={isLoading}
            aria-label={isBn ? 'আবহাওয়া তথ্য রিফ্রেশ করুন' : 'Refresh weather data'}
            title={isBn ? 'রিফ্রেশ করুন' : 'Refresh Weather'}
          >
            <RefreshCw size={16} className={isLoading ? 'spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Coherent Location Banner (No contradictory dual GPS-gate + dashboard stacking) */}
      <div className="weather-location-bar" role="status">
        <div className="weather-location-meta">
          <MapPin size={16} className="text-emerald" aria-hidden="true" />
          <span>
            {hasSavedLocation
              ? (isBn ? `নির্বাচিত এলাকার আবহাওয়া: ${locationDisplay}` : `Showing forecast for: ${locationDisplay}`)
              : (isBn
                ? 'ডিফল্ট কেন্দ্র (বগুড়া কৃষি জোন) দেখানো হচ্ছে — আপনার এলাকার সঠিক তথ্যের জন্য জেলা বেছে নিন বা জিপিএস ব্যবহার করুন (ঐচ্ছিক)।'
                : 'Showing Bogura Agro Hub (default) — pick your district or enable GPS (optional) for local conditions.')}
          </span>
        </div>
        {!hasSavedLocation && onOpenGpsModal && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onOpenGpsModal}
          >
            {isBn ? 'এলাকা / জিপিএস ঠিক করুন' : 'Set District / GPS'}
          </button>
        )}
      </div>

      {/* Disease early warning for the field, from the forecast */}
      {hasSavedLocation && <DiseaseAlert language={language} gpsLocation={gpsLocation} />}

      {/* Initial Loading State (Includes Cold-Start Context) */}
      {isLoading && !weatherData && (
        <div className="weather-loading-skeleton mt-4" role="status" aria-live="polite">
          <RefreshCw size={22} className="spin text-emerald" aria-hidden="true" />
          <div>
            <strong>{isBn ? 'মাঠের আবহাওয়ার তথ্য আনা হচ্ছে...' : 'Fetching field weather data...'}</strong>
            <p className="weather-loading-sub">
              {isBn
                ? 'সার্ভার চালু হতে প্রথমবার কয়েক সেকেন্ড সময় লাগতে পারে।'
                : 'Initial connection or server wakeup may take a few seconds.'}
            </p>
          </div>
        </div>
      )}

      {/* Refreshing Strip When Previous Data Is Already Visible */}
      {isLoading && weatherData && (
        <div className="weather-refresh-strip" role="status" aria-live="polite">
          <RefreshCw size={15} className="spin" aria-hidden="true" />
          <span>
            {isBn ? `${locationDisplay}-এর সর্বশেষ আবহাওয়া হালনাগাদ হচ্ছে...` : `Updating weather for ${locationDisplay}...`}
          </span>
        </div>
      )}

      {/* API Error Panel (Non-Blocking With Retry) */}
      {fetchError && (
        <div className="scanner-error-panel mt-3" role="alert">
          <div className="scanner-error-body">
            <AlertTriangle size={20} className="text-danger flex-shrink-0" aria-hidden="true" />
            <div>
              <strong>{isBn ? 'আবহাওয়া তথ্য লোড করা যায়নি' : 'Weather Service Unavailable'}</strong>
              <p>{fetchError}</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={loadWeather} disabled={isLoading}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>{isBn ? 'পুনরায় চেষ্টা করুন' : 'Retry'}</span>
          </button>
        </div>
      )}

      {weatherData && (
        <div className="weather-sections-stack">

          {/* 1. Primary Weather Overview (Hierarchy: Temp & Condition First, Supporting Metrics Balanced) */}
          <section
            className="weather-hero-card"
            aria-label={isBn ? 'বর্তমান আবহাওয়া সংক্ষিপ্তসার' : 'Current Weather Overview'}
          >
            <div className="hero-left">
              <div className="weather-icon-large" aria-hidden="true">
                <span className="emoji-icon">{weatherData.conditionIcon || '⛅'}</span>
              </div>
              <div className="weather-main-details">
                <div className="temp-row">
                  <span className="current-temp">
                    {hasNumber(weatherData.temperature)
                      ? `${formatNum(weatherData.temperature)}°C`
                      : (isBn ? 'তথ্য নেই' : 'N/A')}
                  </span>
                  {hasNumber(weatherData.feelsLike) && (
                    <span className="feels-like">
                      {isBn
                        ? `অনুভূত তাপমাত্রা: ${formatNum(weatherData.feelsLike)}°C`
                        : `Feels like ${weatherData.feelsLike}°C`}
                    </span>
                  )}
                </div>
                <h4 className="weather-condition-title">
                  {weatherData.condition || (isBn ? 'আবহাওয়ার অবস্থা পাওয়া যায়নি' : 'Condition unavailable')}
                </h4>
                {weatherData.rainForecast && (
                  <p className="weather-rain-forecast">
                    <CloudRain size={15} aria-hidden="true" />
                    <span>{weatherData.rainForecast}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="hero-right-stats">
              <div className="stat-box">
                <span className="stat-label">
                  <Droplets size={14} aria-hidden="true" />
                  <span>{isBn ? 'আর্দ্রতা' : 'Humidity'}</span>
                </span>
                <strong className="stat-value">
                  {hasNumber(weatherData.humidity) ? `${formatNum(weatherData.humidity)}%` : (isBn ? 'নেই' : 'N/A')}
                </strong>
              </div>

              <div className="stat-box">
                <span className="stat-label">
                  <Wind size={14} aria-hidden="true" />
                  <span>{isBn ? 'বাতাসের গতি' : 'Wind'}</span>
                </span>
                <strong className="stat-value">
                  {hasNumber(weatherData.windSpeed)
                    ? `${formatNum(weatherData.windSpeed)} ${isBn ? 'কিমি/ঘণ্টা' : 'km/h'}`
                    : (isBn ? 'নেই' : 'N/A')}
                </strong>
              </div>

              <div className="stat-box">
                <span className="stat-label">
                  <CloudRain size={14} aria-hidden="true" />
                  <span>{isBn ? 'বৃষ্টির সম্ভাবনা' : 'Rain Prob.'}</span>
                </span>
                <strong className="stat-value">
                  {nextRainProb !== null ? `${formatNum(nextRainProb)}%` : (isBn ? 'পাওয়া যায়নি' : 'Unavailable')}
                </strong>
              </div>

              <div className="stat-box">
                <span className="stat-label">
                  <Clock size={14} aria-hidden="true" />
                  <span>{isBn ? 'আপডেট সময়' : 'Updated'}</span>
                </span>
                <strong className="stat-value">
                  {weatherData.updatedAt || (isBn ? 'পাওয়া যায়নি' : 'Unavailable')}
                </strong>
              </div>
            </div>
          </section>

          {/* 2. Central Priority Feature: Agricultural Spray Decision */}
          <section
            className={`spray-decision-card verdict-${sprayDecision.verdict}`}
            aria-labelledby="spray-verdict-heading"
          >
            <div className="spray-decision-top">
              <div className="spray-decision-title-wrap">
                <span className="spray-decision-kicker">
                  <FlaskConical size={15} aria-hidden="true" />
                  <span>{isBn ? 'প্রধান সিদ্ধান্ত সহায়তা: বালাইনাশক স্প্রে পরামর্শ' : 'Primary Decision Support: Spray Advisory'}</span>
                </span>
                <h3 id="spray-verdict-heading" className="spray-decision-heading">
                  {sprayDecision.title}
                </h3>
              </div>

              <span className={`spray-verdict-pill verdict-${sprayDecision.verdict}`}>
                {sprayDecision.verdict === 'suitable' && <CheckCircle2 size={15} aria-hidden="true" />}
                {sprayDecision.verdict === 'caution' && <AlertTriangle size={15} aria-hidden="true" />}
                {sprayDecision.verdict === 'avoid' && <ShieldAlert size={15} aria-hidden="true" />}
                {sprayDecision.verdict === 'insufficient' && <HelpCircle size={15} aria-hidden="true" />}
                <span>{sprayDecision.badgeLabel}</span>
              </span>
            </div>

            <p className="spray-decision-reason">{sprayDecision.reason}</p>
            <p className="spray-decision-guidance">
              <strong>{isBn ? 'করণীয়: ' : 'Action: '}</strong>
              <span>{sprayDecision.guidance}</span>
            </p>

            {sprayDecision.factors.length > 0 && (
              <div className="spray-factors-grid">
                {sprayDecision.factors.map((f, idx) => (
                  <div key={idx} className="spray-factor-chip">
                    <span className="factor-label">{f.label}</span>
                    <strong className="factor-val">{f.value}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="spray-safety-disclaimer">
              <Info size={15} className="flex-shrink-0" aria-hidden="true" />
              <span>
                {isBn
                  ? 'এখানে ব্যবহৃত বাতাস (> ১৫ কিমি/ঘণ্টা), ৬ ঘণ্টা বৃষ্টির সম্ভাবনা ও তাপমাত্রা (≥ ৩৫°C) সাধারণ কৃষি নির্দেশক—কোনো নির্দিষ্ট বালাইনাশকের নিজস্ব সীমা নয়। এটি শতভাগ স্প্রে নিরাপত্তা নিশ্চিত করে না; প্রয়োগের আগে অনুমোদিত প্যাকেটের লেবেল ও স্থানীয় কৃষি কর্মকর্তার (SAAO) পরামর্শ অনুসরণ করুন।'
                  : 'Numeric checks above (wind > 15 km/h, rain within 6 hours, temperature >= 35°C) are general advisory indicators only—not product-specific limits. Always verify pesticide label instructions and local agricultural extension guidance.'}
              </span>
            </div>
          </section>

          {/* 3. Connected Crop Disease Diagnosis Context (Only When Arriving With Active Diagnosis) */}
          {diagnosis && (
            <section className="diagnosis-treatment-box" aria-labelledby="weather-dx-heading">
              <div className="diagnosis-box-header">
                <Leaf size={20} className="text-emerald flex-shrink-0" aria-hidden="true" />
                <div>
                  <h4 id="weather-dx-heading">
                    {diagnosis.isHealthy
                      ? (isBn
                        ? `রোগ নির্ণয় প্রেক্ষাপট: ${diagnosis.cropType && diagnosis.cropType !== 'Auto-Detect' ? diagnosis.cropType : 'ফসল'} (রোগের লক্ষণ পাওয়া যায়নি)`
                        : `Diagnosis Context: ${diagnosis.cropType && diagnosis.cropType !== 'Auto-Detect' ? diagnosis.cropType : 'Crop'} — No disease detected`)
                      : (() => {
                        const cleanDxName = cleanDiagnosisName(diagnosis.name);
                        const hasCrop = diagnosis.cropType && diagnosis.cropType !== 'Auto-Detect';
                        return isBn
                          ? `রোগ নির্ণয় প্রেক্ষাপট: ${cleanDxName}${hasCrop ? ` (${diagnosis.cropType})` : ''}`
                          : `Linked Diagnosis: ${cleanDxName}${hasCrop ? ` (${diagnosis.cropType})` : ''}`;
                      })()}
                  </h4>
                  <p className="subtext">
                    {diagnosis.isHealthy
                      ? (isBn ? 'রাসায়নিক স্প্রে প্রয়োজন নেই—আবহাওয়া অনুযায়ী প্রতিরোধমূলক পরিচর্যা বজায় রাখুন।' : 'No pesticide spray required; follow routine preventive field care.')
                      : sprayDecision.verdict === 'avoid'
                        ? (isBn
                          ? 'শনাক্তকৃত রোগের স্প্রে পরামর্শ থাকা সত্ত্বেও বর্তমান বৃষ্টির ঝুঁকির কারণে এই মুহূর্তে স্প্রে স্থগিত রাখুন।'
                          : 'A foliar treatment is linked to your diagnosis, but current rain conditions require delaying spray until foliage dries.')
                        : sprayDecision.verdict === 'caution'
                          ? (isBn
                            ? 'রোগ প্রতিকারের স্প্রে দেওয়ার আগে বাতাস ও তাপমাত্রার সতর্কতা মেনে শান্ত সময়ে প্রয়োগ করুন।'
                            : 'Apply treatment from your diagnosis only during calm hours due to current caution factors.')
                          : (isBn
                            ? 'শনাক্তকৃত রোগের স্প্রে ও বর্তমান অনুকূল আবহাওয়া অনুযায়ী প্রদত্ত নির্দেশনা নিচে দেখানো হলো।'
                            : 'Treatment context from your diagnosis alongside today’s favorable spray window.')}
                  </p>
                </div>
              </div>

              {(diagnosis.sprayAdvice || (diagnosis.phiDays > 0 && !diagnosis.isHealthy)) && (
                <div className="weather-dx-meta">
                  {diagnosis.sprayAdvice && (
                    <div className="spray-advice-strip">
                      <Clock size={16} className="spray-advice-icon" aria-hidden="true" />
                      <div className="spray-advice-body">
                        <strong>{isBn ? 'রোগভিত্তিক স্প্রে নির্দেশনা: ' : 'Diagnostic Spray Note: '}</strong>
                        <span>{diagnosis.sprayAdvice}</span>
                      </div>
                    </div>
                  )}
                  {diagnosis.phiDays > 0 && !diagnosis.isHealthy && (
                    <span className="phi-badge">
                      {isBn
                        ? `ফসল কাটার নিরাপদ বিরতি (PHI): ${formatNum(diagnosis.phiDays)} দিন`
                        : `Pre-Harvest Interval (PHI): ${diagnosis.phiDays} Days`}
                    </span>
                  )}
                </div>
              )}

              {(diagnosis.organicRemedy || (diagnosis.chemicalRemedy && !diagnosis.isHealthy)) && (
                <div className="grid-2 remedy-grid mt-3">
                  {diagnosis.organicRemedy && (
                    <div className="remedy-card organic">
                      <div className="remedy-title">
                        <Leaf size={17} className="text-emerald" aria-hidden="true" />
                        <span>{isBn ? 'জৈব ও পরিচর্যা নির্দেশনা' : 'Organic & Cultural Care'}</span>
                      </div>
                      <p className="remedy-body-text">{diagnosis.organicRemedy}</p>
                    </div>
                  )}
                  {diagnosis.chemicalRemedy && !diagnosis.isHealthy && (
                    <div className="remedy-card chemical">
                      <div className="remedy-title">
                        <FlaskConical size={17} className="text-blue" aria-hidden="true" />
                        <span>{isBn ? 'রাসায়নিক প্রতিকার সারসংক্ষেপ' : 'Linked Chemical Summary'}</span>
                      </div>
                      <p className="remedy-body-text">{diagnosis.chemicalRemedy}</p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 4. Weather-Based Irrigation Section (Honest Weather Estimation Disclaimer) */}
          {irrigationInsight && (
            <section className={`irrigation-section-card tone-${irrigationInsight.tone}`} aria-labelledby="irrigation-heading">
              <div className="irrigation-header">
                <div>
                  <span className="irrigation-source-pill">
                    {isBn
                      ? 'আবহাওয়াভিত্তিক সেচ অনুমান (মাটির সেন্সর পরিমাপ নয়)'
                      : 'Weather-Based Irrigation Estimate (Not a Direct Soil Sensor)'}
                  </span>
                  <h3 id="irrigation-heading" className="irrigation-title">
                    {isBn ? 'সেচ ব্যবস্থাপনা ও পানির চাহিদা' : 'Irrigation Management Guidance'}
                  </h3>
                </div>
                <span className={`irrigation-status-badge tone-${irrigationInsight.tone}`}>
                  {irrigationInsight.statusLabel}
                </span>
              </div>

              <div className="irrigation-body-grid">
                <div>
                  <span className="irrigation-sub-label">{isBn ? 'প্রস্তাবিত পদক্ষেপ' : 'Recommended Action'}</span>
                  <p className="irrigation-action-text">{irrigationInsight.action}</p>
                </div>
                <div>
                  <span className="irrigation-sub-label">{isBn ? 'আবহাওয়াভিত্তিক কারণ ও ব্যাখ্যা' : 'Weather Basis & Explanation'}</span>
                  <p className="irrigation-reason-text">{irrigationInsight.reason}</p>
                </div>
              </div>
            </section>
          )}

          {/* 5. Condition-Specific Agronomic Recommendations */}
          {agronomicRecommendations.length > 0 && (
            <section className="agro-advisories-section" aria-labelledby="recs-heading">
              <div className="section-header-advisory mb-3">
                <h3 id="recs-heading" className="section-title">
                  <Leaf size={19} className="text-emerald" aria-hidden="true" />
                  <span>{isBn ? 'আবহাওয়া অনুযায়ী প্রাসঙ্গিক কৃষি পরামর্শ' : 'Condition-Relevant Agricultural Recommendations'}</span>
                </h3>
                <span className="section-advisory-count">
                  {isBn ? `${formatNum(agronomicRecommendations.length)}টি প্রাসঙ্গিক বিষয়` : `${agronomicRecommendations.length} Active Topics`}
                </span>
              </div>

              <div className="agro-recommendations-grid">
                {agronomicRecommendations.map((rec) => {
                  const IconComp = rec.icon;
                  return (
                    <article key={rec.id} className={`advisory-card-premium status-${rec.status}`}>
                      <div className="advisory-header-row">
                        <div className="advisory-title-group">
                          <span className={`advisory-icon-circle status-${rec.status}`}>
                            <IconComp size={18} aria-hidden="true" />
                          </span>
                          <div>
                            <h4 className="advisory-title">{rec.category}</h4>
                            <span className="advisory-timeframe">{rec.timeframe}</span>
                          </div>
                        </div>
                        <span className={`advisory-status-pill status-${rec.status}`}>
                          {rec.statusLabel}
                        </span>
                      </div>

                      <div className="advisory-detail-rows">
                        <div className="advisory-detail-row">
                          <span className="detail-label">{isBn ? 'আবহাওয়ার অবস্থা:' : 'Weather Condition:'}</span>
                          <span>{rec.condition}</span>
                        </div>
                        <div className="advisory-detail-row">
                          <span className="detail-label">{isBn ? 'প্রস্তাবিত কাজ:' : 'Recommended Action:'}</span>
                          <strong>{rec.action}</strong>
                        </div>
                        <div className="advisory-detail-row">
                          <span className="detail-label">{isBn ? 'কারণ:' : 'Why:'}</span>
                          <span>{rec.reason}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. Disaster & Climate Early Alerts (Forecast Warnings, Never Confirmed Disasters) */}
          {disasterItems.length > 0 && (
            <section className="disaster-risk-section" aria-labelledby="disaster-heading">
              <div className="section-header-advisory mb-3">
                <h3 id="disaster-heading" className="section-title">
                  <ShieldAlert size={19} className="text-emerald" aria-hidden="true" />
                  <span>{isBn ? 'দুর্যোগ ও চরম আবহাওয়ার আগাম পূর্বাভাস' : 'Forecast-Based Climate & Extreme Weather Alerts'}</span>
                </h3>
                <span className="disaster-forecast-tag">
                  {isBn ? 'পূর্বাভাসভিত্তিক সতর্কতা (নিশ্চিত দুর্যোগ নয়)' : 'Forecast Warning (Not a Confirmed Disaster)'}
                </span>
              </div>

              <div className="disaster-cards-grid">
                {disasterItems.map((item) => {
                  const IconComp = item.icon;
                  return (
                    <article key={item.key} className={`disaster-alert-card severity-${item.severity.level}`}>
                      <div className="disaster-card-top">
                        <div className="disaster-card-title-wrap">
                          <IconComp size={18} aria-hidden="true" />
                          <h4>{item.raw.title}</h4>
                        </div>
                        <span className={`disaster-severity-pill severity-${item.severity.level}`}>
                          {item.severity.label}
                        </span>
                      </div>

                      <div className="disaster-card-rows">
                        <div>
                          <span className="disaster-row-label">{isBn ? '১. কী ঘটতে পারে:' : '1. What is happening:'}</span>
                          <p>{item.raw.desc}</p>
                        </div>
                        <div>
                          <span className="disaster-row-label">{isBn ? '২. কোন কৃষি কাজে প্রভাব পড়বে:' : '2. Affected farm activities:'}</span>
                          <p>{item.affected}</p>
                        </div>
                        <div className="disaster-action-box">
                          <span className="disaster-row-label">{isBn ? '৩. করণীয় সতর্কতা:' : '3. Precautions to consider:'}</span>
                          <p>{item.raw.action}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 7. Hourly & 5-Day Forecasts (Compact, Bilingual, Honest Missing States) */}
          {hasPartialForecast && (
            <div className="alert-strip info" role="note">
              <Info size={17} aria-hidden="true" />
              <span>
                {isBn
                  ? 'আংশিক পূর্বাভাস: এই মুহূর্তে ঘণ্টাভিত্তিক বা ৫-দিনের পূর্ণাঙ্গ পূর্বাভাস পাওয়া যায়নি; কেবল উপলব্ধ তথ্য দেখানো হচ্ছে।'
                  : 'Partial weather notice: Hourly or 5-day extended forecast arrays were not returned in this response; only available metrics are shown.'}
              </span>
            </div>
          )}

          <section className="hourly-forecast-section" aria-labelledby="hourly-heading">
            <div className="section-header-sub">
              <h3 id="hourly-heading" className="forecast-section-title">
                <Clock size={18} className="text-emerald" aria-hidden="true" />
                <span>{isBn ? 'আগামী ২৪ ঘণ্টার সংক্ষিপ্ত পূর্বাভাস' : 'Next 24 Hours Forecast'}</span>
              </h3>
              {hourlyList.length > 0 && (
                <span className="scroll-hint-text">{isBn ? 'পাশে স্ক্রোল করুন' : 'Scroll horizontally'}</span>
              )}
            </div>

            {hourlyList.length > 0 ? (
              <div className="hourly-strip-scroll">
                {hourlyList.map((hour, idx) => (
                  <div key={idx} className="hourly-card">
                    <span className="hour-time">{hour.time}</span>
                    <span className="hour-icon" aria-hidden="true">{hour.icon || '⛅'}</span>
                    <strong className="hour-temp">
                      {hasNumber(hour.temp) ? `${formatNum(hour.temp)}°` : '—'}
                    </strong>
                    <div className="hour-meta">
                      <span className="hour-rain" title={isBn ? 'বৃষ্টির সম্ভাবনা' : 'Rain probability'}>
                        <CloudRain size={12} aria-hidden="true" />
                        {hasNumber(hour.rainProb) ? `${formatNum(hour.rainProb)}%` : '—'}
                      </span>
                      <span className="hour-hum" title={isBn ? 'আর্দ্রতা' : 'Humidity'}>
                        <Droplets size={12} aria-hidden="true" />
                        {hasNumber(hour.humidity) ? `${formatNum(hour.humidity)}%` : '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="forecast-unavailable-box">
                {isBn ? 'আগামী ২৪ ঘণ্টার ঘণ্টাভিত্তিক পূর্বাভাস এই মুহূর্তে পাওয়া যায়নি।' : 'Hourly forecast data is currently unavailable.'}
              </div>
            )}
          </section>

          <section className="daily-forecast-section" aria-labelledby="daily-heading">
            <div className="section-header-sub">
              <h3 id="daily-heading" className="forecast-section-title">
                <Calendar size={18} className="text-emerald" aria-hidden="true" />
                <span>{isBn ? 'আগামী ৫ দিনের কৃষি আবহাওয়া পূর্বাভাস' : '5-Day Agricultural Forecast'}</span>
              </h3>
            </div>

            {dailyList.length > 0 ? (
              <div className="daily-grid-cards">
                {dailyList.map((day, idx) => (
                  <div key={idx} className={`daily-card ${idx === 0 ? 'today' : ''}`}>
                    <div className="daily-card-header">
                      <strong className="day-name">{day.day}</strong>
                      <span className="day-date">
                        {day.date ? formatNum(day.date.split('-').slice(1).join('/')) : '—'}
                      </span>
                    </div>
                    <div className="daily-icon-wrap">
                      <span className="daily-icon" aria-hidden="true">{day.icon || '⛅'}</span>
                      <span className="daily-condition">{day.condition || (isBn ? 'তথ্য নেই' : 'Unavailable')}</span>
                    </div>
                    <div className="daily-temp-row">
                      <span className="max-temp" title={isBn ? 'সর্বোচ্চ তাপমাত্রা' : 'Max temp'}>
                        {hasNumber(day.maxTemp) ? `${formatNum(day.maxTemp)}°` : '—'}
                      </span>
                      <span className="temp-divider" aria-hidden="true">/</span>
                      <span className="min-temp" title={isBn ? 'সর্বনিম্ন তাপমাত্রা' : 'Min temp'}>
                        {hasNumber(day.minTemp) ? `${formatNum(day.minTemp)}°C` : '—'}
                      </span>
                    </div>
                    <div className="daily-rain-row">
                      <span className="daily-rain-prob">
                        <CloudRain size={13} aria-hidden="true" />
                        {hasNumber(day.rainProb)
                          ? `${formatNum(day.rainProb)}% ${isBn ? 'বৃষ্টি' : 'Rain'}`
                          : (isBn ? 'তথ্য নেই' : 'N/A')}
                      </span>
                      {hasNumber(day.precipMm) && day.precipMm > 0 && (
                        <span className="daily-precip-sum">
                          {formatNum(day.precipMm)} {isBn ? 'মিমি' : 'mm'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="forecast-unavailable-box">
                {isBn ? 'আগামী ৫ দিনের আবহাওয়া পূর্বাভাস এই মুহূর্তে পাওয়া যায়নি।' : '5-day forecast data is currently unavailable.'}
              </div>
            )}
          </section>

          {/* 8. NASA POWER Satellite Agro-Climate & Solar Irradiance Telemetry */}
          {weatherData.nasaPower && (
            <section className="ws-alert ws-alert-info" aria-labelledby="nasa-power-heading" style={{ flexDirection: 'column', gap: '0.6rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', width: '100%' }}>
                <h3 id="nasa-power-heading" style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: 'var(--onkur-forest)' }}>
                  <Sun size={17} aria-hidden="true" />
                  <span>{isBn ? 'NASA POWER স্যাটেলাইট সৌর ও মাটি পর্যবেক্ষণ' : 'NASA POWER Satellite Agro-Solar Telemetry'}</span>
                </h3>
                <span className="text-xs" style={{ color: 'var(--onkur-text-secondary)', fontWeight: 600 }}>
                  {weatherData.nasaPower.latestDate ? `${isBn ? 'সর্বশেষ পাঠ: ' : 'Latest: '}${formatNum(weatherData.nasaPower.latestDate)}` : weatherData.nasaPower.source}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem 1.5rem', fontSize: '0.9rem' }}>
                {weatherData.nasaPower.solarIrradianceMj != null && (
                  <span>
                    <strong>{isBn ? 'সৌর বিকিরণ: ' : 'Solar Irradiance: '}</strong>
                    {formatNum(weatherData.nasaPower.solarIrradianceMj)} MJ/m²/day
                  </span>
                )}
                {weatherData.nasaPower.soilWetnessPct != null && (
                  <span>
                    <strong>{isBn ? 'উপরিভাগের মাটির আর্দ্রতা: ' : 'Topsoil Wetness: '}</strong>
                    {formatNum(weatherData.nasaPower.soilWetnessPct)}%
                  </span>
                )}
                {weatherData.nasaPower.temp2m != null && (
                  <span>
                    <strong>{isBn ? 'স্যাটেলাইট ২মি তাপমাত্রা: ' : 'Satellite 2m Temp: '}</strong>
                    {formatNum(weatherData.nasaPower.temp2m)}°C
                  </span>
                )}
              </div>
              {weatherData.nasaPower.agroSummary && (
                <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.55, color: 'var(--onkur-text)' }}>
                  {weatherData.nasaPower.agroSummary}
                </p>
              )}
            </section>
          )}

          {/* Optional Scan CTA When No Diagnosis Context Is Active */}
          {!diagnosis && setActiveTab && (
            <div className="scan-invitation-banner">
              <div className="invite-content">
                <div className="invite-icon" aria-hidden="true">
                  <Camera size={24} className="text-emerald" />
                </div>
                <div className="invite-text">
                  <h4>{isBn ? 'ফসলে রোগবালাই সন্দেহ হলে ছবি পরীক্ষা করুন' : 'Spotted crop symptoms? Analyze a photo'}</h4>
                  <p>
                    {isBn
                      ? 'আক্রান্ত পাতা বা ফলের ছবি আপলোড করলে আবহাওয়ার সাথে মিলিয়ে রোগের বিবরণ ও স্প্রে পরামর্শ দেখা যাবে।'
                      : 'Upload an affected leaf or fruit photo to pair diagnostic notes with your local spray advisory.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveTab('task2')}
              >
                <span>{isBn ? 'ফসলের রোগ নির্ণয় করুন' : 'Open Disease Diagnosis'}</span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
