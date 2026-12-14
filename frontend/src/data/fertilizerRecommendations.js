/**
 * Official BARC Fertilizer Recommendation Guide-2024 (FRG-2024) Reference Data
 * Source: Bangladesh Agricultural Research Council (BARC), October 2024
 * Official PDF: https://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf
 *
 * Strict frontend-only reference dataset.
 * Only values directly verified from FRG-2024 tables/appendices are encoded here.
 */

export const BARC_OFFICIAL_SOURCE = {
  organizationEn: 'Bangladesh Agricultural Research Council (BARC)',
  organizationBn: 'বাংলাদেশ কৃষি গবেষণা কাউন্সিল (BARC)',
  publicationEn: 'Fertilizer Recommendation Guide-2024 (FRG-2024)',
  publicationBn: 'সার সুপারিশমালা নির্দেশিকা-২০২৪ (FRG-2024)',
  pdfUrl: 'https://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf'
};

/**
 * Land area conversion constants to Decimals (শতক).
 * Preserved from Onkur application conventions:
 * - 1 Decimal = 1 Decimal (435.6 sq ft = 1/100 Acre)
 * - 1 Bigha (standard Bangladesh agricultural reference used in Onkur) = 33 Decimals
 * - 1 Acre = 100 Decimals (exact)
 * - 1 Hectare = 247.10538147 Decimals (exact metric-to-decimal factor)
 */
export const LAND_UNITS = {
  decimal: {
    id: 'decimal',
    labelBn: 'শতক / ডেসিম্যাল (Decimal)',
    labelEn: 'Decimal (Shotok)',
    shortBn: 'শতক',
    shortEn: 'decimal',
    toDecimals: 1
  },
  bigha: {
    id: 'bigha',
    labelBn: 'বিঘা (১ বিঘা = ৩৩ শতক)',
    labelEn: 'Bigha (Standard = 33 decimals)',
    shortBn: 'বিঘা',
    shortEn: 'bigha',
    toDecimals: 33
  },
  acre: {
    id: 'acre',
    labelBn: 'একর (১ একর = ১০০ শতক)',
    labelEn: 'Acre (100 decimals)',
    shortBn: 'একর',
    shortEn: 'acre',
    toDecimals: 100
  },
  hectare: {
    id: 'hectare',
    labelBn: 'হেক্টর (১ হেক্টর = ২৪৭.১১ শতক)',
    labelEn: 'Hectare (247.11 decimals)',
    shortBn: 'হেক্টর',
    shortEn: 'hectare',
    toDecimals: 247.10538147
  }
};

export const DECIMALS_PER_HECTARE = LAND_UNITS.hectare.toDecimals;
export const MAX_AREA_DECIMALS = 100000;

/**
 * Appendix-10 (Book p. 220, PDF p. 235) & Appendix-2 (Book p. 212, PDF p. 227):
 * Official conversion factors from elemental nutrient (kg) to commercial fertilizer (kg).
 */
