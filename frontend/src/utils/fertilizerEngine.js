import {
  BARC_CROP_CATALOG,
  BARC_FERTILIZER_PRODUCTS,
  DECIMALS_PER_HECTARE,
  LAND_UNITS,
  MAX_AREA_DECIMALS,
  SOIL_FERTILITY_CLASSES,
  UNSUPPORTED_CROP_EXAMPLES
} from '../data/fertilizerRecommendations.js';

const UNSUPPORTED_MAP = new Map(UNSUPPORTED_CROP_EXAMPLES.map((item) => [item.id, item]));

export function toBengaliDigits(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/[0-9]/g, (d) => ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'][parseInt(d, 10)]);
}

export function formatNumber(val, isBn = false) {
  return isBn ? toBengaliDigits(val) : String(val);
}

/**
 * Display-only rounding helper. Internal calculations always retain full floating-point precision.
 */
export function formatDisplayKg(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const clean = Math.round((value + Number.EPSILON) * 1e8) / 1e8;
  if (clean === 0) return '0';
  if (clean < 0.01) return clean.toFixed(4);
  if (clean < 1) return clean.toFixed(2);
  return clean.toFixed(1);
}

export function formatDisplayDecimals(value) {
  const clean = Math.round((value + Number.EPSILON) * 1e6) / 1e6;
  if (Number.isInteger(clean)) return String(clean);
  if (clean < 1) return clean.toFixed(2);
  return clean.toFixed(2).replace(/\.?0+$/, '');
}

export function formatRangeDisplay(min, max, unitStr, isBn = false) {
  const minStr = formatDisplayKg(min);
  const maxStr = formatDisplayKg(max);
  const raw = minStr === maxStr ? `${minStr} ${unitStr}` : `${minStr} – ${maxStr} ${unitStr}`;
  return formatNumber(raw, isBn);
}

export function convertLandToDecimals(numericArea, unitId) {
  const unitMeta = LAND_UNITS[unitId];
  if (!unitMeta) return null;
  return numericArea * unitMeta.toDecimals;
}

/**
 * Returns the ordered nutrient keys required by a BARC Chapter 7 crop condition.
 */
export function getRequiredNutrientsForCondition(conditionMeta) {
  if (!conditionMeta || !conditionMeta.requiresSoilTest || !conditionMeta.nutrientRatesKgHa) {
    return [];
  }
  const sampleRow =
    conditionMeta.nutrientRatesKgHa.medium ||
    conditionMeta.nutrientRatesKgHa.optimum ||
    Object.values(conditionMeta.nutrientRatesKgHa)[0];
  return sampleRow ? Object.keys(sampleRow) : [];
}

