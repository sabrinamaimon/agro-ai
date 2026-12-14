import { useState, useMemo } from 'react';
import {
  Sprout,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Info,
  RotateCcw,
  ShieldCheck,
  Scale,
  Layers,
  ExternalLink,
  BookOpen,
  CalendarClock,
  FlaskConical,
  Ban,
  Home
} from 'lucide-react';
import {
  BARC_CROP_CATALOG,
  BARC_FERTILIZER_PRODUCTS,
  BARC_OFFICIAL_SOURCE,
  LAND_UNITS,
  MAX_AREA_DECIMALS,
  SOIL_FERTILITY_CLASSES,
  UNSUPPORTED_CROP_EXAMPLES
} from '../data/fertilizerRecommendations.js';
import {
  calculateBarcRecommendation,
  convertLandToDecimals,
  formatDisplayDecimals,
  formatDisplayKg,
  formatNumber,
  formatRangeDisplay,
  getRequiredNutrientsForCondition
} from '../utils/fertilizerEngine.js';

/**
 * Safe empty initial state — never preselects a soil-test class or auto-calculates a recommendation.
 */
const INITIAL_INPUTS = {
  cropId: '',
  conditionId: '',
  nutrientClasses: {},
  landSize: '',
  landUnit: 'decimal'
};