export const BARC_FERTILIZER_PRODUCTS = {
  N: {
    nutrientKey: 'N',
    nutrientSymbol: 'N',
    nutrientNameBn: 'নাইট্রোজেন (N)',
    nutrientNameEn: 'Nitrogen (N)',
    productNameBn: 'ইউরিয়া (Urea)',
    productNameEn: 'Urea',
    conversionFactor: 2.17,
    compositionNoteBn: '৪৬% N (পরিশিষ্ট-২ ও পরিশিষ্ট-১০, পৃ. ২১২ ও ২২০)',
    compositionNoteEn: '46% N (Appendix-2 & Appendix-10, pp. 212, 220)',
    tone: 'green'
  },
  P: {
    nutrientKey: 'P',
    nutrientSymbol: 'P',
    nutrientNameBn: 'ফসফরাস (P)',
    nutrientNameEn: 'Phosphorus (P)',
    productNameBn: 'টিএসপি (TSP)',
    productNameEn: 'TSP (Triple Super Phosphate)',
    conversionFactor: 5.0,
    compositionNoteBn:
      '২০% P (পরিশিষ্ট-১০, পৃ. ২২০)। সতর্কতা: TSP-এর বদলে DAP ব্যবহার করলে ১৮% নাইট্রোজেন (N) যোগ হয়—ইউরিয়ার হিসাব সমন্বয় না করে DAP প্রতিস্থাপন করা যাবে না (এখানে DAP সমন্বয় হিসাব যুক্ত নেই)।',
    compositionNoteEn:
      '20% P (Appendix-10, p. 220). Warning: DAP also supplies 18% Nitrogen (N) and cannot be substituted for TSP without adjusting the Urea (N) calculation (no DAP-vs-TSP solver is included here).',
    tone: 'amber'
  },
  K: {
    nutrientKey: 'K',
    nutrientSymbol: 'K',
    nutrientNameBn: 'পটাশিয়াম (K)',
    nutrientNameEn: 'Potassium (K)',
    productNameBn: 'এমওপি / পটাশ (MOP)',
    productNameEn: 'MOP (Potassium Chloride)',
    conversionFactor: 2.0,
    compositionNoteBn: '৫০% K (পরিশিষ্ট-২ ও পরিশিষ্ট-১০, পৃ. ২১২ ও ২২০)',
    compositionNoteEn: '50% K (Appendix-2 & Appendix-10, pp. 212, 220)',
    tone: 'blue'
  },
  S: {
    nutrientKey: 'S',
    nutrientSymbol: 'S',
    nutrientNameBn: 'সালফার (S)',
    nutrientNameEn: 'Sulphur (S)',
    productNameBn: 'জিপসাম (Gypsum)',
    productNameEn: 'Gypsum',
    conversionFactor: 5.6,
    compositionNoteBn: '১৮% S (পরিশিষ্ট-২ ও পরিশিষ্ট-১০, পৃ. ২১২ ও ২২০)',
    compositionNoteEn: '18% S (Appendix-2 & Appendix-10, pp. 212, 220)',
    tone: 'gold'
  },
  Zn: {
    nutrientKey: 'Zn',
    nutrientSymbol: 'Zn',
    nutrientNameBn: 'জিংক (Zn)',
    nutrientNameEn: 'Zinc (Zn)',
    productNameBn: 'জিংক সালফেট (মনোহাইড্রেট, ৩৬% Zn)',
    productNameEn: 'Zinc Sulphate Monohydrate (ZnSO4·H2O, 36% Zn)',
    conversionFactor: 2.78,
    altFactor: 4.76,
    altLabelBn: 'হেপ্টাহাইড্রেট (২১% Zn) হলে × ৪.৭৬',
    altLabelEn: 'For Heptahydrate (21% Zn): multiply Zn by 4.76',
    compositionNoteBn: '৩৬% Zn (× ২.৭৮); ২১% Zn হলে × ৪.৭৬ (পরিশিষ্ট-১০, পৃ. ২২০)',
    compositionNoteEn: '36% Zn (× 2.78); or × 4.76 for 21% ZnSO4·7H2O (Appendix-10, p. 220)',
    tone: 'emerald'
  },
  B: {
    nutrientKey: 'B',
    nutrientSymbol: 'B',
    nutrientNameBn: 'বোরন (B)',
    nutrientNameEn: 'Boron (B)',
    productNameBn: 'বোরিক অ্যাসিড (Boric acid)',
    productNameEn: 'Boric Acid (17% B)',
    conversionFactor: 5.88,
    altFactor: 5.0,
    altLabelBn: 'সলুবোর (২০% B) হলে × ৫.০',
    altLabelEn: 'For Solubor (20% B): multiply B by 5.0',
    compositionNoteBn: '১৭% B (× ৫.৮৮); সলুবোর হলে × ৫.০ (পরিশিষ্ট-১০, পৃ. ২২০)',
    compositionNoteEn: '17% B (× 5.88); or × 5.0 for Solubor (Appendix-10, p. 220)',
    tone: 'teal'
  },
  Mg: {
    nutrientKey: 'Mg',
    nutrientSymbol: 'Mg',
    nutrientNameBn: 'ম্যাগনেসিয়াম (Mg)',
    nutrientNameEn: 'Magnesium (Mg)',
    productNameBn: 'ম্যাগনেসিয়াম সালফেট (MgSO4·H2O)',
    productNameEn: 'Magnesium Sulphate (MgSO4·H2O, 9.5% Mg)',
    conversionFactor: 10.5,
    compositionNoteBn: '৯.৫% Mg (পরিশিষ্ট-২ ও পরিশিষ্ট-১০, পৃ. ২১২ ও ২২০)',
    compositionNoteEn: '9.5% Mg (Appendix-2 & Appendix-10, pp. 212, 220)',
    tone: 'slate'
  }
};

/**
 * Soil Analysis Interpretation classes from Appendix-8 (Book p. 215, PDF p. 230).
 * Appendix-8 defines 6 classes per nutrient independently: Very Low, Low, Medium, Optimum, High, Very High.
 * Chapter 7 provides direct nutrient tables only for Very Low through Optimum.
 * Soil texture (loam/clay/sandy) is NOT a substitute for soil-test fertility classes.
 */
export const SOIL_FERTILITY_CLASSES = {
  unknown: {
    id: 'unknown',
    labelBn: 'তথ্য নেই / ল্যাব পরীক্ষা হয়নি',
    labelEn: 'Not provided / No lab soil test',
    shortBn: 'তথ্য নেই',
    shortEn: 'Not provided',
    isTestProvided: false,
    isCalculableInChapter7: false
  },
  very_low: {
    id: 'very_low',
    labelBn: 'অতি নিম্ন (Very Low)',
    labelEn: 'Very Low',
    shortBn: 'অতি নিম্ন (Very Low)',
    shortEn: 'Very Low',
    isTestProvided: true,
    isCalculableInChapter7: true
  },
  low: {
    id: 'low',
    labelBn: 'নিম্ন (Low)',
    labelEn: 'Low',
    shortBn: 'নিম্ন (Low)',
    shortEn: 'Low',
    isTestProvided: true,
    isCalculableInChapter7: true
  },
  medium: {
    id: 'medium',
    labelBn: 'মাঝারি (Medium)',
    labelEn: 'Medium',
    shortBn: 'মাঝারি (Medium)',
    shortEn: 'Medium',
    isTestProvided: true,
    isCalculableInChapter7: true
  },
  optimum: {
    id: 'optimum',
    labelBn: 'পরিমিত / অপটিমাম (Optimum)',
    labelEn: 'Optimum',
    shortBn: 'অপটিমাম (Optimum)',
    shortEn: 'Optimum',
    isTestProvided: true,
    isCalculableInChapter7: true
  },
  high: {
    id: 'high',
    labelBn: 'উচ্চ (High — অধ্যায় ৭ সারণিতে নেই)',
    labelEn: 'High (No direct Chapter 7 rate)',
    shortBn: 'উচ্চ (High)',
    shortEn: 'High',
    isTestProvided: true,
    isCalculableInChapter7: false
  },
  very_high: {
    id: 'very_high',
    labelBn: 'অতি উচ্চ (Very High — অধ্যায় ৭ সারণিতে নেই)',
    labelEn: 'Very High (No direct Chapter 7 rate)',
    shortBn: 'অতি উচ্চ (Very High)',
    shortEn: 'Very High',
    isTestProvided: true,
    isCalculableInChapter7: false
  }
};