export function validateCalculatorInputs({ cropId, conditionId, nutrientClasses = {}, rawLandSize, unitId }) {
  const errors = {};

  if (!cropId) {
    errors.crop = {
      bn: 'অনুগ্রহ করে তালিকা থেকে একটি ফসল নির্বাচন করুন।',
      en: 'Please select a crop from the list.'
    };
    return { isValid: false, status: 'validation_error', errors };
  }

  if (UNSUPPORTED_MAP.has(cropId) || !BARC_CROP_CATALOG[cropId]) {
    return {
      isValid: false,
      status: 'unsupported_crop',
      unsupportedMeta: UNSUPPORTED_MAP.get(cropId) || {
        id: cropId,
        nameBn: cropId,
        nameEn: cropId,
        frgNoteBn: 'এই ফসলের যাচাইকৃত তথ্য এখনো যুক্ত হয়নি।',
        frgNoteEn: 'Verified data for this crop is not yet integrated.'
      },
      errors
    };
  }

  const cropMeta = BARC_CROP_CATALOG[cropId];
  if (!conditionId) {
    errors.condition = {
      bn: 'অনুগ্রহ করে প্রযোজ্য মৌসুম বা চাষের ধরন নির্বাচন করুন।',
      en: 'Please select the season or cultivation mode.'
    };
    return { isValid: false, status: 'validation_error', errors };
  }

  const conditionMeta = cropMeta.conditions.find((c) => c.conditionId === conditionId) || null;
  if (!conditionMeta) {
    errors.condition = {
      bn: 'নির্বাচিত ফসলের জন্য এই মৌসুম বা চাষের ধরন প্রযোজ্য নয়।',
      en: 'Selected season or cultivation condition is not valid for this crop.'
    };
    return { isValid: false, status: 'invalid_condition', errors };
  }

  if (!unitId || !LAND_UNITS[unitId]) {
    errors.landUnit = {
      bn: 'অনুগ্রহ করে একটি সমর্থিত জমির একক নির্বাচন করুন।',
      en: 'Please select a supported land area unit.'
    };
  }

  const trimmedSize = String(rawLandSize ?? '').trim();
  if (!trimmedSize) {
    errors.landSize = {
      bn: 'অনুগ্রহ করে জমির পরিমাণ লিখুন।',
      en: 'Please enter your land area.'
    };
  } else {
    const parsed = Number(trimmedSize);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
      errors.landSize = {
        bn: 'অনুগ্রহ করে সঠিক সংখ্যা লিখুন (যেমন: ১০ বা ৩৩.৫)।',
        en: 'Please enter a valid numeric value (e.g. 10 or 33.5).'
      };
    } else if (parsed === 0) {
      errors.landSize = {
        bn: 'জমির পরিমাণ শূন্য (০) হতে পারে না; শূন্যের চেয়ে বড় সংখ্যা লিখুন।',
        en: 'Land area cannot be zero; please enter a value greater than 0.'
      };
    } else if (parsed < 0) {
      errors.landSize = {
        bn: 'জমির পরিমাণ ঋণাত্মক হতে পারবে না।',
        en: 'Land area cannot be negative.'
      };
    } else if (LAND_UNITS[unitId]) {
      const decimals = convertLandToDecimals(parsed, unitId);
      if (decimals > MAX_AREA_DECIMALS) {
        errors.landSize = {
          bn: 'জমির পরিমাণ ১,০০,০০০ শতকের (১,০০০ একর) বেশি হতে পারবে না। সংখ্যা ও একক যাচাই করুন।',
          en: 'Entered land area exceeds 100,000 decimals (1,000 acres). Please verify the number and unit.'
        };
      }
    }
  }

  const requiredNutrients = getRequiredNutrientsForCondition(conditionMeta);
  const normalizedNutrientClasses = {};
  if (conditionMeta.requiresSoilTest) {
    for (const nutrientKey of requiredNutrients) {
      const rawCls = nutrientClasses?.[nutrientKey];
      const clsId = rawCls ? String(rawCls).trim() : 'unknown';
      if (!SOIL_FERTILITY_CLASSES[clsId]) {
        errors[`soil_${nutrientKey}`] = {
          bn: `${nutrientKey} উপাদানের মাটি পরীক্ষার শ্রেণি সঠিক নয়।`,
          en: `Invalid soil-test interpretation class selected for ${nutrientKey}.`
        };
      } else {
        normalizedNutrientClasses[nutrientKey] = clsId;
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, status: 'validation_error', errors };
  }

  return {
    isValid: true,
    cropMeta,
    conditionMeta,
    unitMeta: LAND_UNITS[unitId],
    requiredNutrients,
    nutrientClasses: normalizedNutrientClasses,
    numericArea: Number(trimmedSize),
    rawAreaText: trimmedSize
  };
}

/**
 * Pure BARC FRG-2024 calculation engine with independent per-nutrient soil-test interpretation.
 * - Keeps full floating-point precision internally; rounds only in display formatters.
 * - Never maps High/Very High to Optimum, never interpolates, never assumes 0, never guesses missing nutrients.
 */
