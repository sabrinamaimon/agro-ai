import { useState, useEffect, useMemo, useRef } from 'react';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  RefreshCw,
  ShoppingBag,
  PlusCircle,
  MapPin,
  Tag,
  Info,
  X,
  BarChart3,
  Store
} from 'lucide-react';
import { checkMarketAnomaly, fetchMarketBenchmarks } from '../services/api';

const EXAMPLE_DEMO_LISTINGS = [
  {
    id: 'demo-1',
    titleBn: 'নমুনা: ডায়মন্ড আলু (পাইকারি প্রদর্শনী)',
    titleEn: 'Sample: Diamond Potato (Wholesale Example)',
    category: 'vegetable',
    quantityBn: '৫০ মণ (নমুনা)',
    quantityEn: '50 Maund (Sample)',
    priceBn: '৳২২ / কেজি',
    priceEn: '৳22 / kg',
    locationBn: 'গাবতলী, বগুড়া',
    locationEn: 'Gabtoli, Bogura',
    sellerBn: 'নমুনা বিক্রেতা (ডেমো)',
    sellerEn: 'Demo Seller Preview',
    isExample: true,
    isLocalDraft: false
  },
  {
    id: 'demo-2',
    titleBn: 'নমুনা: ব্রি ধান-২৮ বীজ (প্রদর্শনী)',
    titleEn: 'Sample: BRRI Dhan-28 Seed (Example)',
    category: 'seed',
    quantityBn: '২৫ বস্তা (নমুনা)',
    quantityEn: '25 Bags (Sample)',
    priceBn: '৳৫৫০ / বস্তা',
    priceEn: '৳550 / Bag',
    locationBn: 'রংপুর সদর',
    locationEn: 'Rangpur Sadar',
    sellerBn: 'নমুনা বীজ ঘর (ডেমো)',
    sellerEn: 'Demo Seed Store',
    isExample: true,
    isLocalDraft: false
  },
  {
    id: 'demo-3',
    titleBn: 'নমুনা: হিমসাগর আম (মৌসুমি প্রদর্শনী)',
    titleEn: 'Sample: Himsagar Mango (Seasonal Example)',
    category: 'fruit',
    quantityBn: '১০০ মণ (নমুনা)',
    quantityEn: '100 Maund (Sample)',
    priceBn: '৳৮৫ / কেজি',
    priceEn: '৳85 / kg',
    locationBn: 'শিবগঞ্জ, চাঁপাইনবাবগঞ্জ',
    locationEn: 'Shibganj, Chapainawabganj',
    sellerBn: 'নমুনা বাগান মালিক (ডেমো)',
    sellerEn: 'Demo Orchard Preview',
    isExample: true,
    isLocalDraft: false
  }
];

function toBengaliDigits(val) {
  if (val === null || val === undefined) return '';
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val).replace(/\d/g, (d) => bn[parseInt(d, 10)]);
}