export default function FertilizerCalculator({ language = 'bn' }) {
  const isBn = language === 'bn';
  const fmt = (val) => formatNumber(val, isBn);

  const [cropId, setCropId] = useState(INITIAL_INPUTS.cropId);
  const [conditionId, setConditionId] = useState(INITIAL_INPUTS.conditionId);
  const [nutrientClasses, setNutrientClasses] = useState(INITIAL_INPUTS.nutrientClasses);
  const [landSize, setLandSize] = useState(INITIAL_INPUTS.landSize);
  const [landUnit, setLandUnit] = useState(INITIAL_INPUTS.landUnit);

  const [isCalculating, setIsCalculating] = useState(false);
  const [calcOutput, setCalcOutput] = useState(null);
  const [inputsDirty, setInputsDirty] = useState(false);
  const [usedSampleMedium, setUsedSampleMedium] = useState(false);

  const selectedCropMeta = BARC_CROP_CATALOG[cropId] || null;
  const availableConditions = useMemo(
    () => (selectedCropMeta ? selectedCropMeta.conditions : []),
    [selectedCropMeta]
  );
  const selectedConditionMeta = useMemo(
    () => availableConditions.find((c) => c.conditionId === conditionId) || null,
    [availableConditions, conditionId]
  );
  const requiredNutrients = useMemo(
    () => getRequiredNutrientsForCondition(selectedConditionMeta),
    [selectedConditionMeta]
  );

  const invalidateStaleResult = () => {
    setCalcOutput(null);
    setInputsDirty(true);
  };

  // Never auto-select condition or Homestead mode when switching crops
  const handleCropChange = (nextCropId) => {
    setCropId(nextCropId);
    setConditionId('');
    setNutrientClasses({});
    setUsedSampleMedium(false);
    invalidateStaleResult();
  };

  const handleConditionChange = (nextConditionId) => {
    setConditionId(nextConditionId);
    setNutrientClasses({});
    setUsedSampleMedium(false);
    invalidateStaleResult();
  };

  const handleNutrientClassChange = (nutrientKey, nextClassId) => {
    setNutrientClasses((prev) => ({
      ...prev,
      [nutrientKey]: nextClassId
    }));
    setUsedSampleMedium(false);
    invalidateStaleResult();
  };

  const handleFillMediumBaseline = (andCalculate = false) => {
    if (!requiredNutrients.length) return;
    const filled = {};
    requiredNutrients.forEach((nutKey) => {
      filled[nutKey] = 'medium';
    });
    setNutrientClasses(filled);
    setUsedSampleMedium(true);
    if (andCalculate && cropId && conditionId) {
      const result = calculateBarcRecommendation({
        cropId,
        conditionId,
        nutrientClasses: filled,
        rawLandSize: landSize,
        unitId: landUnit
      });
      setCalcOutput(result);
      setInputsDirty(false);
    } else {
      invalidateStaleResult();
    }
  };

  const handleLandSizeChange = (nextVal) => {
    setLandSize(nextVal);
    invalidateStaleResult();
  };

  const handleLandUnitChange = (nextUnit) => {
    setLandUnit(nextUnit);
    invalidateStaleResult();
  };

  const handleCalculateSubmit = (e) => {
    e.preventDefault();
    if (isCalculating) return;
    setIsCalculating(true);
    try {
      const result = calculateBarcRecommendation({
        cropId,
        conditionId,
        nutrientClasses,
        rawLandSize: landSize,
        unitId: landUnit
      });
      setCalcOutput(result);
      setInputsDirty(false);
    } finally {
      setIsCalculating(false);
    }
  };

  const handleReset = () => {
    setCropId(INITIAL_INPUTS.cropId);
    setConditionId(INITIAL_INPUTS.conditionId);
    setNutrientClasses(INITIAL_INPUTS.nutrientClasses);
    setLandSize(INITIAL_INPUTS.landSize);
    setLandUnit(INITIAL_INPUTS.landUnit);
    setCalcOutput(null);
    setInputsDirty(false);
    setUsedSampleMedium(false);
  };

  // Live conversion hint under area input (display-only)
  const liveDecimalPreview = useMemo(() => {
    const trimmed = String(landSize ?? '').trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed) || parsed <= 0) return null;
    const decimals = convertLandToDecimals(parsed, landUnit);
    if (decimals === null || decimals > MAX_AREA_DECIMALS) return null;
    return decimals;
  }, [landSize, landUnit]);

  const fieldErrors = useMemo(() => {
    if (!calcOutput || !calcOutput.errors) return {};
    return calcOutput.errors;
  }, [calcOutput]);

  const validationErrorList = useMemo(() => {
    return Object.values(fieldErrors)
      .map((err) => (isBn ? err.bn : err.en))
      .filter(Boolean);
  }, [fieldErrors, isBn]);

  const isUnsupportedSelected = Boolean(cropId && !BARC_CROP_CATALOG[cropId]);

  return (
    <section
      className="card task-card fert-page-shell animate-fade-in"
      aria-label={isBn ? 'তথ্যভিত্তিক সার মাত্রা ক্যালকুলেটর' : 'Evidence-Based Fertilizer Calculator'}
    >
      {/* Header */}
      <header className="fert-header">
        <div className="fert-header-main">
          <div className="fert-title-row">
            <span className="fert-icon-badge" aria-hidden="true">
              <Calculator size={22} />
            </span>
            <h2>
              {isBn ? 'তথ্যভিত্তিক সার মাত্রা ক্যালকুলেটর' : 'Evidence-Based Fertilizer Calculator'}
            </h2>
          </div>
          <p className="card-desc">
            {isBn
              ? 'বাংলাদেশ কৃষি গবেষণা কাউন্সিল (BARC) প্রকাশিত সার সুপারিশমালা নির্দেশিকা-২০২৪ অনুযায়ী প্রতিটি পুষ্টি উপাদানের মাটি পরীক্ষার শ্রেণি বা বসতবাড়ির টেবিল ৬ অনুসারে যাচাইকৃত সারের পরিমাণ হিসাব করুন।'
              : 'Calculate nutrient and fertilizer quantities strictly from the Bangladesh Agricultural Research Council (BARC) Fertilizer Recommendation Guide-2024 using per-nutrient soil-test classes or Homestead Table 6.'}
          </p>
        </div>

        <a
          href={BARC_OFFICIAL_SOURCE.pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="fert-basis-pill fert-source-link-pill"
        >
          <BookOpen size={14} aria-hidden="true" />
          <span>{isBn ? 'BARC FRG-2024 উৎস' : 'BARC FRG-2024 Source'}</span>
          <ExternalLink size={12} aria-hidden="true" />
        </a>
      </header>

      {/* Input Form */}
      <form onSubmit={handleCalculateSubmit} className="fert-form" noValidate>
        <div className="fert-form-grid">
          {/* 1. Crop */}
          <div className="form-group">
            <label className="input-label" htmlFor="fert-crop">
              {isBn ? '১. ফসল নির্বাচন করুন *' : '1. Select Crop *'}
            </label>
            <select
              id="fert-crop"
              className={`input-field ws-select ${fieldErrors.crop ? 'is-error' : ''}`}
              value={cropId}
              onChange={(e) => handleCropChange(e.target.value)}
              aria-invalid={!!fieldErrors.crop}
              aria-describedby={fieldErrors.crop ? 'fert-crop-error' : 'fert-crop-help'}
            >
              <option value="">
                {isBn ? '-- ফসল নির্বাচন করুন --' : '-- Select a crop --'}
              </option>
              <optgroup label={isBn ? 'সমর্থিত ফসল (BARC FRG-2024)' : 'Supported Crops (BARC FRG-2024)'}>
                {Object.values(BARC_CROP_CATALOG).map((c) => (
                  <option key={c.cropId} value={c.cropId}>
                    {isBn ? `${c.cropName.bn} (${c.cropName.en})` : `${c.cropName.en} (${c.cropName.bn})`}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isBn ? 'এখনো যুক্ত নয় (অসমর্থিত)' : 'Not Yet Integrated (Unsupported)'}>
                {UNSUPPORTED_CROP_EXAMPLES.map((u) => (
                  <option key={u.id} value={u.id}>
                    {isBn ? `${u.nameBn} (${u.nameEn}) — সমর্থিত নয়` : `${u.nameEn} (${u.nameBn}) — Unsupported`}
                  </option>
                ))}
              </optgroup>
            </select>
            {fieldErrors.crop ? (
              <p id="fert-crop-error" className="fert-field-error" role="alert">
                {isBn ? fieldErrors.crop.bn : fieldErrors.crop.en}
              </p>
            ) : (
              <p id="fert-crop-help" className="fert-field-hint">
                {isBn
                  ? 'বর্তমানে BARC FRG-2024 থেকে আলু, ধান ও টমেটোর যাচাইকৃত সারণি যুক্ত রয়েছে।'
                  : 'Currently integrates verified BARC FRG-2024 tables for Potato, Rice, and Tomato.'}
              </p>
            )}
          </div>

          {/* 2. Season / Cultivation Mode */}
          <div className="form-group">
            <label className="input-label" htmlFor="fert-condition">
              {isBn ? '২. মৌসুম / চাষের ধরন *' : '2. Season / Cultivation Mode *'}
            </label>
            <select
              id="fert-condition"
              className={`input-field ws-select ${fieldErrors.condition ? 'is-error' : ''}`}
              value={conditionId}
              onChange={(e) => handleConditionChange(e.target.value)}
              disabled={!selectedCropMeta}
              aria-invalid={!!fieldErrors.condition}
              aria-describedby={fieldErrors.condition ? 'fert-condition-error' : 'fert-condition-help'}
            >
              <option value="">
                {!selectedCropMeta
                  ? isBn ? '-- প্রথমে ফসল নির্বাচন করুন --' : '-- Select a supported crop first --'
                  : isBn ? '-- মৌসুম / চাষের ধরন নির্বাচন করুন --' : '-- Select season / cultivation mode --'}
              </option>
              {availableConditions.map((cond) => (
                <option key={cond.conditionId} value={cond.conditionId}>
                  {isBn ? cond.labelBn : cond.labelEn}
                </option>
              ))}
            </select>
            {fieldErrors.condition ? (
              <p id="fert-condition-error" className="fert-field-error" role="alert">
                {isBn ? fieldErrors.condition.bn : fieldErrors.condition.en}
              </p>
            ) : (
              <p id="fert-condition-help" className="fert-field-hint">
                {selectedConditionMeta
                  ? isBn
                    ? `প্রযোজ্য জাত: ${selectedConditionMeta.varieties}`
                    : `Reference varieties: ${selectedConditionMeta.varieties}`
                  : isBn
                    ? 'মাঠ ফসলের জন্য মৌসুম/ফলন লক্ষ্য অথবা টমেটোর ক্ষেত্রে বসতবাড়ি বাগান বেছে নিন।'
                    : 'Choose the season/yield goal for field crops, or Homestead Garden for backyard Tomato.'}
              </p>
            )}
          </div>

          {/* 3. Nutrient-Specific Soil-Test Classifications (Outcome A) OR Homestead Table 6 Note */}
          {selectedConditionMeta && selectedConditionMeta.isDirectProductSchedule ? (
            <div className="form-group fert-full-span">
              <div className="fert-soil-not-needed is-homestead" role="note">
                <Home size={17} aria-hidden="true" />
                <div>
                  <strong>
                    {isBn
                      ? 'বসতবাড়ি বাগান মোড (BARC FRG-2024 টেবিল ৬, পৃ. ৬৫)'
                      : 'Homestead Gardening Mode (BARC FRG-2024 Table 6, p. 65)'}
                  </strong>
                  <p>
                    {isBn
                      ? 'এটি কেবল ছোট বসতবাড়ির বাগানের (প্রতি শতক / ৪০.৫ বর্গমিটার) সরাসরি নির্দেশিকা—বাণিজ্যিক মাঠ ফসলের মাটি-পরীক্ষা ভিত্তিক সুপারিশের সাথে এক নয়। এর জন্য আলাদা ল্যাব মাটি পরীক্ষার শ্রেণির প্রয়োজন নেই।'
                      : 'Applies specifically to small-scale homestead gardening (per decimal / 40.5 m²) and is distinct from field-crop soil-test recommendations. No laboratory soil-test class is required.'}
                  </p>
                </div>
              </div>
            </div>
          ) : selectedConditionMeta && selectedConditionMeta.requiresSoilTest ? (
            <fieldset className="fert-nutrient-fieldset fert-full-span">
              <legend className="input-label">
                {isBn
                  ? '৩. প্রতিটি পুষ্টি উপাদানের ল্যাব মাটি পরীক্ষার শ্রেণি (BARC পরিশিষ্ট-৮, পৃ. ২১৫)'
                  : '3. Nutrient-Specific Soil-Test Fertility Class (BARC Appendix-8, p. 215)'}
              </legend>
              <div className="fert-soil-clarity-note" role="note">
                <Info size={16} aria-hidden="true" />
                <span>
                  {isBn
                    ? 'ল্যাবের মাটি পরীক্ষার রিপোর্টে প্রতিটি পুষ্টি উপাদানের যে শ্রেণি দেওয়া আছে, সেটিই নির্বাচন করুন (মাটি পরীক্ষা করাতে নিকটস্থ উপজেলা কৃষি অফিস, উপসহকারী কৃষি কর্মকর্তা [SAAO] বা SRDI মৃত্তিকা পরীক্ষাগারে যোগাযোগ করুন)। মাটির রং বা চেহারা দেখে অনুমান করবেন না।'
                    : 'Select the fertility class exactly as stated in your lab soil-test report (contact your local Upazila Agriculture Office, SAAO, or SRDI regional lab to get soil tested). Do not guess from soil colour or texture.'}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '6px' }}>
                <p className="fert-field-hint fert-fieldset-desc" style={{ margin: 0 }}>
                  {isBn
                    ? 'কোনো উপাদানের পরীক্ষা না থাকলে "তথ্য নেই" রাখুন—অথবা হাতে রিপোর্ট না থাকলে সাধারণ মাঝারি নমুনা পূরণ করে দেখতে পারেন।'
                    : 'Leave untested nutrients as "Not provided"—or fill a standard "Medium" exploratory baseline if no lab report is on hand.'}
                </p>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ fontSize: '0.8rem', padding: '5px 11px' }}
                  onClick={() => handleFillMediumBaseline(false)}
                >
                  <FlaskConical size={14} aria-hidden="true" />
                  <span>
                    {isBn
                      ? "ল্যাব রিপোর্ট নেই? 'মাঝারি (Medium)' নমুনা পূরণ করুন"
                      : "No lab report? Fill 'Medium' sample"}
                  </span>
                </button>
              </div>

              <div className="fert-nutrient-inputs-grid">
                {requiredNutrients.map((nutKey) => {
                  const productDef = BARC_FERTILIZER_PRODUCTS[nutKey];
                  if (!productDef) return null;
                  const selectId = `fert-soil-${nutKey}`;
                  const err = fieldErrors[`soil_${nutKey}`];
                  const isPhosphorus = nutKey === 'P';
                  const isRiceCrop = cropId === 'rice';
                  return (
                    <div key={nutKey} className="fert-nutrient-input-cell">
                      <label className="fert-nutrient-label" htmlFor={selectId}>
                        {isBn ? productDef.nutrientNameBn : productDef.nutrientNameEn}
                      </label>
                      <select
                        id={selectId}
                        className={`input-field ws-select ${err ? 'is-error' : ''}`}
                        value={nutrientClasses[nutKey] || ''}
                        onChange={(e) => handleNutrientClassChange(nutKey, e.target.value)}
                        aria-invalid={!!err}
                        aria-describedby={isPhosphorus ? 'fert-phosphorus-note' : undefined}
                      >
                        <option value="">
                          {isBn ? '-- নির্বাচন করুন / তথ্য নেই --' : '-- Select / Not provided --'}
                        </option>
                        {Object.values(SOIL_FERTILITY_CLASSES).map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {isBn ? cls.labelBn : cls.labelEn}
                          </option>
                        ))}
                      </select>
                      {isPhosphorus && (
                        <span id="fert-phosphorus-note" className="fert-field-hint fert-phosphorus-hint">
                          {isRiceCrop
                            ? isBn
                              ? 'পরিশিষ্ট-৮: জলাবদ্ধ ধানের ফসফরাস (Olsen-P) সীমা উঁচু জমির ফসলের চেয়ে আলাদা (যেমন মাঝারি: ১৫.১–২২.৫ µg/g)। ল্যাব রিপোর্টে ধানের জন্য প্রদত্ত শ্রেণিই নিন; কাঁচা সংখ্যা থেকে অনুমান করবেন না।'
                              : 'Appendix-8 uses separate Wetland rice Olsen-P limits (e.g. Medium: 15.1–22.5 µg/g). Use the wetland rice class from your lab report; do not infer from raw values.'
                            : isBn
                              ? 'পরিশিষ্ট-৮: উঁচু/শুকনো জমির ফসলের ফসফরাস (Olsen-P) সীমা জলাবদ্ধ ধানের চেয়ে আলাদা (যেমন মাঝারি: ১৮.১–২৭.০ µg/g)। ল্যাব রিপোর্টে উঁচু জমির ফসলের শ্রেণি নিন; কাঁচা সংখ্যা থেকে অনুমান করবেন না।'
                              : 'Appendix-8 uses separate Upland crop Olsen-P limits (e.g. Medium: 18.1–27.0 µg/g vs. wetland rice). Use the upland class from your lab report; do not infer from raw values.'}
                        </span>
                      )}
                      {err && (
                        <span className="fert-field-error" role="alert">
                          {isBn ? err.bn : err.en}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          ) : !isUnsupportedSelected ? (
            <div className="form-group fert-full-span">
              <div className="fert-soil-not-needed" role="note">
                <FlaskConical size={16} aria-hidden="true" />
                <span>
                  {isBn
                    ? '৩. মাটি পরীক্ষার তথ্য: ফসল ও মৌসুম নির্বাচন করলে প্রযোজ্য পুষ্টি উপাদানগুলোর ল্যাব শ্রেণি দেওয়ার ঘর প্রদর্শিত হবে।'
                    : '3. Soil-Test Information: Nutrient-specific soil fertility inputs will appear once you select a supported crop and cultivation mode.'}
                </span>
              </div>
            </div>
          ) : null}

          {/* 4. Land Area */}
          <div className="form-group">
            <label className="input-label" htmlFor="fert-land-size">
              {isBn ? '৪. জমির পরিমাণ *' : '4. Land Area *'}
            </label>
            <input
              id="fert-land-size"
              type="number"
              min="0.01"
              step="any"
              inputMode="decimal"
              className={`input-field ws-input ${fieldErrors.landSize ? 'is-error' : ''}`}
              value={landSize}
              onChange={(e) => handleLandSizeChange(e.target.value)}
              placeholder={isBn ? 'যেমন: ১০ বা ৩৩.৫' : 'e.g. 10 or 33.5'}
              aria-invalid={!!fieldErrors.landSize}
              aria-describedby={fieldErrors.landSize ? 'fert-size-error' : 'fert-size-help'}
            />
            {fieldErrors.landSize ? (
              <p id="fert-size-error" className="fert-field-error" role="alert">
                {isBn ? fieldErrors.landSize.bn : fieldErrors.landSize.en}
              </p>
            ) : (
              <p id="fert-size-help" className="fert-field-hint">
                {liveDecimalPreview !== null
                  ? landUnit === 'decimal'
                    ? isBn
                      ? `নির্বাচিত জমি: ${fmt(formatDisplayDecimals(liveDecimalPreview))} শতক`
                      : `Selected plot: ${formatDisplayDecimals(liveDecimalPreview)} decimals`
                    : isBn
                      ? `রূপান্তরিত জমি: ${fmt(formatDisplayDecimals(liveDecimalPreview))} শতক (১ ${LAND_UNITS[landUnit].shortBn} = ${fmt(formatDisplayDecimals(LAND_UNITS[landUnit].toDecimals))} শতক)`
                      : `Converted plot: ${formatDisplayDecimals(liveDecimalPreview)} decimals (1 ${LAND_UNITS[landUnit].shortEn} = ${formatDisplayDecimals(LAND_UNITS[landUnit].toDecimals)} decimals)`
                  : isBn
                    ? 'শূন্যের চেয়ে বড় একটি সংখ্যা লিখুন (দশমিক সংখ্যা গ্রহণযোগ্য)।'
                    : 'Enter a positive number (decimals supported).'}
              </p>
            )}
          </div>

          {/* 5. Area Unit */}
          <div className="form-group">
            <label className="input-label" htmlFor="fert-land-unit">
              {isBn ? '৫. জমির একক *' : '5. Area Unit *'}
            </label>
            <select
              id="fert-land-unit"
              className={`input-field ws-select ${fieldErrors.landUnit ? 'is-error' : ''}`}
              value={landUnit}
              onChange={(e) => handleLandUnitChange(e.target.value)}
              aria-invalid={!!fieldErrors.landUnit}
              aria-describedby={fieldErrors.landUnit ? 'fert-unit-error' : 'fert-unit-help'}
            >
              {Object.values(LAND_UNITS).map((u) => (
                <option key={u.id} value={u.id}>
                  {isBn ? u.labelBn : u.labelEn}
                </option>
              ))}
            </select>
            {fieldErrors.landUnit ? (
              <p id="fert-unit-error" className="fert-field-error" role="alert">
                {isBn ? fieldErrors.landUnit.bn : fieldErrors.landUnit.en}
              </p>
            ) : (
              <p id="fert-unit-help" className="fert-field-hint">
                {landUnit === 'bigha'
                  ? isBn
                    ? 'বাংলাদেশে অঞ্চলভেদে বিঘার মাপ ভিন্ন হতে পারে; এখানে ১ বিঘা = ৩৩ শতক ধরা হয়েছে।'
                    : 'Local bigha sizes vary across Bangladesh; calculated using standard 33 decimals/bigha.'
                  : isBn
                    ? 'সব একক নির্ভুলভাবে শতকে (Decimal) ও হেক্টরে রূপান্তর করে হিসাব করা হয়।'
                    : 'All units are converted mathematically to decimals and hectares.'}
              </p>
            )}
          </div>
        </div>

        {/* Inline Validation Banner */}
        {validationErrorList.length > 0 && (
          <div className="alert-strip danger fert-validation-banner" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>
                {isBn ? 'সঠিক হিসাবের জন্য প্রদত্ত তথ্য সংশোধন করুন:' : 'Please correct the inputs before calculating:'}
              </strong>
              <ul className="fert-error-list">
                {validationErrorList.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Form Actions */}
        <div className="fert-form-actions">
          <button type="submit" className="btn btn-primary" disabled={isCalculating}>
            <Calculator size={17} aria-hidden="true" />
            <span>{isBn ? 'সারের হিসাব দেখুন' : 'Calculate Dosage'}</span>
          </button>

          <button type="button" className="btn btn-outline" onClick={handleReset}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>{isBn ? 'রিসেট করুন' : 'Reset'}</span>
          </button>
        </div>
      </form>

      {/* Result Area */}
      <div className="fert-results-region" aria-live="polite">
        {!calcOutput ? (
          <div className="fert-pending-state" role="status">
            <Scale size={22} aria-hidden="true" />
            <div>
              <h4>
                {inputsDirty
                  ? isBn
                    ? 'তথ্য পরিবর্তিত হয়েছে — নতুন হিসাব দেখতে "সারের হিসাব দেখুন" চাপুন'
                    : 'Inputs updated — click "Calculate Dosage" to compute BARC results'
                  : isBn
                    ? 'হিসাব শুরু করতে উপরের প্রয়োজনীয় তথ্য পূরণ করুন'
                    : 'Complete the required fields above to calculate'}
              </h4>
              <p>
                {isBn
                  ? 'অনুমানভিত্তিক বা আগে থেকে ধরে নেওয়া কোনো সার সুপারিশ প্রদর্শন করা হয় না। ফসল, মৌসুম/ধরন, মাটি পরীক্ষার তথ্য (অথবা বসতবাড়ি টমেটো) এবং জমির মাপ দিয়ে "সারের হিসাব দেখুন" চাপুন।'
                  : 'No automatic or assumed fertilizer recommendation is displayed before you submit. Select crop, season/mode, nutrient soil-test classes (or Homestead Tomato), and plot area, then click Calculate Dosage.'}
              </p>
            </div>
          </div>
        ) : calcOutput.status === 'validation_error' || calcOutput.status === 'invalid_condition' ? (
          <div className="fert-pending-state is-error-state" role="status">
            <AlertTriangle size={22} aria-hidden="true" />
            <div>
              <h4>
                {isBn
                  ? 'ভুল বা অসম্পূর্ণ তথ্যের কারণে হিসাব সম্পন্ন হয়নি'
                  : 'Calculation paused due to invalid or missing input'}
              </h4>
              <p>
                {isBn
                  ? 'উপরের লাল চিহ্নিত ঘরগুলো সংশোধন করে আবার "সারের হিসাব দেখুন" বোতামে চাপ দিন।'
                  : 'Correct the highlighted fields above and click Calculate Dosage again.'}
              </p>
            </div>
          </div>
        ) : calcOutput.status === 'unsupported_crop' ? (
          <article className="result-box fert-status-box is-unsupported animate-fade-in">
            <div className="fert-status-banner">
              <span className="fert-status-pill is-unsupported">
                <Ban size={15} aria-hidden="true" />
                <span>
                  {isBn ? 'অসমর্থিত ফসল — অনুমানকৃত হার তৈরি করা হয়নি' : 'Unsupported Crop — No Rates Fabricated'}
                </span>
              </span>
            </div>

            <h4>
              {isBn
                ? `${calcOutput.unsupportedMeta?.nameBn || ''} ফসলের সারের মাত্রা এখনো এই ক্যালকুলেটরে যুক্ত হয়নি`
                : `${calcOutput.unsupportedMeta?.nameEn || 'Selected crop'} is not yet integrated in this calculator`}
            </h4>
            <p className="fert-status-desc">
              {isBn
                ? 'কৃষি নির্ভুলতা বজায় রাখতে অননুমোদিত বা অনুমাননির্ভর কোনো সার ডোজ এখানে তৈরি করা হয় না এবং অন্য ফসলের হার দিয়ে প্রতিস্থাপন করা হয় না।'
                : 'To protect crop and soil safety, unverified rates are never invented or substituted from other crops.'}
            </p>
            {calcOutput.unsupportedMeta && (
              <p className="fert-status-note">
                <BookOpen size={15} aria-hidden="true" />
                <span>
                  {isBn ? calcOutput.unsupportedMeta.frgNoteBn : calcOutput.unsupportedMeta.frgNoteEn}
                </span>
              </p>
            )}
            <div className="fert-source-box">
              <h5>
                <Info size={15} aria-hidden="true" />
                <span>{isBn ? 'যাচাইকৃত সরকারি নির্দেশিকা দেখুন' : 'Consult the Official BARC Guide'}</span>
              </h5>
              <p>
                {isBn
                  ? 'সমর্থিত ফসল (আলু, ধান, টমেটো) নির্বাচন করুন অথবা মূল BARC FRG-2024 পিডিএফ থেকে আপনার ফসলের সারণি দেখে উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                  : 'Select one of the currently supported crops (Potato, Rice, Tomato), or consult the official BARC FRG-2024 guide and your local agricultural extension officer.'}
              </p>
              <a
                href={BARC_OFFICIAL_SOURCE.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="fert-official-link"
              >
                <span>
                  {isBn
                    ? 'BARC Fertilizer Recommendation Guide-2024 (PDF) খুলুন'
                    : 'Open BARC Fertilizer Recommendation Guide-2024 (PDF)'}
                </span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          </article>
        ) : calcOutput.status === 'insufficient_information' || calcOutput.status === 'consult_extension_high_soil' ? (
          /* Insufficient Information OR High/Very High Soil Status (zero calculable nutrients) */
          <article className="result-box fert-status-box is-insufficient animate-fade-in">
            <div className="fert-status-banner">
              <span className="fert-status-pill is-warning">
                <FlaskConical size={15} aria-hidden="true" />
                <span>
                  {calcOutput.status === 'consult_extension_high_soil'
                    ? isBn
                      ? 'উচ্চ / অতি উচ্চ মাটি শ্রেণি — কৃষি কর্মকর্তার পরামর্শ প্রয়োজন'
                      : 'High / Very High Soil Status — Consult Extension Officer'
                    : isBn
                      ? 'তথ্য অসম্পূর্ণ — মাটি পরীক্ষার ফলাফল প্রয়োজন'
                      : 'Insufficient Information — Soil Test Required'}
                </span>
              </span>
            </div>

            <h4>
              {calcOutput.status === 'consult_extension_high_soil'
                ? isBn
                  ? 'High বা Very High শ্রেণির জন্য অধ্যায় ৭-এ সরাসরি সার মাত্রা নেই'
                  : 'Chapter 7 tables do not publish direct fertilizer rates for High or Very High soil status'
                : isBn
                  ? 'মাটি পরীক্ষার শ্রেণি ছাড়া এই মাঠ ফসলের সঠিক সার মাত্রা নির্ণয় করা সম্ভব নয়'
                  : 'Exact field fertilizer quantities cannot be calculated without laboratory soil-test classifications'}
            </h4>

            <dl className="fert-input-summary-grid">
              <div className="fert-summary-item">
                <dt>{isBn ? 'নির্বাচিত ফসল' : 'Selected Crop'}</dt>
                <dd>
                  {isBn
                    ? `${calcOutput.cropMeta.cropName.bn} (${calcOutput.cropMeta.cropName.en})`
                    : `${calcOutput.cropMeta.cropName.en} (${calcOutput.cropMeta.cropName.bn})`}
                </dd>
              </div>
              <div className="fert-summary-item">
                <dt>{isBn ? 'মৌসুম / ধরন' : 'Season / Condition'}</dt>
                <dd>{isBn ? calcOutput.conditionMeta.shortBn : calcOutput.conditionMeta.shortEn}</dd>
              </div>
              <div className="fert-summary-item">
                <dt>{isBn ? 'জমির পরিমাণ (রূপান্তরিত)' : 'Converted Plot Size'}</dt>
                <dd>
                  {fmt(calcOutput.rawAreaText)} {isBn ? calcOutput.unitMeta.shortBn : calcOutput.unitMeta.shortEn} (
                  {fmt(formatDisplayDecimals(calcOutput.decimals))} {isBn ? 'শতক' : 'decimals'})
                </dd>
              </div>
              <div className="fert-summary-item">
                <dt>{isBn ? 'মাটি পরীক্ষা অবস্থা' : 'Soil-Test Status'}</dt>
                <dd className="is-muted">
                  {calcOutput.status === 'consult_extension_high_soil'
                    ? isBn
                      ? `${fmt(calcOutput.summaryCounts.highOrVeryHigh)}টি High/Very High`
                      : `${calcOutput.summaryCounts.highOrVeryHigh} High/Very High`
                    : isBn
                      ? 'সরবরাহ করা হয়নি'
                      : 'Not provided'}
                </dd>
              </div>
            </dl>

            <div className="fert-context-card">
              <h5>
                <Info size={16} aria-hidden="true" />
                <span>
                  {calcOutput.status === 'consult_extension_high_soil'
                    ? isBn
                      ? 'কেন High / Very High মান হিসাব করা হয়নি'
                      : 'Why High / Very High Values Are Not Calculated Here'
                    : isBn
                      ? 'কেন হিসাব করা হয়নি ও আপনার করণীয়'
                      : 'Why This Is Unavailable & What You Need'}
                </span>
              </h5>
              <ul className="fert-context-list">
                {calcOutput.status === 'consult_extension_high_soil' ? (
                  <>
                    <li>
                      {isBn
                        ? 'BARC FRG-2024 পরিশিষ্ট-৮ (পৃ. ২১৫)-এ ৬টি শ্রেণি (Very Low, Low, Medium, Optimum, High, Very High) থাকলেও অধ্যায় ৭-এর ফসল সারণিতে কেবল প্রথম ৪টি শ্রেণির (Very Low থেকে Optimum) সরাসরি মাত্রা দেওয়া আছে।'
                        : 'While BARC FRG-2024 Appendix-8 (p. 215) defines 6 soil-test classes (Very Low through Very High), Chapter 7 crop tables provide direct rates only for the first 4 classes (Very Low to Optimum).'}
                    </li>
                    <li>
                      {isBn
                        ? 'কৃষি নির্ভুলতা রক্ষায় High বা Very High শ্রেণিকে কখনো Optimum ধরে নেওয়া হয়নি, মধ্যবর্তী মান অনুমান (interpolate) করা হয়নি, কিংবা শূন্য (০) ধরে নেওয়া হয়নি।'
                        : 'High and Very High statuses are never mapped to Optimum, interpolated, or assumed to require zero fertilizer without official confirmation.'}
                    </li>
                    <li>
                      {isBn
                        ? 'আপনার মাটি পরীক্ষার রিপোর্টে High বা Very High থাকলে জমির ইতিহাস, রক্ষণাবেক্ষণ মাত্রা বা সার বাদ দেওয়ার বিষয়ে স্থানীয় উপসহকারী কৃষি কর্মকর্তা (SAAO) বা SRDI বিশেষজ্ঞের পরামর্শ নিন।'
                        : 'Consult your local Sub-Assistant Agricultural Officer (SAAO) or SRDI specialist regarding maintenance applications or nutrient omission for High / Very High test results.'}
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      {isBn
                        ? 'BARC FRG-2024 (অধ্যায় ১.২, পৃ. ২) স্পষ্টভাবে জানায় যে এটি কোনো সর্বজনীন "ব্ল্যাঙ্কেট" সুপারিশ নয়। মাঠ ফসলের জন্য অধ্যায় ৭-এ প্রতিটি পুষ্টি উপাদানের আলাদা মাটি-পরীক্ষা শ্রেণি (Very Low–Optimum) প্রয়োজন।'
                        : 'BARC FRG-2024 (Section 1.2, p. 2) explicitly states it is not a blanket recommendation. Chapter 7 field-crop calculations require nutrient-specific soil-test classes.'}
                    </li>
                    <li>
                      {isBn
                        ? 'মাটি পরীক্ষা না থাকলে FRG-2024 অনুযায়ী সংশ্লিষ্ট কৃষি-পরিবেশ অঞ্চল (AEZ ১–৩০) ও শস্যবিন্যাস (অধ্যায় ৮, পৃ. ১৬০–২০১) দেখে মাত্রা নির্ধারণ করতে হয়—যা এই ফরমে ভুয়া অনুমান হিসেবে বসানো হয়নি।'
                        : 'When site-specific soil tests are unavailable, FRG-2024 relies on Agro-Ecological Zone (AEZ 1–30) cropping-pattern tables (Chapter 8, pp. 160–201), which are not assumed here.'}
                    </li>
                    <li>
                      {isBn
                        ? 'প্রয়োজনীয় তথ্য: SRDI বা উপজেলা কৃষি অফিস থেকে মাটি পরীক্ষার প্রতিটি পুষ্টি উপাদানের শ্রেণি সংগ্রহ করে উপরে নির্বাচন করুন; অথবা ছোট বসতবাড়ির টমেটো বাগানের জন্য "বসতবাড়ির বাগান টমেটো (টেবিল ৬)" বেছে নিন।'
                        : 'What you need: Obtain per-nutrient soil fertility classes from SRDI or your Upazila Agriculture Office and enter them above—or choose "Homestead Garden Tomato (Table 6)" for backyard tomato plots.'}
                    </li>
                  </>
                )}
              </ul>
              <p className="fert-field-hint" style={{ marginTop: '8px' }}>
                {isBn
                  ? 'সাধারণত জেলা বা আঞ্চলিক SRDI মৃত্তিকা পরীক্ষাগার এবং উপজেলা কৃষি অফিসের (SAAO) মাধ্যমে নামমাত্র ফিতে মাটি পরীক্ষা করানো যায়।'
                  : 'Soil samples can be tested at district/regional SRDI laboratories or via your Upazila Agriculture Office (SAAO).'}
              </p>
              {calcOutput.status === 'insufficient_information' && (
                <div style={{ marginTop: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ fontSize: '0.84rem', padding: '6px 12px' }}
                    onClick={() => handleFillMediumBaseline(true)}
                  >
                    <FlaskConical size={15} aria-hidden="true" />
                    <span>
                      {isBn
                        ? "ল্যাব রিপোর্ট হাতে নেই? সাধারণ 'মাঝারি (Medium)' উর্বরতা ধরে নমুনা হিসাব দেখুন"
                        : "No lab report yet? View exploratory 'Medium' fertility baseline"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="fert-source-box">
              <a
                href={BARC_OFFICIAL_SOURCE.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="fert-official-link"
              >
                <span>
                  {isBn
                    ? `উৎস: ${BARC_OFFICIAL_SOURCE.publicationBn} — ${calcOutput.conditionMeta.source.section} (বই পৃ. ${fmt(calcOutput.conditionMeta.source.bookPage)})`
                    : `Source: ${BARC_OFFICIAL_SOURCE.publicationEn} — ${calcOutput.conditionMeta.source.section} (Book p. ${calcOutput.conditionMeta.source.bookPage}, PDF p. ${calcOutput.conditionMeta.source.pdfPage})`}
                </span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>

            <p className="fert-mandatory-disclaimer" role="note">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                {isBn
                  ? 'এই সুপারিশ প্রকাশিত কৃষি নির্দেশিকা ও প্রদত্ত তথ্যের ভিত্তিতে তৈরি। জমির প্রকৃত অবস্থা ও মাটির পরীক্ষার ফল অনুযায়ী সারের প্রয়োজন পরিবর্তিত হতে পারে। গুরুত্বপূর্ণ সিদ্ধান্তের আগে স্থানীয় উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                  : 'This recommendation is based on published agricultural guidance and the information provided. Actual fertilizer requirements may vary depending on field conditions and soil-test results. Consult your local agricultural extension officer before making critical decisions.'}
              </span>
            </p>
          </article>
        ) : (
          /* Official or Partial BARC Recommendation Dashboard */
          <div className="result-box fert-result-dashboard animate-fade-in">
            {/* 1. Recommendation Status */}
            <div className="result-header fert-result-header">
              <div className="fert-result-title-group">
                <CheckCircle2 size={21} className="fert-success-icon" aria-hidden="true" />
                <div>
                  <span className="fert-result-kicker">
                    {calcOutput.mode === 'direct_homestead_schedule'
                      ? isBn
                        ? 'সাধারণ বসতবাড়ি রেফারেন্স (BARC FRG-2024 টেবিল ৬ · মাঠ ফসল নয়)'
                        : 'GENERAL HOMESTEAD REFERENCE (BARC FRG-2024 TABLE 6 · NOT FIELD CROP)'
                      : calcOutput.status === 'partial_recommendation'
                        ? isBn
                          ? 'আংশিক — BARC FRG-2024 টেবিলভিত্তিক সুপারিশের পরিসর'
                          : 'PARTIAL — BARC FRG-2024 TABLE-BASED RECOMMENDATION RANGE'
                        : isBn
                          ? 'BARC FRG-2024 টেবিলভিত্তিক সুপারিশের পরিসর'
                          : 'BARC FRG-2024 TABLE-BASED RECOMMENDATION RANGE'}
                  </span>
                  <h4>
                    {calcOutput.mode === 'direct_homestead_schedule'
                      ? isBn
                        ? 'বসতবাড়ি বাগান টমেটো: প্রতি শতক সারের পরিমাণ'
                        : 'Homestead Garden Tomato: Calculated Quantities'
                      : isBn
                        ? 'BARC FRG-2024 টেবিলভিত্তিক সুপারিশের পরিসর'
                        : 'BARC FRG-2024 Table-Based Recommendation Range'}
                  </h4>
                </div>
              </div>

              <span className={`fert-estimate-badge ${calcOutput.status === 'partial_recommendation' ? 'is-partial' : ''}`}>
                {calcOutput.mode === 'direct_homestead_schedule'
                  ? isBn ? 'বসতবাড়ি টেবিল ৬' : 'Homestead Table 6'
                  : calcOutput.status === 'partial_recommendation'
                    ? isBn
                      ? `আংশিক পরিসর (${fmt(calcOutput.summaryCounts.calculated)}/${fmt(calcOutput.summaryCounts.total)})`
                      : `Partial Range (${calcOutput.summaryCounts.calculated}/${calcOutput.summaryCounts.total})`
                    : isBn ? 'টেবিলভিত্তিক পরিসর' : 'Table Range'}
              </span>
            </div>

            {usedSampleMedium && (
              <div className="alert-strip warning fert-partial-warning" role="note">
                <AlertTriangle size={18} aria-hidden="true" />
                <div className="fert-partial-warning-body">
                  <strong>
                    {isBn
                      ? "নমুনা 'মাঝারি (Medium)' বেসলাইন — প্রকৃত ল্যাব মাটি পরীক্ষার বিকল্প নয়"
                      : "Exploratory 'Medium' Baseline — Not a Substitute for a Lab Soil Test"}
                  </strong>
                  <span>
                    {isBn
                      ? 'আপনার অনুরোধ অনুযায়ী প্রতিটি পুষ্টি উপাদানে "মাঝারি (Medium)" ধরে BARC FRG-2024 অনুযায়ী এই সাধারণ হিসাবটি দেখানো হচ্ছে। চূড়ান্ত সার প্রয়োগের আগে নিকটস্থ SRDI ল্যাব বা উপসহকারী কৃষি কর্মকর্তার (SAAO) মাধ্যমে মাটি পরীক্ষা করে নিন।'
                      : 'Calculated using the "Medium" soil-test class across all required nutrients as an exploratory reference. Test your soil via SRDI or consult your local SAAO before final field application.'}
                  </span>
                </div>
              </div>
            )}

            {calcOutput.status === 'partial_recommendation' && (() => {
              const missingLabels = calcOutput.products
                .filter((p) => p.availability === 'missing_soil_test')
                .map((p) => (isBn ? p.nutrientBn : p.nutrientEn));
              const highLabels = calcOutput.products
                .filter((p) => p.availability === 'high_consult_extension')
                .map((p) => (isBn ? p.nutrientBn : p.nutrientEn));
              return (
                <div className="alert-strip warning fert-partial-warning" role="alert">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div className="fert-partial-warning-body">
                    <strong>
                      {isBn
                        ? 'এটি শুধু কিছু পুষ্টি উপাদানের আংশিক হিসাব। এটি আপনার জমির সম্পূর্ণ সার পরিকল্পনা নয়। সম্পূর্ণ সুপারিশ হিসেবে এই পরিমাণ প্রয়োগ করবেন না।'
                        : 'This is only a partial nutrient calculation. It is not a complete fertilizer plan for your field. Do not apply it as the full recommended dose.'}
                    </strong>
                    <ul className="fert-partial-warning-list">
                      {missingLabels.length > 0 && (
                        <li>
                          {isBn
                            ? `মাটি পরীক্ষার তথ্য অনুপস্থিত (হিসাব করা হয়নি): ${missingLabels.join(', ')}`
                            : `Missing soil-test status (not calculated): ${missingLabels.join(', ')}`}
                        </li>
                      )}
                      {highLabels.length > 0 && (
                        <li>
                          {isBn
                            ? `High / Very High — কৃষি কর্মকর্তার পরামর্শ প্রয়োজন (হিসাব করা হয়নি): ${highLabels.join(', ')}`
                            : `High / Very High — extension-officer consultation required (not calculated): ${highLabels.join(', ')}`}
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              );
            })()}

            {/* 2. Plot Summary */}
            <dl className="fert-input-summary-grid">
              <div className="fert-summary-item">
                <dt>{isBn ? 'নির্বাচিত ফসল' : 'Selected Crop'}</dt>
                <dd>
                  {isBn
                    ? `${calcOutput.cropMeta.cropName.bn} (${calcOutput.cropMeta.cropName.en})`
                    : `${calcOutput.cropMeta.cropName.en} (${calcOutput.cropMeta.cropName.bn})`}
                </dd>
              </div>

              <div className="fert-summary-item">
                <dt>{isBn ? 'মৌসুম / চাষের ধরন' : 'Season / Mode'}</dt>
                <dd>{isBn ? calcOutput.conditionMeta.shortBn : calcOutput.conditionMeta.shortEn}</dd>
              </div>

              <div className="fert-summary-item">
                <dt>{isBn ? 'জমির পরিমাণ (রূপান্তরসহ)' : 'Plot Size (Converted)'}</dt>
                <dd>
                  {fmt(calcOutput.rawAreaText)} {isBn ? calcOutput.unitMeta.shortBn : calcOutput.unitMeta.shortEn}
                  <span className="fert-summary-sub">
                    {' '}
                    ({fmt(formatDisplayDecimals(calcOutput.decimals))} {isBn ? 'শতক' : 'decimals'} ·{' '}
                    {fmt(calcOutput.hectares.toFixed(4))} {isBn ? 'হেক্টর' : 'ha'})
                  </span>
                </dd>
              </div>

              <div className="fert-summary-item">
                <dt>{isBn ? 'মাটি পরীক্ষার ভিত্তি' : 'Soil-Test Basis'}</dt>
                <dd>
                  {calcOutput.mode === 'direct_homestead_schedule'
                    ? isBn
                      ? 'প্রযোজ্য নয় (বসতবাড়ি টেবিল ৬)'
                      : 'Not required (Table 6 homestead)'
                    : isBn
                      ? `${fmt(calcOutput.summaryCounts.calculated)}/${fmt(calcOutput.summaryCounts.total)} উপাদানে প্রদত্ত`
                      : `${calcOutput.summaryCounts.calculated}/${calcOutput.summaryCounts.total} nutrients provided`}
                </dd>
              </div>
            </dl>

            {/* 3. Verified Fertilizer Quantities */}
            <div className="fert-dosage-section">
              <div className="fert-subhead">
                <Layers size={16} aria-hidden="true" />
                <h5>
                  {calcOutput.mode === 'direct_homestead_schedule'
                    ? isBn
                      ? `হিসাবকৃত বসতবাড়ি সারের পরিমাণ (${fmt(formatDisplayDecimals(calcOutput.decimals))} শতকের জন্য)`
                      : `Calculated Homestead Fertilizer Quantities (for ${formatDisplayDecimals(calcOutput.decimals)} decimals)`
                    : isBn
                      ? `বাণিজ্যিক সারের পরিমাণ (Appendix-10 রূপান্তর অনুযায়ী · ${fmt(formatDisplayDecimals(calcOutput.decimals))} শতকের জন্য)`
                      : `Commercial Fertilizer Quantities (Appendix-10 Conversion · for ${formatDisplayDecimals(calcOutput.decimals)} decimals)`}
                </h5>
              </div>

              <div className="fert-dosage-grid">
                {calcOutput.products.map((item) => {
                  const isUnavailable =
                    item.availability === 'missing_soil_test' ||
                    item.availability === 'high_consult_extension';
                  return (
                    <article
                      key={item.key}
                      className={`stat-card fert-dosage-card is-${item.tone} ${
                        item.availability === 'not_required' ? 'is-not-required' : ''
                      } ${isUnavailable ? 'is-unavailable-nutrient' : ''}`}
                    >
                      <div className={`stat-icon ${item.tone}`} aria-hidden="true">
                        <Sprout size={20} />
                      </div>
                      <div className="fert-dosage-content">
                        <span className="fert-dosage-name">
                          {isBn ? item.productNameBn : item.productNameEn}
                        </span>

                        {item.availability === 'missing_soil_test' ? (
                          <strong className="fert-dosage-status-text is-missing">
                            {isBn ? 'অনির্ধারিত (তথ্য নেই)' : 'Unavailable (No test)'}
                          </strong>
                        ) : item.availability === 'high_consult_extension' ? (
                          <strong className="fert-dosage-status-text is-high">
                            {isBn
                              ? `${item.soilClassMeta.shortBn} — কৃষি কর্মকর্তার পরামর্শ নিন`
                              : `${item.soilClassMeta.shortEn} — Consult extension`}
                          </strong>
                        ) : (
                          <strong className="fert-dosage-value">
                            {item.availability === 'not_required'
                              ? isBn ? 'প্রয়োজন নেই (–)' : 'Not required (–)'
                              : item.isZeroPrinted
                                ? isBn ? '০ কেজি' : '0 kg'
                                : formatRangeDisplay(item.minKg, item.maxKg, isBn ? 'কেজি' : 'kg', isBn)}
                          </strong>
                        )}

                        <span className="fert-dosage-nutrient">
                          {isBn ? item.nutrientBn : item.nutrientEn}
                          {item.soilClassMeta && (
                            <>
                              {' · '}
                              {isBn ? item.soilClassMeta.shortBn : item.soilClassMeta.shortEn}
                            </>
                          )}
                        </span>

                        {item.availability === 'calculated' && item.nutrientRangeKgHa && (
                          <span className="fert-dosage-rate">
                            {isBn
                              ? `মূল পুষ্টি: ${fmt(item.nutrientRangeKgHa[0])}–${fmt(item.nutrientRangeKgHa[1])} কেজি/হে.`
                              : `Elemental: ${item.nutrientRangeKgHa[0]}–${item.nutrientRangeKgHa[1]} kg/ha`}
                          </span>
                        )}

                        {item.availability === 'calculated' && item.altProductRange && (
                          <span className="fert-dosage-rate">
                            {isBn ? item.altProductRange.labelBn : item.altProductRange.labelEn}:{' '}
                            {formatRangeDisplay(
                              item.altProductRange.minKg,
                              item.altProductRange.maxKg,
                              isBn ? 'কেজি' : 'kg',
                              isBn
                            )}
                          </span>
                        )}

                        <span className="fert-dosage-rate">
                          {isBn ? item.basisBn : item.basisEn}
                        </span>
                      </div>
                    </article>
                  );
                })}

                {/* Organic Fertilizer card when present in Chapter 7 table */}
                {calcOutput.organicFertilizer && (
                  <article className="stat-card fert-dosage-card is-slate">
                    <div className="stat-icon green" aria-hidden="true">
                      <Sprout size={20} />
                    </div>
                    <div className="fert-dosage-content">
                      <span className="fert-dosage-name">
                        {isBn ? 'জৈব সার / পচা গোবর (OF)' : 'Organic Fertilizer (OF)'}
                      </span>
                      <strong className="fert-dosage-value">
                        {fmt(formatDisplayKg(calcOutput.organicFertilizer.plotKg))}{' '}
                        {isBn ? 'কেজি' : 'kg'}
                      </strong>
                      <span className="fert-dosage-nutrient">
                        {isBn
                          ? `(${fmt(calcOutput.organicFertilizer.plotTon.toFixed(2))} টন)`
                          : `(${calcOutput.organicFertilizer.plotTon.toFixed(2)} tonnes)`}
                      </span>
                      <span className="fert-dosage-rate">
                        {isBn
                          ? `FRG-2024 সারণি: ${fmt(calcOutput.organicFertilizer.tonPerHa)} টন/হেক্টর`
                          : `FRG-2024 table: ${calcOutput.organicFertilizer.tonPerHa} t/ha`}
                      </span>
                    </div>
                  </article>
                )}
              </div>

              {/* Nutrient Summary Table for Chapter 7 Soil-Test Mode */}
              {calcOutput.nutrientsPlot.length > 0 && (
                <div className="fert-nutrient-breakdown">
                  <h5>
                    {isBn
                      ? 'উপাদানভিত্তিক হিসাব সারণি (মৌল কেজি বনাম বাণিজ্যিক সার গুণক)'
                      : 'Per-Nutrient Calculation Breakdown (Elemental kg vs. Appendix-10 Factor)'}
                  </h5>
                  <div className="fert-table-scroll">
                    <table className="fert-nutrient-table">
                      <thead>
                        <tr>
                          <th>{isBn ? 'পুষ্টি উপাদান' : 'Nutrient'}</th>
                          <th>{isBn ? 'মাটি পরীক্ষা শ্রেণি' : 'Soil Class'}</th>
                          <th>{isBn ? 'BARC সারণি (কেজি/হে.)' : 'BARC Table (kg/ha)'}</th>
                          <th>{isBn ? 'জমির জন্য মৌল (কেজি)' : 'Elemental for Plot (kg)'}</th>
                          <th>{isBn ? 'গুণক (পরিশিষ্ট-১০)' : 'Appendix-10'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {calcOutput.nutrientsPlot.map((nut) => {
                          const matchingProduct = calcOutput.products.find((p) => p.key === nut.nutrientKey);
                          return (
                            <tr key={nut.nutrientKey}>
                              <td>{isBn ? nut.nutrientNameBn : nut.nutrientNameEn}</td>
                              <td>{isBn ? nut.soilClassMeta.shortBn : nut.soilClassMeta.shortEn}</td>
                              <td>
                                {nut.availability === 'missing_soil_test'
                                  ? isBn ? 'তথ্য নেই' : 'Not provided'
                                  : nut.availability === 'high_consult_extension'
                                    ? isBn ? 'সারণিতে নেই (High/Very High)' : 'Not in table (High/Very High)'
                                    : nut.availability === 'not_required'
                                      ? '—'
                                      : nut.kgHaRange[0] === nut.kgHaRange[1]
                                        ? fmt(nut.kgHaRange[0])
                                        : `${fmt(nut.kgHaRange[0])}–${fmt(nut.kgHaRange[1])}`}
                              </td>
                              <td>
                                {nut.availability === 'missing_soil_test'
                                  ? isBn ? 'অনির্ধারিত' : 'Unavailable'
                                  : nut.availability === 'high_consult_extension'
                                    ? isBn ? 'কৃষি কর্মকর্তার পরামর্শ নিন' : 'Consult extension'
                                    : nut.availability === 'not_required'
                                      ? isBn ? 'প্রয়োজন নেই' : 'Not required'
                                      : formatRangeDisplay(nut.plotMinKg, nut.plotMaxKg, isBn ? 'কেজি' : 'kg', isBn)}
                              </td>
                              <td>
                                {matchingProduct?.conversionFactor
                                  ? `× ${fmt(matchingProduct.conversionFactor)}`
                                  : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Official Application Schedule */}
            {calcOutput.conditionMeta.applicationSchedule && (
              <div className="fert-schedule-card">
                <div className="fert-guidance-header">
                  <CalendarClock size={17} aria-hidden="true" />
                  <h5>
                    {isBn
                      ? 'প্রয়োগ পদ্ধতি ও সময়সূচি (BARC FRG-2024 অনুযায়ী)'
                      : 'Verified Application Method & Schedule (BARC FRG-2024)'}
                  </h5>
                </div>
                <ol className="fert-schedule-list">
                  {(isBn
                    ? calcOutput.conditionMeta.applicationSchedule.stagesBn
                    : calcOutput.conditionMeta.applicationSchedule.stagesEn
                  ).map((stage, idx) => (
                    <li key={idx}>{stage}</li>
                  ))}
                </ol>
              </div>
            )}

            {/* 5. Source Transparency & Calculation Context */}
            <div className="fert-context-card">
              <h5>
                <BookOpen size={16} aria-hidden="true" />
                <span>{isBn ? 'উৎস স্বচ্ছতা, শর্তাবলি ও সীমাবদ্ধতা' : 'Source Transparency, Conditions & Limitations'}</span>
              </h5>
              <ul className="fert-context-list">
                <li>
                  {isBn
                    ? `প্রকাশনা ও সংস্থা: ${BARC_OFFICIAL_SOURCE.organizationBn} — ${BARC_OFFICIAL_SOURCE.publicationBn}`
                    : `Source: ${BARC_OFFICIAL_SOURCE.organizationEn} — ${BARC_OFFICIAL_SOURCE.publicationEn}`}
                </li>
                <li>
                  {isBn
                    ? `উৎস অবস্থান: ${calcOutput.conditionMeta.source.section} | সারণি: ${calcOutput.conditionMeta.source.table} | বইয়ের পৃষ্ঠা: ${fmt(calcOutput.conditionMeta.source.bookPage)} (পিডিএফ পৃ. ${fmt(calcOutput.conditionMeta.source.pdfPage)})`
                    : `Reference: ${calcOutput.conditionMeta.source.section} | Table: ${calcOutput.conditionMeta.source.table} | Book p. ${calcOutput.conditionMeta.source.bookPage} (PDF p. ${calcOutput.conditionMeta.source.pdfPage})`}
                </li>
                <li>
                  {isBn
                    ? `প্রযোজ্য জাত ও ফলন লক্ষ্য: ${calcOutput.conditionMeta.varieties} (${calcOutput.conditionMeta.yieldGoal})`
                    : `Applicable varieties & yield goal: ${calcOutput.conditionMeta.varieties} (${calcOutput.conditionMeta.yieldGoal})`}
                </li>
                {calcOutput.mode === 'soil_test_barc_chapter7' && (
                  <>
                    <li>
                      {isBn
                        ? 'টেবিলভিত্তিক পরিসর ও সীমাবদ্ধতা: এখানে অধ্যায় ৭-এর শ্রেণিভিত্তিক সারণির সর্বনিম্ন–সর্বোচ্চ পরিসর দেখানো হয়েছে (পরিশিষ্ট-৯-এর প্রকৃত সংখ্যাত্মক রিগ্রেশন সমীকরণ Y = a + bx প্রয়োগ করা হয়নি, এবং এটি কোনো একক নির্ভুল ডোজ নয়)। শ্রেণির উপরের সীমায় মান থাকলে কম মাত্রা এবং নিচের সীমায় থাকলে বেশি মাত্রা প্রযোজ্য।'
                        : 'Table-based range scope: Uses Chapter 7 soil-class table ranges (not the Appendix-9 numerical regression equation Y = a + bx, and not a single exact personalized dose). Within a class range, use the lower end near the top of the class and the upper end near the bottom.'}
                    </li>
                    <li>
                      {isBn
                        ? 'DAP প্রতিস্থাপন সতর্কতা: এখানে ফসফরাসের জন্য কেবল TSP (২০% P) হিসাব করা হয়েছে। DAP-তে ২০% P-এর পাশাপাশি ১৮% নাইট্রোজেন (N) থাকে; তাই ইউরিয়ার মাত্রা কমিয়ে সমন্বয় না করে TSP-এর বদলে DAP ব্যবহার করা যাবে না (এখানে DAP সমন্বয় হিসাব নেই)।'
                        : 'DAP substitution warning: Phosphorus is calculated as TSP (20% P) only. Because DAP also supplies 18% Nitrogen (N), DAP cannot be substituted for TSP without recalculating and adjusting the Urea (N) dose (this calculator does not include a DAP-vs-TSP solver).'}
                    </li>
                  </>
                )}
                {calcOutput.conditionMeta.sourceNoteEn && (
                  <li>
                    {isBn
                      ? calcOutput.conditionMeta.sourceNoteBn
                      : calcOutput.conditionMeta.sourceNoteEn}
                  </li>
                )}
                <li>
                  {isBn
                    ? 'জমির একক রূপান্তর ও মাটি: ১ হেক্টর = ২৪৭.১০৫ শতক, ১ একর = ১০০ শতক, ১ বিঘা = ৩৩ শতক (আঞ্চলিক বিঘার মাপ ভিন্ন হতে পারে)। মাটির বুনট (দোআঁশ/এঁটেল/বেলে) দিয়ে কোনো অনুমানমূলক গুণক প্রয়োগ করা হয়নি।'
                    : 'Unit & soil rules: 1 ha = 247.105 decimals, 1 acre = 100 decimals, 1 bigha = 33 decimals (regional bigha sizes vary). No unverified soil-texture multiplier is applied.'}
                </li>
              </ul>
              <a
                href={BARC_OFFICIAL_SOURCE.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="fert-official-link"
              >
                <span>
                  {isBn
                    ? 'অফিশিয়াল BARC FRG-2024 পিডিএফ নির্দেশিকা পড়ুন'
                    : 'View Official BARC FRG-2024 PDF Guide'}
                </span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>

            {/* 6. Responsible Agricultural Guidance & Mandatory Disclaimer */}
            <div className="fert-guidance-card">
              <div className="fert-guidance-header">
                <ShieldCheck size={17} aria-hidden="true" />
                <h5>
                  {isBn ? 'নিরাপদ সার প্রয়োগ ও সাধারণ সতর্কতা' : 'Responsible Use & General Safety Guidance'}
                </h5>
              </div>
              <ul className="fert-guidance-list">
                <li>
                  {isBn
                    ? 'ব্যবহারের আগে সারের মোড়কে থাকা নির্দেশিকা ও মাত্রা ভালোভাবে পড়ে নিন।'
                    : 'Read and follow the instructions on the fertilizer product packaging.'}
                </li>
                <li>
                  {isBn
                    ? 'ভারী বৃষ্টির ঠিক আগে বা দাঁড়ানো পানিতে ইউরিয়া ছিটানো থেকে বিরত থাকুন (FRG-2024 পৃ. ৪৮)।'
                    : 'Avoid applying Urea onto standing water or immediately before heavy rainfall (FRG-2024 p. 48).'}
                </li>
                <li>
                  {isBn
                    ? 'সার প্রয়োগের সময় সরাসরি খালি হাতে বা চোখে লাগা এড়িয়ে চলুন এবং কাজ শেষে হাত ভালোভাবে ধুয়ে নিন।'
                    : 'Avoid direct skin or eye contact and wash hands thoroughly after handling fertilizers.'}
                </li>
                <li>
                  {isBn
                    ? 'সার শিশুদের নাগালের বাইরে এবং খাদ্য ও পানীয় জলের উৎস থেকে দূরে শুষ্ক স্থানে সংরক্ষণ করুন।'
                    : 'Store fertilizers securely away from children, food, and drinking water sources.'}
                </li>
              </ul>

              <p className="fert-mandatory-disclaimer" role="note">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  {isBn
                    ? 'এই সুপারিশ প্রকাশিত কৃষি নির্দেশিকা ও প্রদত্ত তথ্যের ভিত্তিতে তৈরি। জমির প্রকৃত অবস্থা ও মাটির পরীক্ষার ফল অনুযায়ী সারের প্রয়োজন পরিবর্তিত হতে পারে। গুরুত্বপূর্ণ সিদ্ধান্তের আগে স্থানীয় উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                    : 'This recommendation is based on published agricultural guidance and the information provided. Actual fertilizer requirements may vary depending on field conditions and soil-test results. Consult your local agricultural extension officer before making critical decisions.'}
                </span>
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