export function calculateBarcRecommendation(inputs) {
  const validation = validateCalculatorInputs(inputs);
  if (!validation.isValid) {
    return {
      status: validation.status,
      errors: validation.errors,
      unsupportedMeta: validation.unsupportedMeta || null,
      inputs
    };
  }

  const {
    cropMeta,
    conditionMeta,
    unitMeta,
    requiredNutrients,
    nutrientClasses,
    numericArea,
    rawAreaText
  } = validation;

  const decimals = convertLandToDecimals(numericArea, unitMeta.id);
  const hectares = decimals / DECIMALS_PER_HECTARE;

  // Case A: Direct per-decimal homestead garden table (Section 6.2 Table 6, Tomato)
  if (conditionMeta.isDirectProductSchedule) {
    const products = conditionMeta.directRatesPerDecimalKg.map((item) => {
      const plotKg = decimals * item.kgPerDecimal;
      const plotGrams = decimals * item.gramsPerDecimal;
      return {
        key: item.key,
        availability: 'calculated',
        productNameBn: item.productNameBn,
        productNameEn: item.productNameEn,
        nutrientBn: item.nutrientBn,
        nutrientEn: item.nutrientEn,
        minKg: plotKg,
        maxKg: plotKg,
        minGrams: plotGrams,
        maxGrams: plotGrams,
        basisBn: item.basisBn,
        basisEn: item.basisEn,
        tone: item.tone
      };
    });

    return {
      status: 'official_recommendation',
      mode: 'direct_homestead_schedule',
      cropMeta,
      conditionMeta,
      unitMeta,
      nutrientClasses: {},
      requiredNutrients: [],
      numericArea,
      rawAreaText,
      decimals,
      hectares,
      products,
      nutrientsPlot: [],
      organicFertilizer: null,
      summaryCounts: {
        total: products.length,
        calculated: products.length,
        notRequired: 0,
        highOrVeryHigh: 0,
        missing: 0
      }
    };
  }

  // Case B: Chapter 7 Nutrient-Specific Soil-Test Interpretation + Appendix-10 Conversion
  const nutrientsPlot = [];
  const products = [];

  let calculatedCount = 0;
  let notRequiredCount = 0;
  let highOrVeryHighCount = 0;
  let missingCount = 0;

  for (const nutrientKey of requiredNutrients) {
    const productDef = BARC_FERTILIZER_PRODUCTS[nutrientKey];
    if (!productDef) continue;

    const clsId = nutrientClasses[nutrientKey] || 'unknown';
    const soilClassMeta = SOIL_FERTILITY_CLASSES[clsId];

    // Missing / untested soil status for this nutrient -> never assume
    if (!soilClassMeta.isTestProvided) {
      missingCount += 1;
      nutrientsPlot.push({
        nutrientKey,
        nutrientNameBn: productDef.nutrientNameBn,
        nutrientNameEn: productDef.nutrientNameEn,
        soilClassId: clsId,
        soilClassMeta,
        availability: 'missing_soil_test',
        kgHaRange: null,
        plotMinKg: null,
        plotMaxKg: null
      });
      products.push({
        key: nutrientKey,
        availability: 'missing_soil_test',
        soilClassId: clsId,
        soilClassMeta,
        productNameBn: productDef.productNameBn,
        productNameEn: productDef.productNameEn,
        nutrientBn: productDef.nutrientNameBn,
        nutrientEn: productDef.nutrientNameEn,
        minKg: null,
        maxKg: null,
        basisBn: 'এই পুষ্টি উপাদানের মাটি পরীক্ষার ফলাফল দেওয়া হয়নি — অনুমানকৃত হার তৈরি করা হয়নি',
        basisEn: 'Soil-test status not provided for this nutrient — no rate assumed',
        tone: productDef.tone
      });
      continue;
    }

    // High or Very High -> NOT mapped to Optimum, NOT interpolated, NOT assumed zero
    if (!soilClassMeta.isCalculableInChapter7) {
      highOrVeryHighCount += 1;
      nutrientsPlot.push({
        nutrientKey,
        nutrientNameBn: productDef.nutrientNameBn,
        nutrientNameEn: productDef.nutrientNameEn,
        soilClassId: clsId,
        soilClassMeta,
        availability: 'high_consult_extension',
        kgHaRange: null,
        plotMinKg: null,
        plotMaxKg: null
      });
      products.push({
        key: nutrientKey,
        availability: 'high_consult_extension',
        soilClassId: clsId,
        soilClassMeta,
        productNameBn: productDef.productNameBn,
        productNameEn: productDef.productNameEn,
        nutrientBn: productDef.nutrientNameBn,
        nutrientEn: productDef.nutrientNameEn,
        minKg: null,
        maxKg: null,
        basisBn:
          'BARC অধ্যায় ৭ সারণিতে High / Very High শ্রেণির সরাসরি মাত্রা নেই (Optimum ধরা বা শূন্য ধরে নেওয়া হয়নি) — কৃষি কর্মকর্তার পরামর্শ নিন',
        basisEn:
          'FRG-2024 Chapter 7 tables cover Very Low to Optimum only; High/Very High is not mapped to Optimum or assumed zero — consult extension officer',
        tone: productDef.tone
      });
      continue;
    }

    const classRow = conditionMeta.nutrientRatesKgHa[clsId];
    const rangeKgHa = classRow ? classRow[nutrientKey] : undefined;

    if (rangeKgHa === null || rangeKgHa === undefined) {
      calculatedCount += 1;
      notRequiredCount += 1;
      nutrientsPlot.push({
        nutrientKey,
        nutrientNameBn: productDef.nutrientNameBn,
        nutrientNameEn: productDef.nutrientNameEn,
        soilClassId: clsId,
        soilClassMeta,
        availability: 'not_required',
        notRequired: true,
        kgHaRange: null,
        plotMinKg: 0,
        plotMaxKg: 0
      });
      products.push({
        key: nutrientKey,
        availability: 'not_required',
        soilClassId: clsId,
        soilClassMeta,
        productNameBn: productDef.productNameBn,
        productNameEn: productDef.productNameEn,
        nutrientBn: productDef.nutrientNameBn,
        nutrientEn: productDef.nutrientNameEn,
        notRequired: true,
        minKg: 0,
        maxKg: 0,
        basisBn: `FRG-2024 সারণিতে "${soilClassMeta.shortBn}" শ্রেণিতে অনুপস্থিত (–)`,
        basisEn: `Marked (–) in FRG-2024 table for "${soilClassMeta.shortEn}" class`,
        tone: productDef.tone
      });
      continue;
    }

    calculatedCount += 1;
    const [minKgHa, maxKgHa] = rangeKgHa;
    const plotNutrientMin = minKgHa * hectares;
    const plotNutrientMax = maxKgHa * hectares;

    nutrientsPlot.push({
      nutrientKey,
      nutrientNameBn: productDef.nutrientNameBn,
      nutrientNameEn: productDef.nutrientNameEn,
      soilClassId: clsId,
      soilClassMeta,
      availability: 'calculated',
      notRequired: false,
      kgHaRange: [minKgHa, maxKgHa],
      plotMinKg: plotNutrientMin,
      plotMaxKg: plotNutrientMax
    });

    const productMinKg = plotNutrientMin * productDef.conversionFactor;
    const productMaxKg = plotNutrientMax * productDef.conversionFactor;

    const altProductRange = productDef.altFactor
      ? {
          minKg: plotNutrientMin * productDef.altFactor,
          maxKg: plotNutrientMax * productDef.altFactor,
          labelBn: productDef.altLabelBn,
          labelEn: productDef.altLabelEn
        }
      : null;

    products.push({
      key: nutrientKey,
      availability: 'calculated',
      soilClassId: clsId,
      soilClassMeta,
      productNameBn: productDef.productNameBn,
      productNameEn: productDef.productNameEn,
      nutrientBn: productDef.nutrientNameBn,
      nutrientEn: productDef.nutrientNameEn,
      notRequired: minKgHa === 0 && maxKgHa === 0,
      isZeroPrinted: minKgHa === 0 && maxKgHa === 0,
      minKg: productMinKg,
      maxKg: productMaxKg,
      altProductRange,
      nutrientRangeKgHa: [minKgHa, maxKgHa],
      plotNutrientRangeKg: [plotNutrientMin, plotNutrientMax],
      conversionFactor: productDef.conversionFactor,
      basisBn: productDef.compositionNoteBn,
      basisEn: productDef.compositionNoteEn,
      tone: productDef.tone
    });
  }

  // Determine overall recommendation status honestly
  let status;
  if (calculatedCount === 0 && highOrVeryHighCount > 0) {
    status = 'consult_extension_high_soil';
  } else if (calculatedCount === 0) {
    status = 'insufficient_information';
  } else if (highOrVeryHighCount > 0 || missingCount > 0) {
    status = 'partial_recommendation';
  } else {
    status = 'official_recommendation';
  }

  const organicTonHa = conditionMeta.organicFertilizerTonPerHa;
  const organicFertilizer =
    calculatedCount > 0 && organicTonHa !== null && organicTonHa !== undefined
      ? {
          tonPerHa: organicTonHa,
          plotKg: organicTonHa * 1000 * hectares,
          plotTon: organicTonHa * hectares
        }
      : null;

  return {
    status,
    mode: 'soil_test_barc_chapter7',
    cropMeta,
    conditionMeta,
    unitMeta,
    nutrientClasses,
    requiredNutrients,
    numericArea,
    rawAreaText,
    decimals,
    hectares,
    nutrientsPlot,
    products,
    organicFertilizer,
    summaryCounts: {
      total: requiredNutrients.length,
      calculated: calculatedCount,
      notRequired: notRequiredCount,
      highOrVeryHigh: highOrVeryHighCount,
      missing: missingCount
    }
  };
}
