import React, { useState } from 'react';
import { Sprout, Calculator, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function FertilizerCalculator({ language }) {
  const [crop, setCrop] = useState('potato');
  const [landSize, setLandSize] = useState('10'); // in Decimals (শতক)
  const [soilType, setSoilType] = useState('loam');

  const toDigits = (num) => {
    if (language !== 'bn') return String(num);
    const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return String(num).replace(/[0-9]/g, (d) => bn[d]);
  };

  // "1.2 কেজি", or grams below 1 kg so a small plot never shows "0.0 kg"
  const amount = (kg) => {
    if (kg < 1) {
      const g = Math.max(10, Math.round((kg * 1000) / 10) * 10);
      return `${toDigits(g)} ${language === 'bn' ? 'গ্রাম' : 'g'}`;
    }
    return `${toDigits(kg.toFixed(1))} ${language === 'bn' ? 'কেজি' : 'kg'}`;
  };

  const calculateFertilizer = () => {
    const decimals = parseFloat(landSize);
    // 0, empty or negative land: no dose (it used to fall back to 10 decimals silently)
    if (!Number.isFinite(decimals) || decimals <= 0) return null;

    // kg per decimal (1 decimal = 0.00405 ha), from the usual BARI / BRRI rates per hectare:
    // potato  urea 250-350, TSP 150-220, MOP 250-300, zinc sulphate 8-14 kg/ha
    // Boro rice  urea ~250-270, TSP 75-90, MOP 100-106, zinc sulphate 7-10 kg/ha
    // tomato  urea ~300-370, TSP 200-450, MOP 210-250, zinc sulphate ~10 kg/ha
    const RATES = {
      potato: { urea: 1.2, tsp: 0.8, mop: 1.1, zinc: 0.04 },
      rice: { urea: 1.05, tsp: 0.35, mop: 0.42, zinc: 0.03 },
      tomato: { urea: 1.5, tsp: 1.0, mop: 0.95, zinc: 0.04 },
    };
    const rate = RATES[crop] || RATES.potato;
    let ureaBase = rate.urea;
    const tspBase = rate.tsp;
    const mopBase = rate.mop;

    if (soilType === 'sandy') {
      ureaBase *= 1.15; // Requires slightly more urea due to leaching
    }

    return {
      urea: decimals * ureaBase,
      tsp: decimals * tspBase,
      mop: decimals * mopBase,
      zinc: decimals * rate.zinc
    };
  };

  const result = calculateFertilizer();

  return (
    <div className="card task-card">
      <div className="card-header">
        <Calculator color="#059669" size={24} />
        <h2>{language === 'bn' ? 'মাটি ও সার মাত্রা ক্যালকুলেটর' : 'Soil & Fertilizer Dosage Calculator'}</h2>
      </div>

      <p className="card-desc">
        {language === 'bn'
          ? 'আপনার জমির পরিমাণ ও মাটির ধরণ অনুযায়ী সঠিক সার (ইউরিয়া, টিএসপি, পটাশ) নির্ধারণ করুন।'
          : 'Calculate exact N-P-K fertilizer requirements (Urea, TSP, Potash) based on land size and soil type.'}
      </p>

      <div className="grid-2">
        <div className="form-group">
          <label className="input-label">{language === 'bn' ? 'শস্য নির্বাচন করুন' : 'Select Crop'}</label>
          <select className="input-field" value={crop} onChange={(e) => setCrop(e.target.value)}>
            <option value="potato">{language === 'bn' ? 'আলু (Potato)' : 'Potato'}</option>
            <option value="rice">{language === 'bn' ? 'ধান (Rice)' : 'Rice'}</option>
            <option value="tomato">{language === 'bn' ? 'টমেটো (Tomato)' : 'Tomato'}</option>
          </select>
        </div>

        <div className="form-group">
          <label className="input-label">{language === 'bn' ? 'জমির পরিমাণ (শতক / Decimal)' : 'Land Size (Decimals)'}</label>
          <input 
            type="number" 
            className="input-field"
            value={landSize}
            onChange={(e) => setLandSize(e.target.value)}
            placeholder="e.g. 10"
            min="0"
            step="any"
          />
        </div>

        <div className="form-group full-width">
          <label className="input-label">{language === 'bn' ? 'মাটির ধরণ' : 'Soil Type'}</label>
          <select className="input-field" value={soilType} onChange={(e) => setSoilType(e.target.value)}>
            <option value="loam">{language === 'bn' ? 'দোআঁশ মাটি (Loam Soil - Ideal)' : 'Loam Soil'}</option>
            <option value="clay">{language === 'bn' ? 'এটেল মাটি (Clay Soil)' : 'Clay Soil'}</option>
            <option value="sandy">{language === 'bn' ? 'বেলে মাটি (Sandy Soil)' : 'Sandy Soil'}</option>
          </select>
        </div>
      </div>

      {/* Calculated Fertilizer Result Card */}
      <div className="result-box mt-4">
        <div className="result-header">
          <CheckCircle2 color="#059669" size={22} />
          <h4>{language === 'bn' ? 'সুপারিশকৃত সারের পরিমাণ' : 'Recommended Fertilizer Dosage'}</h4>
        </div>

        {!result ? (
          <p className="text-muted mt-3">
            {language === 'bn'
              ? 'সারের পরিমাণ দেখতে জমির পরিমাণ শতকে লিখুন (০-এর বেশি)।'
              : 'Enter your land size in decimals (more than 0) to see the dose.'}
          </p>
        ) : (
        <div className="grid-4 mt-3">
          <div className="stat-card">
            <div className="stat-icon green"><Sprout size={20} /></div>
            <div>
              <h3>{amount(result.urea)}</h3>
              <p>{language === 'bn' ? 'ইউরিয়া (Urea)' : 'Urea (N)'}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon amber"><Sprout size={20} /></div>
            <div>
              <h3>{amount(result.tsp)}</h3>
              <p>{language === 'bn' ? 'টিএসপি (TSP)' : 'TSP (P)'}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon blue"><Sprout size={20} /></div>
            <div>
              <h3>{amount(result.mop)}</h3>
              <p>{language === 'bn' ? 'এমওপি/পটাশ (MOP)' : 'MOP Potash (K)'}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon emerald"><Sprout size={20} /></div>
            <div>
              <h3>{amount(result.zinc)}</h3>
              <p>{language === 'bn' ? 'জিংক সালফেট (Zinc)' : 'Zinc Sulphate'}</p>
            </div>
          </div>
        </div>
        )}
        {result && (
          <p className="text-muted mt-3" style={{ fontSize: '0.85rem' }}>
            {language === 'bn'
              ? 'হিসাবটি BARI ও BRRI-র প্রচলিত সুপারিশের ভিত্তিতে। মাটি পরীক্ষা করালে বা স্থানীয় উপসহকারী কৃষি কর্মকর্তা অন্য মাত্রা বললে সেটাই মানুন।'
              : 'Based on the usual BARI and BRRI recommendations. If a soil test or your local agriculture officer gives a different dose, follow that.'}
          </p>
        )}
      </div>
    </div>
  );
}