/**
 * Verified BARC FRG-2024 crop recommendation dataset.
 * All nutrient tables are verbatim from FRG-2024 Chapter 7 (kg/ha) or Section 6.2 Table 6 (per decimal).
 */
export const BARC_CROP_CATALOG = {
  potato: {
    cropId: 'potato',
    supported: true,
    cropName: { bn: 'আলু', en: 'Potato' },
    scientificName: 'Solanum tuberosum',
    conditions: [
      {
        conditionId: 'potato_rabi_field',
        labelBn: 'মাঠ ফসল (রবি / বারি আলু জাত — ফলন লক্ষ্য ৩০ ± ৩ টন/হেক্টর)',
        labelEn: 'Field Crop (BARI Alu Varieties — Yield Goal 30.0 ± 3.0 t/ha)',
        shortBn: 'মাঠ ফসল (৩০ ± ৩ টন/হেক্টর)',
        shortEn: 'Field Crop (30.0 ± 3.0 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.5 Root and Tuber Crops',
          table: 'POTATO (Solanum tuberosum)',
          bookPage: 91,
          pdfPage: 106
        },
        varieties:
          'BARI Alu-7 (Diamant), BARI Alu-8 (Cardinal), BARI Alu-13 (Granola), BARI Alu-25, 28, 29, 36, 37, 40, 41, 44, 48, 51, 52, 54 (Musica), 56, 62, 72, 73, 77, 78, 79, 85, 86, 90, 91',
        yieldGoal: '30.0 ± 3.0 t/ha',
        organicFertilizerTonPerHa: 3,
        nutrientRatesKgHa: {
          optimum: { N: [0, 45], P: [0, 10], K: [0, 45], S: [0, 5], Mg: null, Zn: null, B: null },
          medium: { N: [46, 90], P: [11, 20], K: [46, 90], S: [6, 10], Mg: [0, 5], Zn: [0, 2.0], B: [0, 0.8] },
          low: { N: [91, 135], P: [21, 30], K: [91, 135], S: [11, 15], Mg: [6, 10], Zn: [3.0, 4.0], B: [0.81, 1.6] },
          very_low: { N: [136, 180], P: [31, 40], K: [136, 180], S: [16, 20], Mg: [11, 15], Zn: [5.0, 6.0], B: [1.61, 2.4] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.5, Book p. 91 (PDF p. 106)',
          stagesBn: [
            'মূল প্রয়োগ (শেষ চাষের সময়): সম্পূর্ণ জৈব সার (OF), ফসফরাস (TSP), সালফার (জিপসাম), ম্যাগনেসিয়াম, জিংক, বোরন এবং অর্ধেক নাইট্রোজেন (ইউরিয়া) ও পটাশ (এমওপি) মাটির সাথে মিশিয়ে প্রয়োগ করুন।',
            'পার্শ্ব প্রয়োগ / উপরিপ্রয়োগ (রোপণের ৩০–৩৫ দিন পর মাটি তোলার সময়): অবশিষ্ট অর্ধেক নাইট্রোজেন (ইউরিয়া) ও পটাশ (এমওপি) গাছের সারির পাশে প্রয়োগ করুন।'
          ],
          stagesEn: [
            'Basal (final land preparation): Apply all organic fertilizer (OF), P (TSP), S (Gypsum), Mg, Zn, B, and half of N (Urea) and K (MOP). (Note: FRG-2024 p. 91(a) prints both "P, K, S..." and "half of N and K", while p. 91(b) specifies remaining half of both N and K at earthing up.)',
            'Side dressing (30–35 days after planting, during earthing up): Apply the remaining half of N (Urea) and K (MOP).'
          ]
        }
      }
    ]
  },

  rice: {
    cropId: 'rice',
    supported: true,
    cropName: { bn: 'ধান', en: 'Rice (Paddy)' },
    scientificName: 'Oryza sativa L.',
    conditions: [
      {
        conditionId: 'rice_boro_hyg',
        labelBn: 'বোরো ধান — উচ্চ ফলন লক্ষ্য (৭.৫ ± ০.৭৫ টন/হেক্টর, যেমন: ব্রি ধান২৯/৮৯/৯২)',
        labelEn: 'Boro Rice — High Yield Goal (7.5 ± 0.75 t/ha: BRRI dhan29, 58, 89, 92, 100, etc.)',
        shortBn: 'বোরো ধান (৭.৫ টন/হেক্টর)',
        shortEn: 'Boro Rice (7.5 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.1 Cereal Crops',
          table: 'RICE — Boro rice (Yield Goal: 7.5 ± 0.75 t/ha)',
          bookPage: 72,
          pdfPage: 87
        },
        varieties:
          'BRRI dhan29, BRRI dhan58, BRRI dhan89, BRRI dhan92, BRRI dhan96, Bangabandhu dhan100, BRRI dhan102, Binadhan-14, Binadhan-18, Binadhan-24, Binadhan-25',
        yieldGoal: '7.5 ± 0.75 t/ha',
        organicFertilizerTonPerHa: 2,
        nutrientRatesKgHa: {
          optimum: { N: [0, 58], P: [0, 6], K: [0, 40], S: [0, 6], Zn: null },
          medium: { N: [59, 116], P: [7, 12], K: [41, 80], S: [7, 12], Zn: [0.0, 1.3] },
          low: { N: [117, 174], P: [13, 18], K: [81, 120], S: [13, 18], Zn: [1.4, 2.6] },
          very_low: { N: [175, 232], P: [19, 24], K: [121, 160], S: [19, 24], Zn: [2.7, 3.9] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.1, Book pp. 72–73 (PDF pp. 87–88)',
          stagesBn: [
            'মূল প্রয়োগ (শেষ চাষের সময়): সাধারণভাবে সম্পূর্ণ ফসফরাস (TSP), পটাশ (MOP), সালফার (জিপসাম) ও জিংক সার শেষ চাষের সময় প্রয়োগ করুন। হালকা বুনটের মাটিতে পটাশ দুই কিস্তিতে (অর্ধেক শেষ চাষে ও বাকি অর্ধেক শেষ ইউরিয়া উপরিপ্রয়োগের সাথে) দেওয়া যায়।',
            'নাইট্রোজেন / ইউরিয়া ৩ সমান কিস্তিতে: ১ম কিস্তি শেষ চাষে বা চারা প্রতিষ্ঠার পরপরই, ২য় কিস্তি প্রাথমিক কুশি ছাড়ার পর্যায়ে, এবং ৩য় কিস্তি কাইচ থোড় আসার ৫–৭ দিন আগে ছিটিয়ে মাটির সাথে মিশিয়ে দিন।',
            'দ্রষ্টব্য (সরাসরি বপন পদ্ধতি): ২ সমান কিস্তিতে (মূল প্রয়োগ ও সর্বোচ্চ কুশি পর্যায়ে)। গুটি ইউরিয়া (USG/UMG) ব্যবহারে প্রায় ৩০% ইউরিয়া-N সাশ্রয় হতে পারে (পৃ. ৭৩)।'
          ],
          stagesEn: [
            'Basal (final land preparation): Apply all P, K, S, and Zn fertilizers as basal. In light-textured soils, apply half of K as basal and the remaining half with the final N topdressing.',
            'Nitrogen (Urea) in 3 equal splits (transplanted): 1st split as basal or immediately after seedling establishment, 2nd split at early tillering stage, and 3rd split 5–7 days before panicle initiation (PI); broadcast and mix thoroughly.',
            'Note: Under direct-seeded rice, apply in 2 equal splits (basal and maximum tillering). Deep-placed USG-N can save ~30% urea-N (p. 73).'
          ]
        }
      },
      {
        conditionId: 'rice_boro_std',
        labelBn: 'বোরো ধান — স্ট্যান্ডার্ড উফশী (৬.০ ± ০.৬ টন/হেক্টর, যেমন: ব্রি ধান২৮/৫০/৮১)',
        labelEn: 'Boro Rice — Standard HYV (6.0 ± 0.6 t/ha: BRRI dhan28, 50, 63, 81, 84, etc.)',
        shortBn: 'বোরো ধান (৬.০ টন/হেক্টর)',
        shortEn: 'Boro Rice (6.0 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.1 Cereal Crops',
          table: 'RICE — Boro rice (Yield Goal: 6.0 ± 0.6 t/ha)',
          bookPage: 72,
          pdfPage: 87
        },
        varieties:
          'BRRI dhan28, BRRI dhan50, BRRI dhan63, BRRI dhan67, BRRI dhan81, BRRI dhan84, BRRI dhan86, BRRI dhan88, Binadhan-8, Binadhan-10',
        yieldGoal: '6.0 ± 0.6 t/ha',
        organicFertilizerTonPerHa: 2,
        nutrientRatesKgHa: {
          optimum: { N: [0, 46], P: [2, 2], K: [0, 32], S: [0, 5], Zn: [0, 0] },
          medium: { N: [47, 92], P: [6, 10], K: [33, 64], S: [6, 10], Zn: [0, 1.0] },
          low: { N: [93, 138], P: [11, 15], K: [65, 96], S: [11, 15], Zn: [1.1, 2.0] },
          very_low: { N: [138, 184], P: [16, 20], K: [97, 128], S: [16, 20], Zn: [2.1, 3.0] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.1, Book pp. 72–73 (PDF pp. 87–88)',
          stagesBn: [
            'মূল প্রয়োগ (শেষ চাষের সময়): সম্পূর্ণ ফসফরাস (TSP), পটাশ (MOP), সালফার (জিপসাম) ও জিংক সার শেষ চাষে প্রয়োগ করুন (হালকা মাটিতে K ২ কিস্তিতে)।',
            'নাইট্রোজেন / ইউরিয়া ৩ সমান কিস্তিতে: ১ম কিস্তি শেষ চাষে বা চারা প্রতিষ্ঠার পরপরই, ২য় কিস্তি প্রাথমিক কুশি ছাড়ার পর্যায়ে, এবং ৩য় কিস্তি কাইচ থোড় আসার ৫–৭ দিন আগে প্রয়োগ করুন।'
          ],
          stagesEn: [
            'Basal (final land preparation): Apply all P, K, S, and Zn as basal (split K in 2 halves on light-textured soils).',
            'Nitrogen (Urea) in 3 equal splits: 1st at basal/seedling establishment, 2nd at early tillering, and 3rd at 5–7 days before panicle initiation (PI).'
          ]
        }
      },
      {
        conditionId: 'rice_aus_hyv',
        labelBn: 'আউশ ধান — উফশী (৫.০ ± ০.৫ টন/হেক্টর, যেমন: ব্রি ধান৪৮/৮২/৯৮)',
        labelEn: 'Aus Rice — HYV (5.0 ± 0.5 t/ha: BRRI dhan48, 82, 85, 98, 106, Binadhan-21)',
        shortBn: 'আউশ ধান (৫.০ টন/হেক্টর)',
        shortEn: 'Aus Rice (5.0 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.1 Cereal Crops',
          table: 'RICE — Aus rice (Yield Goal: 5.0 ± 0.5 t/ha)',
          bookPage: 73,
          pdfPage: 88
        },
        varieties: 'BRRI dhan48, BRRI dhan82, BRRI dhan85, BRRI dhan98, BRRI dhan106, Binadhan-21',
        yieldGoal: '5.0 ± 0.5 t/ha',
        organicFertilizerTonPerHa: null,
        nutrientRatesKgHa: {
          optimum: { N: [0, 24], P: [0, 4], K: [0, 22], S: [0, 3], Zn: null },
          medium: { N: [25, 48], P: [5, 8], K: [23, 44], S: [4, 6], Zn: [0.0, 0.7] },
          low: { N: [49, 72], P: [9, 12], K: [45, 66], S: [7, 9], Zn: [0.8, 1.4] },
          very_low: { N: [73, 96], P: [13, 16], K: [67, 88], S: [10, 12], Zn: [1.5, 2.1] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 4.5 (p. 48) & Section 7.1 (pp. 72–73)',
          stagesBn: [
            'মূল প্রয়োগ (শেষ চাষে): সম্পূর্ণ ফসফরাস (TSP), পটাশ (MOP), সালফার (জিপসাম) ও জিংক (প্রয়োজন হলে) শেষ চাষে প্রয়োগ করুন।',
            'নাইট্রোজেন (ইউরিয়া): রোপা ধানে ৩ সমান কিস্তিতে (চারা প্রতিষ্ঠা, কুশি, কাইচ থোড়ের ৫–৭ দিন আগে); সরাসরি বোনা আউশে ২ সমান কিস্তিতে (মূল প্রয়োগ ও সর্বোচ্চ কুশি)।'
          ],
          stagesEn: [
            'Basal (final land preparation): Apply all P, K, S, and Zn (if required) as basal.',
            'Nitrogen (Urea): 3 equal splits for transplanted rice (establishment, early tillering, 5–7 days before PI) or 2 equal splits for broadcast/direct-seeded rice (basal & maximum tillering).'
          ]
        }
      },
      {
        conditionId: 'rice_taman_hyg',
        labelBn: 'রোপা আমন ধান — উচ্চ ফলন লক্ষ্য (৬.০ ± ০.৬ টন/হেক্টর, যেমন: ব্রি ধান৮৭/১০৩)',
        labelEn: 'T. Aman Rice — High Yield Goal (6.0 ± 0.6 t/ha: BRRI dhan72, 87, 93, 103, etc.)',
        shortBn: 'রোপা আমন (৬.০ টন/হেক্টর)',
        shortEn: 'T. Aman Rice (6.0 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.1 Cereal Crops',
          table: 'RICE — T. Aman rice (Yield Goal: 6.0 ± 0.6 t/ha)',
          bookPage: 73,
          pdfPage: 88
        },
        varieties:
          'BRRI dhan72, BRRI dhan73, BRRI dhan87, BRRI dhan93, BRRI dhan94, BRRI dhan95, BRRI dhan103, Binadhan-16, Binadhan-17, Binadhan-22, Binadhan-23',
        yieldGoal: '6.0 ± 0.6 t/ha',
        organicFertilizerTonPerHa: null,
        nutrientRatesKgHa: {
          optimum: { N: [0, 30], P: [0, 5], K: [0, 27], S: [0, 4], Zn: null },
          medium: { N: [31, 60], P: [6, 10], K: [28, 54], S: [5, 8], Zn: [0, 0.9] },
          low: { N: [61, 90], P: [11, 15], K: [55, 81], S: [9, 12], Zn: [1.0, 1.8] },
          very_low: { N: [91, 120], P: [16, 20], K: [82, 108], S: [13, 16], Zn: [1.9, 2.7] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.1, Book pp. 72–73 (PDF pp. 87–88)',
          stagesBn: [
            'মূল প্রয়োগ (শেষ চাষে): সম্পূর্ণ P, K, S ও Zn সার শেষ চাষে প্রয়োগ করুন (হালকা মাটিতে K ২ কিস্তিতে)।',
            'নাইট্রোজেন (ইউরিয়া) ৩ সমান কিস্তিতে: চারা প্রতিষ্ঠা, প্রাথমিক কুশি ও কাইচ থোড়ের ৫–৭ দিন আগে প্রয়োগ করুন।'
          ],
          stagesEn: [
            'Basal (final land preparation): Apply all P, K, S, and Zn as basal (split K in 2 halves on light-textured soils).',
            'Nitrogen (Urea) in 3 equal splits: seedling establishment, early tillering, and 5–7 days before panicle initiation (PI).'
          ]
        }
      },
      {
        conditionId: 'rice_taman_std',
        labelBn: 'রোপা আমন ধান — স্ট্যান্ডার্ড উফশী (৫.০ ± ০.৫ টন/হেক্টর, যেমন: ব্রি ধান৪৯/৭১/৭৫)',
        labelEn: 'T. Aman Rice — Standard HYV (5.0 ± 0.5 t/ha: BR22, BR23, BRRI dhan49, 71, 75, etc.)',
        shortBn: 'রোপা আমন (৫.০ টন/হেক্টর)',
        shortEn: 'T. Aman Rice (5.0 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.1 Cereal Crops',
          table: 'RICE — T. Aman rice (Yield Goal: 5.0 ± 0.5 t/ha)',
          bookPage: 74,
          pdfPage: 89
        },
        varieties:
          'BR22, BR23, BRRI dhan30, 33, 46, 49, 51, 52, 62, 70, 71, 75, 76, 77, 78, 79, Binadhan-7, 11, 12, 15, 16, 17, 20',
        yieldGoal: '5.0 ± 0.5 t/ha',
        organicFertilizerTonPerHa: null,
        nutrientRatesKgHa: {
          optimum: { N: [0, 24], P: [0, 4], K: [0, 22], S: [0, 3], Zn: null },
          medium: { N: [25, 48], P: [5, 8], K: [23, 44], S: [4, 6], Zn: [0.0, 0.7] },
          low: { N: [49, 72], P: [9, 12], K: [45, 66], S: [7, 9], Zn: [0.8, 1.4] },
          very_low: { N: [73, 96], P: [13, 16], K: [67, 88], S: [10, 12], Zn: [1.5, 2.1] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.1, Book pp. 72–74 (PDF pp. 87–89)',
          stagesBn: [
            'মূল প্রয়োগ (শেষ চাষে): সম্পূর্ণ P, K, S ও Zn সার শেষ চাষে প্রয়োগ করুন।',
            'নাইট্রোজেন (ইউরিয়া) ৩ সমান কিস্তিতে: চারা প্রতিষ্ঠা, প্রাথমিক কুশি ও কাইচ থোড়ের ৫–৭ দিন আগে প্রয়োগ করুন।'
          ],
          stagesEn: [
            'Basal (final land preparation): Apply all P, K, S, and Zn as basal.',
            'Nitrogen (Urea) in 3 equal splits: seedling establishment, early tillering, and 5–7 days before panicle initiation (PI).'
          ]
        }
      }
    ]
  },

  tomato: {
    cropId: 'tomato',
    supported: true,
    cropName: { bn: 'টমেটো', en: 'Tomato' },
    scientificName: 'Solanum lycopersicum',
    conditions: [
      {
        conditionId: 'tomato_winter_field',
        labelBn: 'শীতকালীন মাঠ টমেটো (ফলন লক্ষ্য ৭৫ ± ৭.৫ টন/হেক্টর)',
        labelEn: 'Winter Field Tomato (Yield Goal: 75.0 ± 7.5 t/ha)',
        shortBn: 'শীতকালীন মাঠ (৭৫ টন/হেক্টর)',
        shortEn: 'Winter Field (75 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.6 Vegetable Crops',
          table: 'TOMATO (Winter)',
          bookPage: 98,
          pdfPage: 113
        },
        varieties:
          'BARI Tomato-11, 14, 15, 16, 17, 18, 19, 20, 21; Binatomato-5, 6, 7, 8, 9, 10, 11, 12',
        yieldGoal: '75.0 ± 7.5 t/ha',
        organicFertilizerTonPerHa: 5,
        nutrientRatesKgHa: {
          optimum: { N: [0, 40], P: [0, 15], K: [0, 25], S: [0, 7], Mg: [0, 4], Zn: null, B: null },
          medium: { N: [41, 80], P: [16, 30], K: [26, 50], S: [8, 14], Mg: [5, 8], Zn: [0, 1.6], B: [0, 1.0] },
          low: { N: [81, 120], P: [31, 45], K: [51, 75], S: [15, 21], Mg: [9, 12], Zn: [1.7, 3.2], B: [1.1, 2.0] },
          very_low: { N: [121, 160], P: [46, 60], K: [76, 100], S: [22, 28], Mg: [13, 16], Zn: [3.3, 4.8], B: [2.1, 3.0] }
        },
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.6, Book p. 98 (PDF p. 113)',
          stagesBn: [
            'মূল প্রয়োগ: অর্ধেক জৈব সার (OF) ও সম্পূর্ণ P (TSP), S (জিপসাম), Zn ও B শেষ চাষের সময় প্রয়োগ করুন; বাকি অর্ধেক জৈব সার চারা রোপণের আগে মাদায় (গর্তে) দিন।',
            'রিং পদ্ধতিতে ২ সমান কিস্তি: নাইট্রোজেন (ইউরিয়া) ও পটাশ (MOP) চারা রোপণের ১৫ ও ৩৫ দিন পর আর্দ্র মাটিতে রিং পদ্ধতিতে প্রয়োগ করে মাটির সাথে মিশিয়ে দিন।'
          ],
          stagesEn: [
            'Basal: Apply half of OF and all of P, S, Zn, and B during final land preparation; apply remaining OF in pits before planting seedlings.',
            'Two equal splits (15 and 35 DAT): Apply N (Urea) and K (MOP) via ring method under moist soil conditions and mix thoroughly with soil.'
          ]
        }
      },
      {
        conditionId: 'tomato_summer_field',
        labelBn: 'গ্রীষ্মকালীন মাঠ টমেটো (ফলন লক্ষ্য ৪৫ ± ৪.৫ টন/হেক্টর)',
        labelEn: 'Summer Field Tomato (Yield Goal: 45.0 ± 4.5 t/ha)',
        shortBn: 'গ্রীষ্মকালীন মাঠ (৪৫ টন/হেক্টর)',
        shortEn: 'Summer Field (45 t/ha)',
        requiresSoilTest: true,
        source: {
          section: 'Section 7.6 Vegetable Crops',
          table: 'TOMATO (Summer)',
          bookPage: 99,
          pdfPage: 114
        },
        varieties:
          'BARI Hybrid Tomato-4, BARI Hybrid Tomato-8, BARI Hybrid Tomato-10, BARI Hybrid Tomato-11, Binatomato-2, Binatomato-3',
        yieldGoal: '45.0 ± 4.5 t/ha',
        organicFertilizerTonPerHa: 4,
        nutrientRatesKgHa: {
          optimum: { N: [0, 30], P: [0, 11], K: [0, 25], S: [0, 7], Zn: null, B: null },
          medium: { N: [31, 60], P: [12, 22], K: [26, 50], S: [8, 14], Zn: [0, 1.5], B: [0, 1.0] },
          low: { N: [61, 90], P: [23, 33], K: [51, 75], S: [15, 21], Zn: [2.3, 3.0], B: [1.1, 2.0] },
          very_low: { N: [91, 120], P: [34, 44], K: [76, 100], S: [22, 28], Zn: [4.5, 4.5], B: [2.1, 3.0] }
        },
        sourceNoteBn:
          'দ্রষ্টব্য: FRG-2024 মূল পিডিএফ (পৃ. ৯৯)-এ অতি নিম্ন শ্রেণিতে জিংকের মান ৪.৫–৪.৫ কেজি/হেক্টর মুদ্রিত রয়েছে।',
        sourceNoteEn:
          'Note: FRG-2024 source table (p. 99) prints Zn as 4.5–4.5 kg/ha for the Very Low class.',
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 7.6, Book p. 99 (PDF p. 114)',
          stagesBn: [
            'মূল প্রয়োগ: অর্ধেক জৈব সার (OF) ও সম্পূর্ণ P (TSP), S (জিপসাম), Zn ও B শেষ চাষের সময় প্রয়োগ করুন; বাকি অর্ধেক জৈব সার চারা রোপণের আগে মাদায় দিন।',
            'রিং পদ্ধতিতে ৩ সমান কিস্তি: নাইট্রোজেন (ইউরিয়া) ও পটাশ (MOP) চারা রোপণের ২০, ৪০ ও ৬০ দিন পর আর্দ্র মাটিতে রিং পদ্ধতিতে প্রয়োগ করে মাটির সাথে মিশিয়ে দিন।'
          ],
          stagesEn: [
            'Basal: Apply half of OF and all of P, S, Zn, and B during final land preparation; apply remaining OF in pits before planting seedlings.',
            'Three equal splits (20, 40, and 60 DAT): Apply N (Urea) and K (MOP) via ring method under moist soil conditions and mix thoroughly with soil.'
          ]
        }
      },
      {
        conditionId: 'tomato_homestead',
        labelBn: 'বসতবাড়ির বাগান টমেটো — প্রতি শতক / ৪০.৫ বর্গমিটার (মাটি পরীক্ষা ছাড়া সরাসরি নির্দেশিকা)',
        labelEn: 'Homestead Garden Tomato — per decimal / 40.5 m² (Table 6 direct rates, no soil test required)',
        shortBn: 'বসতবাড়ি বাগান (টেবিল ৬)',
        shortEn: 'Homestead Garden (Table 6)',
        requiresSoilTest: false,
        isDirectProductSchedule: true,
        source: {
          section: 'Section 6.2 Homestead Gardening',
          table: 'Table 6: Fertilizer management for vegetables and fruits in homestead gardens (per decimal or 40.5 m²)',
          bookPage: 65,
          pdfPage: 80
        },
        varieties: 'General homestead garden cultivation (per decimal / 40.5 m²)',
        yieldGoal: 'Homestead family garden reference (per decimal)',
        /**
         * Exact values from FRG-2024 Table 6 (Book p. 65, PDF p. 80) for Tomato (per decimal):
         * CD: 40 kg, TSP: 2000 g, Gypsum: 400 g, ZnSO4: 30 g, Boric acid: 50 g,
         * MOP: 400 g Basal + 300 g TD1 + 300 g TD2 = 1000 g,
         * Urea: 800 g TD1 + 700 g (25 DAT) TD2 + 700 g (40 DAT) TD3 = 2200 g.
         */
        directRatesPerDecimalKg: [
          {
            key: 'urea',
            productNameBn: 'ইউরিয়া (Urea)',
            productNameEn: 'Urea',
            nutrientBn: 'নাইট্রোজেন (N) উৎস',
            nutrientEn: 'Nitrogen (N) source',
            kgPerDecimal: 2.2,
            gramsPerDecimal: 2200,
            basisBn: 'টেবিল ৬: ২,২০০ গ্রাম/শতক (৮০০ গ্রাম + ৭০০ গ্রাম + ৭০০ গ্রাম)',
            basisEn: 'Table 6: 2,200 g/decimal (800 g TD1 + 700 g TD2 + 700 g TD3)',
            tone: 'green'
          },
          {
            key: 'tsp',
            productNameBn: 'টিএসপি (TSP)',
            productNameEn: 'TSP',
            nutrientBn: 'ফসফরাস (P) উৎস',
            nutrientEn: 'Phosphorus (P) source',
            kgPerDecimal: 2.0,
            gramsPerDecimal: 2000,
            basisBn: 'টেবিল ৬: ২,০০০ গ্রাম/শতক (মূল প্রয়োগ)',
            basisEn: 'Table 6: 2,000 g/decimal (Basal)',
            tone: 'amber'
          },
          {
            key: 'mop',
            productNameBn: 'এমওপি / পটাশ (MOP)',
            productNameEn: 'MOP (Potash)',
            nutrientBn: 'পটাশিয়াম (K) উৎস',
            nutrientEn: 'Potassium (K) source',
            kgPerDecimal: 1.0,
            gramsPerDecimal: 1000,
            basisBn: 'টেবিল ৬: ১,০০০ গ্রাম/শতক (৪০০ গ্রাম মূল + ৩০০ + ৩০০ গ্রাম উপরিপ্রয়োগ)',
            basisEn: 'Table 6: 1,000 g/decimal (400 g Basal + 300 g TD1 + 300 g TD2)',
            tone: 'blue'
          },
          {
            key: 'gypsum',
            productNameBn: 'জিপসাম (Gypsum)',
            productNameEn: 'Gypsum',
            nutrientBn: 'সালফার (S) উৎস',
            nutrientEn: 'Sulphur (S) source',
            kgPerDecimal: 0.4,
            gramsPerDecimal: 400,
            basisBn: 'টেবিল ৬: ৪০০ গ্রাম/শতক',
            basisEn: 'Table 6: 400 g/decimal',
            tone: 'gold'
          },
          {
            key: 'znso4',
            productNameBn: 'জিংক সালফেট (ZnSO4)',
            productNameEn: 'Zinc Sulphate (ZnSO4)',
            nutrientBn: 'জিংক (Zn) অণুখাদ্য',
            nutrientEn: 'Zinc (Zn) micronutrient',
            kgPerDecimal: 0.03,
            gramsPerDecimal: 30,
            basisBn: 'টেবিল ৬: ৩০ গ্রাম/শতক',
            basisEn: 'Table 6: 30 g/decimal',
            tone: 'emerald'
          },
          {
            key: 'boric_acid',
            productNameBn: 'বোরিক অ্যাসিড (Boric acid)',
            productNameEn: 'Boric Acid',
            nutrientBn: 'বোরন (B) অণুখাদ্য',
            nutrientEn: 'Boron (B) micronutrient',
            kgPerDecimal: 0.05,
            gramsPerDecimal: 50,
            basisBn: 'টেবিল ৬: ৫০ গ্রাম/শতক',
            basisEn: 'Table 6: 50 g/decimal',
            tone: 'teal'
          },
          {
            key: 'cowdung',
            productNameBn: 'পচা গোবর (Cowdung)',
            productNameEn: 'Cowdung (Organic Manure)',
            nutrientBn: 'জৈব সার',
            nutrientEn: 'Organic fertilizer',
            kgPerDecimal: 40,
            gramsPerDecimal: 40000,
            basisBn: 'টেবিল ৬: ৪০ কেজি/শতক',
            basisEn: 'Table 6: 40 kg/decimal',
            tone: 'slate'
          }
        ],
        applicationSchedule: {
          sourceRef: 'FRG-2024 Section 6.2, Table 6, Book p. 65 (PDF p. 80)',
          stagesBn: [
            'মূল প্রয়োগ (Basal): ৪০ কেজি গোবর, ২,০০০ গ্রাম TSP, ৪০০ গ্রাম জিপসাম, ৩০ গ্রাম ZnSO4, ৫০ গ্রাম বোরিক অ্যাসিড এবং ৪০০ গ্রাম MOP প্রতি শতক হারে।',
            '১ম উপরিপ্রয়োগ (TD1): ৮০০ গ্রাম ইউরিয়া + ৩০০ গ্রাম MOP প্রতি শতক।',
            '২য় উপরিপ্রয়োগ (TD2 — ২৫ দিন পর): ৭০০ গ্রাম ইউরিয়া + ৩০০ গ্রাম MOP প্রতি শতক।',
            '৩য় উপরিপ্রয়োগ (TD3 — ৪০ দিন পর): ৭০০ গ্রাম ইউরিয়া প্রতি শতক।'
          ],
          stagesEn: [
            'Basal (per decimal): 40 kg cowdung, 2,000 g TSP, 400 g Gypsum, 30 g ZnSO4, 50 g Boric acid, and 400 g MOP.',
            '1st Top Dressing (TD1): 800 g Urea + 300 g MOP per decimal.',
            '2nd Top Dressing (TD2, at 25 days): 700 g Urea + 300 g MOP per decimal.',
            '3rd Top Dressing (TD3, at 40 days): 700 g Urea per decimal.'
          ]
        }
      }
    ]
  }
};