function localizeUnit(unit, isBn) {
  const raw = String(unit || '').trim();
  if (!raw) return isBn ? 'কেজি' : 'kg';
  if (isBn) {
    return raw.replace(/BDT\/kg/gi, 'কেজি').replace(/\bkg\b/gi, 'কেজি');
  }
  return raw.replace(/কেজি/g, 'kg').replace(/BDT\//gi, '');
}

const RETAIL_SOURCE_EN_MAP = new Map(
  [
    ['আধুনিক সুপারশপ ও খুচরা বাজার', 'Modern Supermarkets & Retail Markets'],
    ['আধুনিক সুপারশপ ও কাঁচাবাজার', 'Modern Supermarkets & Kitchen Markets'],
    ['খুচরা সুপারশপ (মিনিকেট চাল)', 'Retail Supermarkets (Miniket Rice)'],
    ['খুচরা সুপারশপ (প্যাকেট আটা)', 'Retail Supermarkets (Packaged Flour)'],
    ['কৃষি বিপণন অধিদপ্তর ও পাইকারি আড়ত', 'Department of Agricultural Marketing (DAM) & Wholesale Markets'],
    ['খুচরা সুপারশপ (প্যাকেটজাত)', 'Retail Supermarkets (Packaged)']
  ].map(([bn, en]) => [bn.trim().normalize('NFC'), en])
);

function localizeRetailSource(source, isBn) {
  const raw = String(source || '').trim();
  if (!raw) {
    return isBn ? 'উল্লেখ নেই' : 'Not provided';
  }
  if (isBn) {
    return raw;
  }
  const normalized = raw.normalize('NFC');
  if (RETAIL_SOURCE_EN_MAP.has(normalized)) {
    return RETAIL_SOURCE_EN_MAP.get(normalized);
  }
  return raw;
}

function getCategoryLabel(category, isBn) {
  if (category === 'vegetable') return isBn ? 'তাজা সবজি' : 'Fresh Vegetables';
  if (category === 'fruit') return isBn ? 'মৌসুমি ফল' : 'Seasonal Fruits';
  return isBn ? 'বীজ ও চারা' : 'Seeds & Seedlings';
}

export default function PriceChecker({ language, cropType, onPriceCheckComplete }) {
  const isBn = language === 'bn';
  const fmtNum = (val) => (isBn ? toBengaliDigits(val) : String(val));

  const [activeMarketView, setActiveMarketView] = useState('checker'); // 'checker' | 'marketplace'
  const [benchmarks, setBenchmarks] = useState([]);
  const [benchmarksLoading, setBenchmarksLoading] = useState(true);
  const [benchmarksError, setBenchmarksError] = useState(null);

  const [selectedCropId, setSelectedCropId] = useState('');
  const [offeredPrice, setOfferedPrice] = useState('');
  const [formValidationError, setFormValidationError] = useState(null);
  const [checkingPrice, setCheckingPrice] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [priceAnalysis, setPriceAnalysis] = useState(null);

  // FarmMarket state (explicitly separated into Session Drafts & Optional Demo Examples; zero fake phone/verified claims)
  const [marketFilter, setMarketFilter] = useState('all');
  const [showSampleListings, setShowSampleListings] = useState(false);
  const [localListings, setLocalListings] = useState([]);
  const [showAddListing, setShowAddListing] = useState(false);
  const [listingFormError, setListingFormError] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('vegetable');
  const [newQty, setNewQty] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newLoc, setNewLoc] = useState('');
  const [newSeller, setNewSeller] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const draftCounterRef = useRef(0);

  const applyBenchmarkResponse = (data) => {
    if (!Array.isArray(data) || data.length === 0) {
      setBenchmarks([]);
      setBenchmarksError(
        isBn
          ? 'বাজার বেঞ্চমার্ক তালিকা এই মুহূর্তে খালি রয়েছে।'
          : 'Market benchmark catalog is currently empty.'
      );
      return;
    }
    setBenchmarks(data);
    setSelectedCropId((prevId) => {
      if (prevId && data.some((b) => b.id === prevId)) {
        return prevId;
      }
      if (cropType) {
        const lower = cropType.toLowerCase();
        const matched = data.find(
          (b) =>
            b.crop.toLowerCase().includes(lower) ||
            lower.includes(b.id.toLowerCase()) ||
            (b.name_en && lower.includes(b.name_en.toLowerCase())) ||
            (b.name_bn && cropType.includes(b.name_bn))
        );
        if (matched) return matched.id;
      }
      return data[0].id;
    });
  };

  const loadBenchmarks = async () => {
    setBenchmarksLoading(true);
    setBenchmarksError(null);
    try {
      const data = await fetchMarketBenchmarks(language);
      applyBenchmarkResponse(data);
    } catch (err) {
      console.error('Failed to fetch market benchmarks:', err);
      setBenchmarksError(
        isBn
          ? 'বাজার বেঞ্চমার্ক তথ্য লোড করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
          : 'Could not load market benchmark data. Check your connection and retry.'
      );
    } finally {
      setBenchmarksLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    fetchMarketBenchmarks(language)
      .then((data) => {
        if (!active) return;
        setBenchmarksError(null);
        if (!Array.isArray(data) || data.length === 0) {
          setBenchmarks([]);
          setBenchmarksError(
            isBn
              ? 'বাজার বেঞ্চমার্ক তালিকা এই মুহূর্তে খালি রয়েছে।'
              : 'Market benchmark catalog is currently empty.'
          );
        } else {
          setBenchmarks(data);
          setSelectedCropId((prevId) => {
            if (prevId && data.some((b) => b.id === prevId)) return prevId;
            if (cropType) {
              const lower = cropType.toLowerCase();
              const matched = data.find(
                (b) =>
                  b.crop.toLowerCase().includes(lower) ||
                  lower.includes(b.id.toLowerCase()) ||
                  (b.name_en && lower.includes(b.name_en.toLowerCase())) ||
                  (b.name_bn && cropType.includes(b.name_bn))
              );
              if (matched) return matched.id;
            }
            return data[0].id;
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to fetch market benchmarks:', err);
        setBenchmarksError(
          isBn
            ? 'বাজার বেঞ্চমার্ক তথ্য লোড করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'Could not load market benchmark data. Check your connection and retry.'
        );
      })
      .finally(() => {
        if (active) setBenchmarksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [language, cropType, isBn]);

  const activeBenchmark = useMemo(() => {
    if (!benchmarks.length) return null;
    return benchmarks.find((b) => b.id === selectedCropId) || benchmarks[0];
  }, [benchmarks, selectedCropId]);

  const handleSelectCrop = (cropId) => {
    if (cropId === selectedCropId) return;
    setSelectedCropId(cropId);
    setPriceAnalysis(null);
    setAnalysisError(null);
    setFormValidationError(null);
  };

  const formatVolatility = (vol) => {
    if (!vol) return isBn ? 'উল্লেখ নেই' : 'Unavailable';
    const lower = vol.toLowerCase();
    if (isBn) {
      if (vol.includes('উচ্চ') || lower.includes('high')) return 'উচ্চ (বেশি ওঠানামা)';
      if (vol.includes('মাঝারি') || lower.includes('medium')) return 'মাঝারি (মাঝারি ওঠানামা)';
      if (vol.includes('স্বাভাবিক') || lower.includes('low')) return 'স্বাভাবিক / স্থিতিশীল';
      return vol;
    }
    if (vol.includes('উচ্চ') || lower.includes('high')) return 'High Variance';
    if (vol.includes('মাঝারি') || lower.includes('medium')) return 'Moderate Variance';
    if (vol.includes('স্বাভাবিক') || lower.includes('low')) return 'Low / Stable';
    return vol;
  };

  const formatSellingWindow = (win) => {
    if (!win) return isBn ? 'তথ্য অনুপলব্ধ' : 'Unavailable';
    const lower = win.toLowerCase();
    if (isBn) {
      if (win.includes('৪ থেকে ৬') || lower.includes('wait 4 to 6')) {
        return 'স্থানীয় পাইকারি আড়তে দর স্বাভাবিক হতে ৪ থেকে ৬ দিন অপেক্ষা করুন';
      }
      if (win.includes('২ থেকে ৩') || lower.includes('wait 2 to 3')) {
        return 'ন্যায্য বাজার মূল্যের জন্য ২ থেকে ৩ দিন অপেক্ষা করার পরামর্শ';
      }
      if (win.includes('এখনই') || lower.includes('sell now')) {
        return 'বর্তমান তুলনায় ন্যায্য দর: এখনই অথবা আগামী ৪৮ ঘণ্টার মধ্যে বিক্রির উপযোগী সময়';
      }
      return win;
    }
    if (win.includes('৪ থেকে ৬') || lower.includes('wait 4 to 6')) {
      return 'Wait 4 to 6 days for local wholesale mandi rate recovery';
    }
    if (win.includes('২ থেকে ৩') || lower.includes('wait 2 to 3')) {
      return 'Wait 2 to 3 days for fair market rate recovery';
    }
    if (win.includes('এখনই') || lower.includes('sell now')) {
      return 'Competitive offer vs benchmark: Sell now or within 48 hours';
    }
    return win;
  };

  const handleCheckAnomaly = async (e) => {
    e.preventDefault();
    if (!activeBenchmark || checkingPrice) return;

    const numericOffer = Number(offeredPrice);
    if (!offeredPrice.trim() || Number.isNaN(numericOffer) || numericOffer <= 0) {
      setFormValidationError(
        isBn
          ? 'অনুগ্রহ করে শূন্যের চেয়ে বড় একটি সঠিক প্রস্তাবিত দাম (৳) লিখুন।'
          : 'Please enter a valid positive offered price greater than 0.'
      );
      return;
    }

    if (numericOffer > 100000) {
      setFormValidationError(
        isBn
          ? 'প্রস্তাবিত কেজি প্রতি দাম অস্বাভাবিকভাবে বেশি মনে হচ্ছে। অনুগ্রহ করে সংখ্যাটি যাচাই করুন।'
          : 'Entered price per kg appears unusually high. Please verify your input.'
      );
      return;
    }

    setFormValidationError(null);
    setAnalysisError(null);
    setCheckingPrice(true);

    try {
      const result = await checkMarketAnomaly(activeBenchmark.crop, numericOffer, language);
      setPriceAnalysis({
        ...result,
        cropId: activeBenchmark.id,
        unit: activeBenchmark.unit,
        minPrice: activeBenchmark.minPrice,
        maxPrice: activeBenchmark.maxPrice,
        checkedAt: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit'
        })
      });
      if (onPriceCheckComplete) onPriceCheckComplete(result);
    } catch (err) {
      console.error('Market anomaly check failed:', err);
      setAnalysisError(
        isBn
          ? 'বাজার দর বিশ্লেষণ সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
          : 'Failed to analyze offered price against the market server. Please retry.'
      );
    } finally {
      setCheckingPrice(false);
    }
  };

  const handleAddListingSubmit = (e) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    const cleanPrice = newPrice.trim();
    if (!cleanTitle || !cleanPrice) {
      setListingFormError(
        isBn
          ? 'অনুগ্রহ করে পণ্যের নাম এবং দর লিখুন।'
          : 'Please provide both listing title and price.'
      );
      return;
    }

    draftCounterRef.current += 1;
    const newEntry = {
      id: `draft-${draftCounterRef.current}`,
      titleBn: cleanTitle,
      titleEn: cleanTitle,
      category: newCategory,
      quantityBn: newQty.trim() || 'উল্লেখ নেই',
      quantityEn: newQty.trim() || 'Not specified',
      priceBn: cleanPrice,
      priceEn: cleanPrice,
      locationBn: newLoc.trim() || 'উল্লেখ নেই',
      locationEn: newLoc.trim() || 'Not specified',
      sellerBn: newSeller.trim() || 'উল্লেখ নেই',
      sellerEn: newSeller.trim() || 'Not specified',
      phone: newPhone.trim() || null,
      isExample: false,
      isLocalDraft: true
    };

    setLocalListings((prev) => [newEntry, ...prev]);
    setListingFormError(null);
    setNewTitle('');
    setNewQty('');
    setNewPrice('');
    setNewLoc('');
    setNewSeller('');
    setNewPhone('');
    setShowAddListing(false);
  };

  // Compute honest range gauge percentages from active benchmark bounds + optional offeredPrice
  const rangeGauge = useMemo(() => {
    if (!activeBenchmark) return null;
    const min = Number(activeBenchmark.minPrice);
    const avg = Number(activeBenchmark.averagePrice);
    const max = Number(activeBenchmark.maxPrice);
    if (!Number.isFinite(min) || !Number.isFinite(avg) || !Number.isFinite(max) || max <= 0) {
      return null;
    }
    const offerVal = priceAnalysis && priceAnalysis.cropId === activeBenchmark.id
      ? Number(priceAnalysis.offeredPrice)
      : null;

    const spanLow = Math.min(min, offerVal ?? min) * 0.9;
    const spanHigh = Math.max(max, offerVal ?? max) * 1.1;
    const totalSpan = Math.max(spanHigh - spanLow, 1);

    const clampPct = (v) => Math.max(2, Math.min(98, ((v - spanLow) / totalSpan) * 100));

    return {
      min,
      avg,
      max,
      bandLeftPct: clampPct(min),
      bandWidthPct: Math.max(4, clampPct(max) - clampPct(min)),
      avgPct: clampPct(avg),
      offerVal,
      offerPct: offerVal !== null ? clampPct(offerVal) : null
    };
  }, [activeBenchmark, priceAnalysis]);

  const combinedListings = useMemo(() => {
    const base = showSampleListings ? [...localListings, ...EXAMPLE_DEMO_LISTINGS] : [...localListings];
    if (marketFilter === 'all') return base;
    return base.filter((item) => item.category === marketFilter);
  }, [localListings, showSampleListings, marketFilter]);

  const activeUnitLabel = localizeUnit(activeBenchmark?.unit, isBn);
  const benchmarkUpdatedAt =
    activeBenchmark?.updatedAt ||
    activeBenchmark?.updated_at ||
    activeBenchmark?.updatedDate ||
    activeBenchmark?.updated_date ||
    activeBenchmark?.lastUpdated ||
    activeBenchmark?.retailDate ||
    activeBenchmark?.manualDate ||
    null;
  const benchmarkUpdateFreq =
    activeBenchmark?.updateFrequency ||
    activeBenchmark?.update_frequency ||
    null;
  const spotlightRetailSource = localizeRetailSource(activeBenchmark?.retailSource, isBn);
  const analysisRetailSourceRaw = priceAnalysis?.retailSource || activeBenchmark?.retailSource;
  const analysisRetailSource = analysisRetailSourceRaw
    ? localizeRetailSource(analysisRetailSourceRaw, isBn)
    : null;

  return (
    <section
      className="card task-card market-page-shell animate-fade-in"
      aria-label={isBn ? 'কৃষি বাজার দর ও বিশ্লেষণ' : 'Agricultural Market Intelligence'}
    >
      {/* Top Sub-Navigation */}
      <div className="market-subnav" role="tablist" aria-label={isBn ? 'বাজার বিভাগ' : 'Market sections'}>
        <button
          type="button"
          role="tab"
          aria-selected={activeMarketView === 'checker'}
          className={`market-tab-btn ${activeMarketView === 'checker' ? 'is-active' : ''}`}
          onClick={() => setActiveMarketView('checker')}
        >
          <BarChart3 size={16} aria-hidden="true" />
          <span>{isBn ? 'বাজার দর ও ন্যায্যতা যাচাই' : 'Benchmark Rates & Price Check'}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeMarketView === 'marketplace'}
          className={`market-tab-btn ${activeMarketView === 'marketplace' ? 'is-active' : ''}`}
          onClick={() => setActiveMarketView('marketplace')}
        >
          <ShoppingBag size={16} aria-hidden="true" />
          <span>{isBn ? 'কৃষক হাট (খসড়া প্রদর্শনী)' : 'FarmMarket (Session Preview)'}</span>
        </button>
      </div>

      {activeMarketView === 'checker' ? (
        <div className="market-checker-body">
          {/* Page Header */}
          <header className="market-section-header">
            <div>
              <h2>{isBn ? 'ফসলের বাজার দর ও ন্যায্য মূল্য বিশ্লেষণ' : 'Crop Market Intelligence & Fair Price Check'}</h2>
              <p className="card-desc">
                {isBn
                  ? 'সরকারি কৃষি বিপণন অধিদপ্তরের (DAM) রেফারেন্স পাইকারি দর ও খুচরা তথ্যের সাথে আপনার প্রাপ্ত অফার মিলিয়ে দেখুন। এগুলো তুলনামূলক রেফারেন্স বেঞ্চমার্ক—লাইভ বাজার টিকার বা নিশ্চিত লেনদেন মূল্য নয়।'
                  : 'Compare middleman offers against Department of Agricultural Marketing (DAM) wholesale reference rates and retail references. These are reference benchmarks—not a live market ticker or guaranteed transaction prices.'}
              </p>
            </div>
            <span className="market-source-pill">
              <Info size={14} aria-hidden="true" />
              <span>{isBn ? 'DAM রেফারেন্স বেঞ্চমার্ক (লাইভ টিকার নয়)' : 'DAM Reference Benchmarks (Not Live Ticker)'}</span>
            </span>
          </header>

          {/* Benchmark Loading / Failure / Empty Handling */}
          {benchmarksLoading ? (
            <div className="market-loading-panel" role="status">
              <RefreshCw size={18} className="spin" aria-hidden="true" />
              <span>
                {isBn ? 'বাজার বেঞ্চমার্ক তথ্য লোড হচ্ছে...' : 'Loading reference market benchmarks...'}
              </span>
            </div>
          ) : benchmarksError ? (
            <div className="alert-strip danger market-error-strip" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              <span>{benchmarksError}</span>
              <button type="button" className="btn btn-retry btn-sm" onClick={loadBenchmarks}>
                <RefreshCw size={14} aria-hidden="true" />
                <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Accessible Crop Quick Selector Strip */}
              <div className="dam-strip market-benchmark-strip">
                <div className="market-strip-header">
                  <span className="market-strip-label">
                    {isBn ? 'ফসল নির্বাচন করুন (DAM রেফারেন্স গড় পাইকারি দর):' : 'Select Crop (DAM Reference Wholesale Average):'}
                  </span>
                  <span className="market-count-hint">
                    {isBn ? `মোট ${fmtNum(benchmarks.length)}টি শস্য` : `${benchmarks.length} reference crops`}
                  </span>
                </div>

                <div className="dam-badge-row" role="group" aria-label={isBn ? 'ফসল তালিকা' : 'Crop list'}>
                  {benchmarks.map((b) => {
                    const isSelected = activeBenchmark?.id === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`badge-crop market-crop-chip ${isSelected ? 'active' : ''}`}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectCrop(b.id)}
                      >
                        <span className="chip-crop-name">{b.crop}</span>
                        <strong className="chip-crop-price">
                          ৳{fmtNum(b.averagePrice)}/{localizeUnit(b.unit, isBn)}
                        </strong>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary Visual Focus: Selected Crop Reference Spotlight */}
              {activeBenchmark && (
                <section
                  className="market-spotlight-card"
                  aria-label={isBn ? 'নির্বাচিত ফসলের বাজার দর সংক্ষেপ' : 'Selected crop market summary'}
                >
                  <div className="spotlight-top-row">
                    <div>
                      <span className="spotlight-kicker">
                        {isBn ? 'নির্বাচিত ফসলের রেফারেন্স মূল্য' : 'SELECTED CROP REFERENCE RATE'}
                      </span>
                      <h3 className="spotlight-crop-title">{activeBenchmark.crop}</h3>
                    </div>

                    <div className="spotlight-primary-price">
                      <span className="primary-price-label">
                        {isBn ? 'পাইকারি রেফারেন্স গড়' : 'Wholesale Reference Avg'}
                      </span>
                      <div className="primary-price-figure">
                        ৳{fmtNum(activeBenchmark.averagePrice)}
                        <span className="primary-price-unit"> / {activeUnitLabel}</span>
                      </div>
                    </div>
                  </div>

                  {/* Real Backend Metrics: Min, Max, Average, Retail & RetailSource */}
                  <div className="spotlight-metrics-row">
                    <div className="spotlight-stat-cell">
                      <span className="stat-label">{isBn ? 'পাইকারি সর্বনিম্ন (রেফারেন্স)' : 'Wholesale Ref. Min'}</span>
                      <strong className="stat-value">
                        {activeBenchmark.minPrice !== undefined && activeBenchmark.minPrice !== null
                          ? `৳${fmtNum(activeBenchmark.minPrice)} / ${activeUnitLabel}`
                          : (isBn ? 'উল্লেখ নেই' : 'Unavailable')}
                      </strong>
                    </div>

                    <div className="spotlight-stat-cell">
                      <span className="stat-label">{isBn ? 'পাইকারি সর্বোচ্চ (রেফারেন্স)' : 'Wholesale Ref. Max'}</span>
                      <strong className="stat-value">
                        {activeBenchmark.maxPrice !== undefined && activeBenchmark.maxPrice !== null
                          ? `৳${fmtNum(activeBenchmark.maxPrice)} / ${activeUnitLabel}`
                          : (isBn ? 'উল্লেখ নেই' : 'Unavailable')}
                      </strong>
                    </div>

                    <div className="spotlight-stat-cell">
                      <span className="stat-label">{isBn ? 'খুচরা রেফারেন্স দর' : 'Consumer Retail Ref.'}</span>
                      <strong className="stat-value is-retail">
                        {activeBenchmark.retailMin != null && activeBenchmark.retailMax != null
                          ? activeBenchmark.retailMin === activeBenchmark.retailMax
                            ? `৳${fmtNum(activeBenchmark.retailMin)} / ${activeUnitLabel}`
                            : `৳${fmtNum(activeBenchmark.retailMin)}–${fmtNum(activeBenchmark.retailMax)} / ${activeUnitLabel}`
                          : activeBenchmark.retailPrice
                            ? `৳${fmtNum(activeBenchmark.retailPrice)} / ${activeUnitLabel}`
                            : (isBn ? 'তথ্য নেই' : 'Unavailable')}
                      </strong>
                      <span className="stat-subsource">
                        {isBn ? 'উৎস: ' : 'Source: '}
                        {spotlightRetailSource}
                      </span>
                    </div>
                  </div>

                  {/* Benchmark Freshness & Reference-Rate Distinction Notice */}
                  <div className="spotlight-freshness-note" role="note">
                    <Info size={15} aria-hidden="true" />
                    <span>
                      {benchmarkUpdatedAt
                        ? isBn
                          ? `তথ্যের ধরন: DAM রেফারেন্স বেঞ্চমার্ক (লাইভ বাজার দর বা নিশ্চিত লেনদেন মূল্য নয়)। সর্বশেষ হালনাগাদ: ${benchmarkUpdatedAt}${benchmarkUpdateFreq ? ` (${benchmarkUpdateFreq})` : ''}।`
                          : `Reference Basis: DAM benchmark rates (not live market quotes or guaranteed transaction prices). Last updated: ${benchmarkUpdatedAt}${benchmarkUpdateFreq ? ` (${benchmarkUpdateFreq})` : ''}.`
                        : isBn
                          ? 'তথ্যের ধরন ও সময়: এগুলো DAM-ভিত্তিক রেফারেন্স বেঞ্চমার্ক—তাৎক্ষণিক লাইভ বাজার দর বা নিশ্চিত লেনদেন মূল্য নয়। এপিআই থেকে এই ডেটার সর্বশেষ হালনাগাদের সময় বা আপডেট ফ্রিকোয়েন্সি পাওয়া যায়নি।'
                          : 'Reference Basis & Freshness: These are DAM reference benchmarks—not live market ticker quotes or guaranteed transaction prices. The latest update timestamp and refresh frequency are not available from the API.'}
                    </span>
                  </div>

                  {/* Honest Range Gauge built solely from backend minPrice, averagePrice, maxPrice & optional offeredPrice */}
                  {rangeGauge && (
                    <div className="spotlight-range-viz">
                      <div className="range-viz-header">
                        <span>
                          {isBn
                            ? `পাইকারি দর সীমা (৳${fmtNum(rangeGauge.min)} – ৳${fmtNum(rangeGauge.max)} / ${activeUnitLabel})`
                            : `Wholesale Benchmark Band (৳${rangeGauge.min} – ৳${rangeGauge.max} / ${activeUnitLabel})`}
                        </span>
                        {rangeGauge.offerVal !== null && (
                          <span className={`range-offer-tag ${priceAnalysis?.isUndercut ? 'is-low' : 'is-fair'}`}>
                            {isBn
                              ? `আপনার অফার: ৳${fmtNum(rangeGauge.offerVal)}`
                              : `Your Offer: ৳${rangeGauge.offerVal}`}
                          </span>
                        )}
                      </div>

                      <div className="range-track" aria-hidden="true">
                        <div
                          className="range-band"
                          style={{
                            left: `${rangeGauge.bandLeftPct}%`,
                            width: `${rangeGauge.bandWidthPct}%`
                          }}
                        />
                        <div
                          className="range-marker-avg"
                          style={{ left: `${rangeGauge.avgPct}%` }}
                          title={`${isBn ? 'বেঞ্চমার্ক গড়' : 'Benchmark Avg'}: ৳${rangeGauge.avg}`}
                        />
                        {rangeGauge.offerPct !== null && (
                          <div
                            className={`range-marker-offer ${priceAnalysis?.isUndercut ? 'is-low' : 'is-fair'}`}
                            style={{ left: `${rangeGauge.offerPct}%` }}
                            title={`${isBn ? 'প্রস্তাবিত দর' : 'Offered'}: ৳${rangeGauge.offerVal}`}
                          />
                        )}
                      </div>

                      <div className="range-legend-row">
                        <span className="legend-item">
                          <span className="legend-swatch is-band" />
                          <span>{isBn ? 'স্বাভাবিক পাইকারি সীমা' : 'Wholesale Min–Max Band'}</span>
                        </span>
                        <span className="legend-item">
                          <span className="legend-swatch is-avg" />
                          <span>{isBn ? `গড় (৳${fmtNum(rangeGauge.avg)})` : `Avg (৳${rangeGauge.avg})`}</span>
                        </span>
                        {rangeGauge.offerVal !== null && (
                          <span className="legend-item">
                            <span className={`legend-swatch ${priceAnalysis?.isUndercut ? 'is-low' : 'is-fair'}`} />
                            <span>
                              {isBn ? `প্রাপ্ত অফার (৳${fmtNum(rangeGauge.offerVal)})` : `Offered (৳${rangeGauge.offerVal})`}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Offer Anomaly Check Form */}
              <form onSubmit={handleCheckAnomaly} className="price-form market-check-form" noValidate>
                <div className="market-form-grid">
                  <div className="form-group">
                    <label className="input-label" htmlFor="market-crop-select">
                      {isBn ? 'ফসলের নাম নির্বাচন করুন' : 'Select Crop'}
                    </label>
                    <select
                      id="market-crop-select"
                      className="input-field ws-select"
                      value={activeBenchmark?.id || ''}
                      onChange={(e) => handleSelectCrop(e.target.value)}
                      disabled={benchmarksLoading || checkingPrice}
                    >
                      {benchmarks.map((b) => {
                        const unitTxt = localizeUnit(b.unit, isBn);
                        const optionMeta = isBn
                          ? `পাইকারি গড়: ৳${toBengaliDigits(b.averagePrice)}/${unitTxt} (সীমা ৳${toBengaliDigits(b.minPrice ?? b.averagePrice)}–${toBengaliDigits(b.maxPrice ?? b.averagePrice)})`
                          : `Wholesale Avg: ৳${b.averagePrice}/${unitTxt} (Range ৳${b.minPrice ?? b.averagePrice}–${b.maxPrice ?? b.averagePrice})`;
                        return (
                          <option key={b.id} value={b.id}>
                            {b.crop} — {optionMeta}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="input-label" htmlFor="market-offered-price">
                      {isBn
                        ? `আড়তদার/ফড়িয়ার অফার দাম (৳ / ${activeUnitLabel})`
                        : `Middleman Offered Price (৳ / ${activeUnitLabel})`}
                    </label>
                    <div className="price-input-row">
                      <input
                        id="market-offered-price"
                        type="number"
                        min="0.5"
                        step="0.5"
                        inputMode="decimal"
                        className={`input-field ws-input ${formValidationError ? 'is-invalid' : ''}`}
                        value={offeredPrice}
                        onChange={(e) => {
                          setOfferedPrice(e.target.value);
                          if (formValidationError) setFormValidationError(null);
                        }}
                        placeholder={
                          activeBenchmark
                            ? isBn
                              ? `যেমন: ${toBengaliDigits(Math.max(1, Math.round(activeBenchmark.averagePrice * 0.9)))}`
                              : `e.g. ${Math.max(1, Math.round(activeBenchmark.averagePrice * 0.9))}`
                            : isBn
                              ? 'যেমন: ২৫'
                              : 'e.g. 25'
                        }
                        aria-invalid={!!formValidationError}
                        disabled={checkingPrice}
                      />
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={checkingPrice || !activeBenchmark}
                      >
                        {checkingPrice ? (
                          <RefreshCw size={17} className="spin" aria-hidden="true" />
                        ) : (
                          <TrendingUp size={17} aria-hidden="true" />
                        )}
                        <span>
                          {checkingPrice
                            ? isBn ? 'বিশ্লেষণ চলছে...' : 'Analyzing...'
                            : isBn ? 'দাম যাচাই করুন' : 'Analyze Rate'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {formValidationError && (
                  <div className="alert-strip warning" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{formValidationError}</span>
                  </div>
                )}

                {analysisError && (
                  <div className="alert-strip danger market-error-strip" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{analysisError}</span>
                    <button type="submit" className="btn btn-retry btn-sm">
                      <RefreshCw size={14} aria-hidden="true" />
                      <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
                    </button>
                  </div>
                )}
              </form>

              {/* Price Anomaly Analysis Result Card */}
              {priceAnalysis && (
                <article
                  className={`result-box market-analysis-card animate-fade-in ${
                    priceAnalysis.isUndercut ? 'verdict-undercut' : 'verdict-fair'
                  }`}
                  aria-labelledby="market-verdict-heading"
                >
                  <header className="market-verdict-banner">
                    <div className="verdict-title-row">
                      {priceAnalysis.isUndercut ? (
                        <TrendingDown size={22} className="verdict-icon is-danger" aria-hidden="true" />
                      ) : (
                        <ShieldCheck size={22} className="verdict-icon is-success" aria-hidden="true" />
                      )}
                      <div>
                        <span className="verdict-kicker">
                          {isBn ? 'এআই / পরিসংখ্যানগত বাজার যাচাই ফলাফল' : 'STATISTICAL BENCHMARK EVALUATION'}
                        </span>
                        <h4 id="market-verdict-heading">
                          {priceAnalysis.isUndercut
                            ? isBn
                              ? 'কম দামের ঝুঁকি শনাক্ত (বেঞ্চমার্কের নিচে অফার)'
                              : 'Below-Benchmark Undercut Detected'
                            : isBn
                              ? 'ন্যায্য বাজার মূল্যের কাছাকাছি / সন্তোষজনক অফার'
                              : 'Fair Market Offer vs Benchmark'}
                        </h4>
                      </div>
                    </div>

                    <span className={`market-verdict-pill ${priceAnalysis.isUndercut ? 'is-danger' : 'is-success'}`}>
                      {priceAnalysis.isUndercut
                        ? isBn
                          ? `${fmtNum(priceAnalysis.undercutPercentage)}% কম`
                          : `${priceAnalysis.undercutPercentage}% Below Avg`
                        : priceAnalysis.offeredPrice > priceAnalysis.benchmarkPrice && priceAnalysis.benchmarkPrice > 0
                          ? isBn
                            ? `+${fmtNum((((priceAnalysis.offeredPrice - priceAnalysis.benchmarkPrice) / priceAnalysis.benchmarkPrice) * 100).toFixed(1))}% বেশি`
                            : `+${(((priceAnalysis.offeredPrice - priceAnalysis.benchmarkPrice) / priceAnalysis.benchmarkPrice) * 100).toFixed(1)}% Above Avg`
                          : isBn ? 'গড়ের সমান' : 'At Benchmark Avg'}
                    </span>
                  </header>

                  <dl className="market-result-ledger">
                    <div className="ledger-item">
                      <dt>{isBn ? 'আড়তদারের প্রস্তাবিত দর' : 'Middleman Offer'}</dt>
                      <dd className={priceAnalysis.isUndercut ? 'val-danger' : 'val-success'}>
                        ৳{fmtNum(priceAnalysis.offeredPrice)} / {activeUnitLabel}
                      </dd>
                    </div>

                    <div className="ledger-item">
                      <dt>{isBn ? 'DAM পাইকারি রেফারেন্স গড়' : 'DAM Wholesale Reference Avg'}</dt>
                      <dd>৳{fmtNum(priceAnalysis.benchmarkPrice)} / {activeUnitLabel}</dd>
                    </div>

                    <div className="ledger-item">
                      <dt>{isBn ? 'খুচরা বাজার রেফারেন্স' : 'Consumer Retail Reference'}</dt>
                      <dd>
                        {priceAnalysis.retailPrice
                          ? `৳${fmtNum(priceAnalysis.retailPrice)} / ${activeUnitLabel}`
                          : (isBn ? 'উপলব্ধ নয়' : 'Unavailable')}
                      </dd>
                      {analysisRetailSource && (
                        <span className="ledger-note">
                          {analysisRetailSource}
                        </span>
                      )}
                    </div>

                    <div className="ledger-item">
                      <dt>{isBn ? 'ঐতিহাসিক দরের ওঠানামা (DAM নমুনা)' : 'Reference Price Volatility'}</dt>
                      <dd>{formatVolatility(priceAnalysis.volatility)}</dd>
                    </div>
                  </dl>

                  <div className="market-window-callout">
                    <span className="window-callout-label">
                      {isBn ? 'বিক্রয়ের কৌশলগত পরামর্শ (মডেল ভিত্তিক):' : 'Estimated Selling Window Guidance:'}
                    </span>
                    <div className="window-pill">
                      <Calendar size={16} aria-hidden="true" />
                      <span>{formatSellingWindow(priceAnalysis.optimalSellingWindow)}</span>
                    </div>
                  </div>

                  <p className="market-honesty-footnote">
                    <Info size={14} aria-hidden="true" />
                    <span>
                      {isBn
                        ? `রেফারেন্স সতর্কতা (যাচাইয়ের সময়: ${priceAnalysis.checkedAt}): ফলাফলটি DAM রেফারেন্স নমুনা ও Isolation Forest অনুমান থেকে তৈরি—এটি লাইভ বাজার দর বা নিশ্চিত লেনদেন মূল্য নয়। ডেটার সর্বশেষ হালনাগাদের সময় এপিআইয়ে উপলব্ধ নয়; ফসলের মান ও স্থানীয় সরবরাহ অনুযায়ী আসল দর ভিন্ন হতে পারে।`
                        : `Reference Notice (checked at ${priceAnalysis.checkedAt}): Evaluated from DAM reference samples and statistical anomaly modeling—not live market prices or guaranteed transaction rates. Dataset update timestamps are unavailable from the API; actual settlement depends on produce quality and local supply.`}
                    </span>
                  </p>
                </article>
              )}

              {/* Honest Data-Availability Note when backend omits time-series history or timestamps */}
              <div className="market-limitation-note">
                <Store size={15} aria-hidden="true" />
                <span>
                  {isBn
                    ? 'তথ্য স্বচ্ছতা: এই পাতায় কেবল DAM-ভিত্তিক রেফারেন্স পাইকারি সীমা (সর্বনিম্ন–গড়–সর্বোচ্চ) এবং খুচরা রেফারেন্স দর দেখানো হচ্ছে—লাইভ বাজার টিকার নয়। সর্বশেষ হালনাগাদের সময়, দৈনিক মূল্য গ্রাফ এবং জেলাভিত্তিক লাইভ আড়ত তুলনা বর্তমানে এপিআইয়ে যুক্ত নেই।'
                    : 'Data Transparency: Displays DAM wholesale reference ranges (min–avg–max) and retail reference prices rather than live market feeds. Update timestamps, historical daily charts, and multi-district live mandi comparisons are not currently provided by the API.'}
                </span>
              </div>
            </>
          )}
        </div>
      ) : (
        /* FarmMarket Hub — Honest Local Session Preview (Zero Fake Verified Badges or Fake Phone Numbers) */
        <div className="farm-market-section animate-fade-in">
          <header className="market-section-header">
            <div>
              <h2>{isBn ? 'কৃষক হাট ও বীজ বাজার (সেশন প্রদর্শনী)' : 'FarmMarket Produce & Seed Board (Preview)'}</h2>
              <p className="card-desc">
                {isBn
                  ? 'ফসল বা বীজের প্রস্তাবিত তালিকা খসড়া আকারে যুক্ত করে দেখুন। স্থানীয় ব্রাউজার সেশন ছাড়া অনলাইন সংরক্ষণ বা যাচাই এখনো সক্রিয় নয়।'
                  : 'Create session-only produce or seed listing drafts for preview. Server persistence and buyer/seller verification are not yet connected.'}
              </p>
            </div>

            <div className="marketplace-header-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowSampleListings((v) => !v)}
              >
                <span>
                  {showSampleListings
                    ? isBn ? 'নমুনা তালিকা লুকান' : 'Hide Sample Examples'
                    : isBn ? 'নমুনা উদাহরণ দেখুন' : 'View Sample Examples'}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddListing((v) => !v)}
              >
                {showAddListing ? <X size={15} aria-hidden="true" /> : <PlusCircle size={15} aria-hidden="true" />}
                <span>{showAddListing ? (isBn ? 'বন্ধ করুন' : 'Close Form') : (isBn ? 'খসড়া বিজ্ঞাপন যোগ করুন' : 'Add Draft Listing')}</span>
              </button>
            </div>
          </header>

          <div className="alert-strip info market-transparency-banner" role="note">
            <Info size={16} aria-hidden="true" />
            <span>
              {isBn
                ? 'গুরুত্বপূর্ণ তথ্য: এখানে প্রদর্শিত নমুনা ও খসড়া তালিকাগুলো যাচাইকৃত কৃষক অ্যাকাউন্ট নয় এবং সার্ভারে সংরক্ষিত থাকে না।'
                : 'Transparency Notice: Listings shown here are unverified local session drafts or labeled demo examples—no live online marketplace backend is attached yet.'}
            </span>
          </div>

          {showAddListing && (
            <form onSubmit={handleAddListingSubmit} className="market-draft-form" noValidate>
              <h4>{isBn ? 'নতুন ফসল বা বীজের খসড়া তথ্য' : 'Create Local Produce / Seed Draft'}</h4>

              {listingFormError && (
                <div className="alert-strip warning" role="alert">
                  <AlertTriangle size={15} aria-hidden="true" />
                  <span>{listingFormError}</span>
                </div>
              )}

              <div className="market-draft-grid">
                <div>
                  <label className="input-label" htmlFor="fm-title">
                    {isBn ? 'পণ্যের নাম *' : 'Item Title *'}
                  </label>
                  <input
                    id="fm-title"
                    className="input-field ws-input"
                    value={newTitle}
                    onChange={(e) => {
                      setNewTitle(e.target.value);
                      if (listingFormError) setListingFormError(null);
                    }}
                    placeholder={isBn ? 'যেমন: তাজা ডায়মন্ড আলু' : 'e.g. Fresh Diamond Potato'}
                    required
                  />
                </div>

                <div>
                  <label className="input-label" htmlFor="fm-category">
                    {isBn ? 'ধরন' : 'Category'}
                  </label>
                  <select
                    id="fm-category"
                    className="input-field ws-select"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                  >
                    <option value="vegetable">{isBn ? 'তাজা সবজি' : 'Fresh Vegetables'}</option>
                    <option value="fruit">{isBn ? 'মৌসুমি ফল' : 'Seasonal Fruits'}</option>
                    <option value="seed">{isBn ? 'বীজ ও চারা' : 'Seeds & Seedlings'}</option>
                  </select>
                </div>

                <div>
                  <label className="input-label" htmlFor="fm-price">
                    {isBn ? 'প্রস্তাবিত দর *' : 'Asking Price *'}
                  </label>
                  <input
                    id="fm-price"
                    className="input-field ws-input"
                    value={newPrice}
                    onChange={(e) => {
                      setNewPrice(e.target.value);
                      if (listingFormError) setListingFormError(null);
                    }}
                    placeholder={isBn ? 'যেমন: ৳২৫ / কেজি' : 'e.g. ৳25 / kg'}
                    required
                  />
                </div>

                <div>
                  <label className="input-label" htmlFor="fm-qty">
                    {isBn ? 'পরিমাণ (ঐচ্ছিক)' : 'Quantity (Optional)'}
                  </label>
                  <input
                    id="fm-qty"
                    className="input-field ws-input"
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    placeholder={isBn ? 'যেমন: ২০ মণ' : 'e.g. 20 Maund'}
                  />
                </div>

                <div>
                  <label className="input-label" htmlFor="fm-loc">
                    {isBn ? 'এলাকা (ঐচ্ছিক)' : 'Location (Optional)'}
                  </label>
                  <input
                    id="fm-loc"
                    className="input-field ws-input"
                    value={newLoc}
                    onChange={(e) => setNewLoc(e.target.value)}
                    placeholder={isBn ? 'যেমন: শিবগঞ্জ, বগুড়া' : 'e.g. Shibganj, Bogura'}
                  />
                </div>

                <div>
                  <label className="input-label" htmlFor="fm-seller">
                    {isBn ? 'বিক্রেতার নাম (ঐচ্ছিক)' : 'Seller Name (Optional)'}
                  </label>
                  <input
                    id="fm-seller"
                    className="input-field ws-input"
                    value={newSeller}
                    onChange={(e) => setNewSeller(e.target.value)}
                    placeholder={isBn ? 'যেমন: মোঃ রফিকুল ইসলাম' : 'e.g. Md. Rafiqul Islam'}
                  />
                </div>

                <div>
                  <label className="input-label" htmlFor="fm-phone">
                    {isBn ? 'যোগাযোগ নম্বর (ঐচ্ছিক)' : 'Contact Number (Optional)'}
                  </label>
                  <input
                    id="fm-phone"
                    className="input-field ws-input"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder={isBn ? 'নিজস্ব নম্বর লিখুন (যদি চান)' : 'Enter phone (optional)'}
                  />
                </div>
              </div>

              <div className="market-draft-actions">
                <button type="submit" className="btn btn-primary btn-sm">
                  <span>{isBn ? 'খসড়া যোগ করুন' : 'Add Session Draft'}</span>
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowAddListing(false)}>
                  <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Category Filter Buttons */}
          <div className="market-filter-pills" role="group" aria-label={isBn ? 'পণ্য ফিল্টার' : 'Category filter'}>
            {[
              { id: 'all', bn: 'সকল তালিকা', en: 'All' },
              { id: 'vegetable', bn: 'সবজি', en: 'Vegetables' },
              { id: 'fruit', bn: 'ফলমূল', en: 'Fruits' },
              { id: 'seed', bn: 'বীজ ও চারা', en: 'Seeds' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`market-filter-btn ${marketFilter === f.id ? 'is-active' : ''}`}
                aria-pressed={marketFilter === f.id}
                onClick={() => setMarketFilter(f.id)}
              >
                {isBn ? f.bn : f.en}
              </button>
            ))}
          </div>

          {combinedListings.length === 0 ? (
            <div className="market-empty-board">
              <ShoppingBag size={28} aria-hidden="true" />
              <h4>
                {isBn ? 'এই মুহূর্তে কোনো সক্রিয় বাজার তালিকা নেই' : 'No Market Listings in Current Session'}
              </h4>
              <p>
                {isBn
                  ? 'অনলাইন মার্কেটপ্লেস ডেটাবেস যুক্ত না থাকায় শুরুতে কোনো ভুয়া বিক্রেতা তালিকা দেখানো হচ্ছে না। চাইলে নতুন খসড়া যোগ করুন অথবা নমুনা প্রদর্শনী দেখুন।'
                  : 'No fabricated farmer listings are displayed by default because live marketplace persistence is not connected. Add a session draft or preview labeled examples below.'}
              </p>
              <div className="market-empty-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddListing(true)}>
                  <PlusCircle size={15} aria-hidden="true" />
                  <span>{isBn ? 'খসড়া বিজ্ঞাপন দিন' : 'Create Session Draft'}</span>
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowSampleListings(true)}>
                  <span>{isBn ? 'নমুনা উদাহরণ দেখুন' : 'Load Demo Examples'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="market-listings-grid">
              {combinedListings.map((item) => (
                <article key={item.id} className="market-listing-card">
                  <div className="listing-card-top">
                    <span className="listing-category-tag">
                      {getCategoryLabel(item.category, isBn)}
                    </span>
                    <span className={`listing-trust-tag ${item.isExample ? 'is-example' : 'is-draft'}`}>
                      {item.isExample
                        ? isBn ? 'নমুনা উদাহরণ (ডেমো)' : 'Sample Example'
                        : isBn ? 'স্থানীয় খসড়া (অযাচাইকৃত)' : 'Local Draft (Unverified)'}
                    </span>
                  </div>

                  <div className="listing-card-main">
                    <h4>{isBn ? item.titleBn : item.titleEn}</h4>
                    <div className="listing-price-display">{isBn ? item.priceBn : item.priceEn}</div>
                    <div className="listing-meta-row">
                      <Tag size={13} aria-hidden="true" />
                      <span>
                        {isBn ? 'পরিমাণ:' : 'Qty:'} {isBn ? item.quantityBn : item.quantityEn}
                      </span>
                    </div>
                    <div className="listing-meta-row">
                      <MapPin size={13} aria-hidden="true" />
                      <span>{isBn ? item.locationBn : item.locationEn}</span>
                    </div>
                  </div>

                  <div className="listing-card-footer">
                    <span className="listing-seller-name">
                      {isBn ? 'প্রস্তাবক:' : 'Listed by:'} {isBn ? item.sellerBn : item.sellerEn}
                    </span>
                    <span className="listing-contact-status">
                      {item.isExample
                        ? isBn ? 'ডেমো — যোগাযোগ নিষ্ক্রিয়' : 'Demo — No live contact'
                        : item.phone
                          ? item.phone
                          : (isBn ? 'ফোন উল্লেখ নেই' : 'No phone provided')}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