/**
 * Other common Bangladeshi crops explicitly marked unsupported in this frontend module
 * so users receive a transparent unavailable state instead of fabricated doses.
 */
export const UNSUPPORTED_CROP_EXAMPLES = [
  { id: 'wheat', nameBn: 'গম', nameEn: 'Wheat', frgNoteBn: 'FRG-2024 পৃ. ৭৫-এ রয়েছে (এই মডিউলে যুক্ত নয়)', frgNoteEn: 'Available in FRG-2024 p. 75 (not yet integrated here)' },
  { id: 'maize', nameBn: 'ভুট্টা', nameEn: 'Maize', frgNoteBn: 'FRG-2024 পৃ. ৭৬-এ রয়েছে (এই মডিউলে যুক্ত নয়)', frgNoteEn: 'Available in FRG-2024 p. 76 (not yet integrated here)' },
  { id: 'brinjal', nameBn: 'বেগুন', nameEn: 'Brinjal', frgNoteBn: 'FRG-2024 পৃ. ৯৯-এ রয়েছে (এই মডিউলে যুক্ত নয়)', frgNoteEn: 'Available in FRG-2024 p. 99 (not yet integrated here)' },
  { id: 'onion', nameBn: 'পেঁয়াজ', nameEn: 'Onion', frgNoteBn: 'FRG-2024 পৃ. ১০৭-এ রয়েছে (এই মডিউলে যুক্ত নয়)', frgNoteEn: 'Available in FRG-2024 p. 107 (not yet integrated here)' },
  { id: 'other', nameBn: 'অন্যান্য ফসল (সমর্থিত নয়)', nameEn: 'Other Crop (Not Yet Supported)', frgNoteBn: 'তথ্য যুক্ত নেই', frgNoteEn: 'Not yet integrated' }
];
