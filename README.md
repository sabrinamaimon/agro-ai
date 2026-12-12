# Onkur (অঙ্কুর) — AI Field Intelligence & Agricultural Protection Platform 🌱

> **A voice-first, climate-resilient field intelligence companion for smallholder farmers in Bangladesh.**  
> Engineered by **Team Gray Metrics** for the *International AI Builders Congress: Idea to Unicorn*.  
> Combines conversational Bengali symptom intake, OpenCV-driven leaf pathology segmentation, localized weather-gated spray safety windows, middleman syndicate price alerts, and verifiable QR-coded Digital Crop Passports.

[![Live Web App](https://img.shields.io/badge/Live%20Demo-Vercel-emerald?style=for-the-badge&logo=vercel)](https://agro-ai-sooty.vercel.app)
[![Video Pitch Demo](https://img.shields.io/badge/YouTube-Video%20Demo-FF0000?style=for-the-badge&logo=youtube)](https://youtu.be/3Jpmkqd7Ddc)
[![Backend API](https://img.shields.io/badge/Backend%20API-Render-46E3B7?style=for-the-badge&logo=render)](https://agro-ai-backend-5uto.onrender.com)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python)](https://python.org)
[![React](https://img.shields.io/badge/React-19.x-61DAFB?style=for-the-badge&logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?style=for-the-badge&logo=vite)](https://vitejs.dev)
[![OpenCV](https://img.shields.io/badge/OpenCV-Computer%20Vision-5C3EE8?style=for-the-badge&logo=opencv)](https://opencv.org)
[![Groq LPU](https://img.shields.io/badge/Groq%20LPU-LLaMA--3%20%26%20Whisper-f55036?style=for-the-badge)](https://groq.com)

---

## 🌾 The Problem & The "Onkur" Mission

Over 70% of Bangladeshi smallholder farmers are functionally locked out of traditional agricultural technology due to literacy and language barriers. Furthermore, standard digital tools fail to address the core daily risks of rural agriculture:

1. **The Literacy & Dialect Trap:** Rural farmers cannot type botanical symptoms or navigate dense English drop-downs. They describe plant illness verbally in regional dialects (e.g., Bogura, Rangpur, Jessore).
2. **The "Blind Spraying" Disaster:** Lacking meteorological context, farmers spray costly chemical pesticides hours before rain, washing away active ingredients, polluting local canals, and wasting critical household savings.
3. **Superficial "Toy" Scanners:** Generic AI apps return textbook disease names without calculating physical damage percentage, calibrating chemical dosages, or providing mandatory Pre-Harvest Intervals (PHI).
4. **Middleman Syndicate Exploitation:** Farmers have zero market intelligence, forcing them to sell fresh harvests to local syndicates (farias/aratdars) at 30–50% below government fair baselines.

**Onkur (অঙ্কুর)**—meaning *new sprout*—bridges this divide with an honest, lightweight, high-speed field intelligence platform designed specifically for low-end smartphones and low-bandwidth rural connectivity.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph FarmerClient["Farmer Client (React 19 + Vite PWA)"]
        UI["Bilingual UI (Anek Bangla & Poppins)"]
        Mic["Web Speech API (bn-BD Audio Stream)"]
        Cam["Mobile Camera / Leaf Image Upload"]
        PassportGen["html2pdf.js (QR Digital Crop Passport)"]
        AudioBrief["Web Speech Synthesis (Spoken Bengali Audio)"]
    end

    subgraph BackendAPI["Backend Engine (FastAPI on Render)"]
        Router["FastAPI REST Router & Pydantic v2 Validation"]
        
        subgraph VisionSubsystem["Quantitative Vision Engine"]
            CV["OpenCV Image Preprocessor (Gaussian Blur)"]
            HSV["HSV Color-Space Morphological Masking"]
            LesionCalc["Necrotic Lesion Surface Area % Calculator"]
            SeverityTier["Severity Classifier (Mild / Moderate / Severe / Critical)"]
        end

        subgraph NLPVoiceSubsystem["Voice & Intent Engine"]
            Whisper["Groq Whisper-large-v3 (bn-BD ASR)"]
            IntentParser["Colloquial Bengali Agronomic Entity Extractor"]
        end

        subgraph TelemetryAdvisorySubsystem["Field Advisory & Guardrails"]
            WeatherService["Open-Meteo Real-Time Weather Integration"]
            SprayEngine["Deterministic Spray Safety Window (Rain & Wind Gating)"]
            MarketService["Market Price Benchmark (TCB daily, auto-updated)"]
            SyndicateAlert["Middleman Price Under-cut Anomaly Detector"]
            LLaMAReasoner["Groq LLaMA-3 Agronomic Prescription Reasoner"]
        end

        DB[("SQLite Database: agro_ai.db (Passports & Price Spreads)")]
    end

    Mic --> Whisper --> IntentParser --> Router
    Cam --> CV --> HSV --> LesionCalc --> SeverityTier --> Router
    Router --> WeatherService --> SprayEngine
    Router --> MarketService --> SyndicateAlert
    SeverityTier & SprayEngine & SyndicateAlert --> LLaMAReasoner
    LLaMAReasoner --> Router
    Router --> DB
    Router --> UI --> AudioBrief & PassportGen
```

---

## 🔬 Core Technical Capabilities

### 1. Voice-First Bengali Dialect Intake (`backend/services/nlp_intake.py`)
* Captures raw spoken Bengali audio (`bn-BD`) via the browser's Web Speech API and Groq Whisper.
* Employs structured prompt contracts to extract essential parameters: `crop_name`, `planting_time`, `symptoms`, and `affected_part`.
* Normalizes regional agricultural jargon (e.g., *"আলুর মড়ক"*, *"ধানের ব্লাস্ট"*, *"পাতা কুঁকড়ানো"*, *"লেদা পোকা"*) into standardized botanical entities with zero manual typing.

### 2. Quantitative OpenCV Lesion Segmentation (`backend/services/vision_engine.py`)
* Instead of relying on opaque, expensive cloud vision wrappers, Onkur executes server-side OpenCV image processing:
  * Applies Gaussian blur filtering to reduce noisy mobile camera artifacts.
  * Transforms color spaces into **HSV (Hue, Saturation, Value)** to isolate necrotic spots, fungal mycelium, and chlorotic yellowing.
  * Calculates the exact mathematical ratio of necrotic lesion pixels to total foliage surface area:
    $$\text{Damage Severity \%} = \left( \frac{\text{Lesion Pixels}}{\text{Total Foliage Pixels}} \right) \times 100$$
  * Categorizes into calibrated risk tiers: **Mild (<15%)**, **Moderate (15–30%)**, **Severe (30–50%)**, and **Critical (>50%)**.

### 3. Climate-Gated Spray Safety Window (`backend/services/weather_service.py`)
* Queries hyper-local hourly meteorological telemetry from the **Open-Meteo API** (precipitation probability, relative humidity, temperature, and 10m wind velocity).
* Enforces deterministic safety thresholds:
  * **Risky Spray Warning:** Triggered if precipitation probability exceeds **40%** within 6–12 hours, or if wind speed exceeds **15 km/h** (preventing chemical drift and toxic runoff).
  * Saves farmers from wasting high-cost chemical inputs hours before monsoonal showers.

### 4. 4-Tier Calibrated Treatment Regimen (`backend/services/pathology_service.py`)
* Grounded in Bangladesh Agricultural Research Institute (**BARI**) crop protection standards.
* Delivers an actionable 4-tier action plan:
  1. **Chemical Treatment:** Specific active ingredients with legally mandated **Pre-Harvest Intervals (PHI)** in days.
  2. **Organic Biocontrol:** Eco-friendly non-chemical alternatives (Neem seed oil, Trichoderma).
  3. **Cultural Management:** Field drainage, sunlight exposure, and crop spacing.
  4. **Fertilizer Balancing:** Recommended N-P-K (Urea, TSP, DAP, MOP) ratio adjustments per decimal.

### 5. Middleman Syndicate Anomaly Detector (`backend/services/anomaly_detector.py`, `backend/services/market_prices.py`)
* Compares the price a trader offers against the market price, with an Isolation Forest and a z-score over the crop's recent prices, and warns the farmer when the offer is unusually low.
* **Prices update themselves every day.** The Trading Corporation of Bangladesh ([TCB](https://tcb.gov.bd/pages/daily-rmps)) publishes Dhaka's retail and wholesale prices each working day. A background thread on the server checks TCB once a day and reads the newest report, whichever form it comes in:
  * **Excel** (about once a week): read directly.
  * **Scanned PDF** (most days; a photo of the printed table, no text inside): read by our own reader, `backend/services/tcb_ocr.py`. TCB prints every report from the same template and font, so instead of a general OCR model it straightens the page, finds the table's ruling lines with OpenCV, recognises our rows by comparing each row's name with a stored picture of that name, and reads each Bengali digit by matching it against stored pictures of the ten digits (cut from the 10 Dec 2026 report, whose values were checked by hand).
  * Anything uncertain is dropped, never guessed: a digit that matches no stored digit closely, a row whose two copies on the page (main table and "changed prices" table) disagree, a minimum above the maximum, or a price more than twice or less than half the last known one. A dropped item falls back to the newest older report that could be read (up to 6 reports back).
  * Checked on the 7–10 Dec 2026 scanned reports: every price of the 7 crop rows read matches the printed value (`venv/bin/python tests/tcb_ocr/build_templates.py --check`).
  * We first tried Groq's vision model on these scans; it confused the Bengali digits ১, ২ and ৯ (for example 90 read as 20), so it is not used for prices.
* What comes from TCB:

  | Crop | Retail price | Wholesale benchmark |
  |---|---|---|
  | Onion | TCB retail | TCB wholesale |
  | Potato, green chilli, brinjal (and tomato when listed) | TCB retail | Estimated from TCB retail with the crop's usual wholesale/retail ratio, marked `*` on the page |
  | Rice (miniket), wheat (packet atta) | TCB retail | Hand-checked |
  | Jute, maize | Hand-checked | Hand-checked |

* Hand-checked prices live in `backend/data/dam_market_prices.json`; the last TCB snapshot is kept in `backend/data/tcb_prices.json`, each price with the date of its own report. A TCB price older than 21 days is not used.
* **The page always says how old a price is:** "Last updated: 06 Dec 2026 (TCB)", a link to the TCB report, which wholesale prices are estimated, and the date of the hand-checked ones.
* tcb.gov.bd does not send its intermediate certificate, so the public Sectigo intermediate is bundled in `backend/data/certs/` and added to the trusted roots. Certificate checking stays on.
* Set `DISABLE_PRICE_REFRESH=1` to turn off the daily refresh (medicine and crop prices).

### 6. Verifiable Digital Crop Passport (`frontend/src/`)
* Generates a one-page, client-side vector PDF using `html2pdf.js`.
* Features an embedded, scannable **QR Code verification hash** that records farmer location, crop type, severity score, and timestamp.
* Serves as verifiable proof for micro-credit agricultural loans, crop insurance claims, and wholesale fair-price negotiations.

### 7. ONKUR Leaf-Disease Model (`backend/services/leaf_model.py`)

Full details of both models (data, training, evaluation, weak classes, safety rules): **[Model card](docs/MODEL_CARD.md)**.

* Our own image classifier, trained on **67,396 leaf photos**: 66,372 from 17 public Bangladeshi datasets plus 1,024 field photos from PlantDoc: **29 crops, 114 diseases and pests** (143 classes including healthy).
* EfficientNet-B0 (ImageNet-pretrained) fine-tuned at 224 px and exported to ONNX, so it runs on the backend's CPU with no GPU and no paid API.
* The farmer chooses the crop, and only that crop's classes can win, so every scan gets **one definite answer**. When the model's confidence is below 60% (90% for the weaker crops: cabbage, brinjal, tomato, bitter gourd, maize), the vision model chooses among the crop's classes or rejects them all.
* Near-duplicate photos (the same leaf rotated or flipped) are grouped before splitting, so no test photo has a near-copy in training.
* Medicines for model results come from DAE Plant Protection Wing's **List of Registered Agricultural Pesticides**. A brand registered for exactly that crop and problem is shown with its registration number; otherwise the right active ingredient is shown with a note to check the label (`docs/leaf_class_medicines.md`).

**Results**

| Test | Photos | Accuracy |
|---|---|---|
| Held-out test split of our datasets | 9,876 | **90.5%** overall, 91.0% averaged over classes |
| PlantDoc field photos (other source, never trained on) | 236 | **66%** (was 36% before field training) |

For best results the app asks farmers for a close-up of one infected leaf in daylight. The in-app page *রোগ-শনাক্তকরণ মডেলের নির্ভুলতা ও ডেটাসেট* shows these numbers per crop and per disease.

<details><summary>Accuracy per crop (held-out test split)</summary>

| Crop | Accuracy | Test photos |
|---|---|---|
| Mango | 100.0% | 546 |
| Mung bean | 100.0% | 10 |
| Potato | 100.0% | 582 |
| Wheat | 100.0% | 224 |
| Radish | 99.6% | 243 |
| Cauliflower | 99.4% | 169 |
| Lemon | 98.9% | 715 |
| Pumpkin | 98.8% | 170 |
| Banana | 98.5% | 134 |
| Snake gourd | 98.4% | 184 |
| Chilli | 98.0% | 201 |
| Tea | 98.0% | 736 |
| Bottle gourd | 97.9% | 239 |
| Betel leaf | 97.0% | 236 |
| Sesame | 96.2% | 26 |
| Jackfruit | 95.3% | 445 |
| Cucumber | 93.8% | 276 |
| Rice | 93.8% | 465 |
| Okra | 92.6% | 458 |
| Ridge gourd | 90.1% | 292 |
| Guava | 87.7% | 65 |
| Papaya | 85.3% | 482 |
| Lentil | 84.0% | 798 |
| Jute | 83.6% | 122 |
| Bitter gourd | 81.5% | 648 |
| Maize | 78.2% | 133 |
| Cabbage | 77.0% | 296 |
| Tomato | 70.8% | 496 |
| Brinjal | 64.3% | 485 |

</details>

**Datasets used (thank you to their authors)**

| Dataset | Authors | Institution | Licence | Photos used |
|---|---|---|---|---|
| [VegHealth14: A Multi-Crop Leaf Disease Image Dataset of 14 Commonly Cultivated Vegetables in Bangladesh](https://doi.org/10.17632/c93cpkfb5p.1) | Shrikanta Paul et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 23,251 |
| [Lentil Plant Disease Image Dataset (4 Class)](https://doi.org/10.17632/7vb77bz2st.2) | Eram Mahamud et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 5,453 |
| [TeaLeafDiseaseBD: Annotated smartphone images and lesion-level labels of tea leaf diseases from Bangladesh](https://doi.org/10.17632/jcvxm4gh7d.3) | Mohammad Mehedi Hasan Munna et al. | Independent University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 4,900 |
| [Leaf Image Dataset for Disease Detection in Bitter Gourd, Okra, Pumpkin, and Ridge Gourd.](https://doi.org/10.17632/2svdj3yyrk.2) | Md Forhadul Isalm et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 4,568 |
| [LLD: Lemon Leaf Disease Image Dataset for AI-Based Plant Health Detection](https://doi.org/10.17632/9ywvpv3xtg.1) | Md Al Amin | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 4,500 |
| [MangoLeafBD Dataset](https://doi.org/10.17632/hxsnvwty3r.1) | Sawkat Ali et al. | East West University, University of Dhaka | [CC BY NC 3.0](https://creativecommons.org/licenses/by-nc/3.0) | 3,979 |
| [Papaya Leaf Disease Image Dataset](https://doi.org/10.17632/3kwgxg4stb.1) | Hasan Al Banna et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 3,548 |
| [RiceLeafDisease-BD5: A Field-Collected Five-Class Image Dataset from Bangladesh](https://doi.org/10.17632/sjkptpgv79.2) | Md Nafijul islam et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 3,147 |
| [Comprehensive Multi-Class Image Dataset of Jackfruit (Artocarpus heterophyllus) Leaf Diseases](https://doi.org/10.17632/ymkw8jzb4d.1) | Bishwa Das et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 3,000 |
| [Potato Leaf Disease Dataset](https://doi.org/10.17632/d5b3fzpw3g.1) | Ayesha Banu et al. | Chittagong University of Engineering & Technology | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 2,339 |
| [Comprehensive Betel Leaf Disease Dataset for Advanced Pathology Research ](https://doi.org/10.17632/vpzkntzjty.1) | Rashidul Hasan Hridoy et al. | Daffodil International University, Independent University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 1,657 |
| [Disease Dataset of Wheat: Original, Augmented, and Balanced for Deep Learning](https://doi.org/10.17632/5gc7hwydwg.1) | Md Istiak Rahman Radowan et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 1,603 |
| [Leaf Image Dataset for Plant disease Classification and Agricultural Analysis](https://doi.org/10.17632/hgshn2zg3t.1) | Dip Kumar Saha et al. | Stamford University Bangladesh | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 1,159 |
| [An Open-Source Multi-Format Maize Leaf Image Dataset for Disease Detection and Classification](https://doi.org/10.17632/sb4wwjs8bz.1) | Golam Rabbany et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 994 |
| [Banana Leaf Spot Diseases (BananaLSD) Dataset for Classification of Banana Leaf Diseases Using Machine Learning](https://doi.org/10.17632/9tb7k297ff.1) | Shifat E Arman et al. | University of Dhaka, Bangabandhu Sheikh Mujibur Rahman Agricultural University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 937 |
| [Jute Leaf Disease Classification Dataset](https://doi.org/10.17632/5294gb7b5p.2) | Md Rakibul Islam et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 900 |
| [UGV - Guava Leaves Disease Dataset Bangladesh](https://doi.org/10.17632/cc3rttngdr.3) | Sadib Hassan et al. | University of Global Village (UGV) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 437 |
| [PlantDoc (train split)](https://github.com/pratikkayal/PlantDoc-Dataset) | Davinder Singh et al. | IIT Gandhinagar | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 1,024 |

MangoLeafBD is licensed CC BY-NC (non-commercial); ONKUR is free and non-commercial. Pesticide registrations: Department of Agricultural Extension (DAE), Plant Protection Wing, *List of Registered Agricultural Pesticides*.

### 8. ONKUR Fruit, Stem & Tuber Model (`backend/services/leaf_model.py`, `organ` model)

Farmers photograph whatever part of the plant is sick, not only leaves. A second classifier (EfficientNet-B0, ONNX) covers photos of **fruits, tubers and stems**: **5 crops, 22 diseases and problems** (27 classes including healthy), trained on 20,949 photos from 8 open Bangladeshi datasets.

* The farmer's chosen plant part decides the model: *Leaf* uses the leaf model, *Fruit / Tuber*, *Stem* and *Root* use this one, and *Auto-Detect* runs both and lets the vision model choose between their classes.
* Below 85% confidence the vision model double-checks the answer, and it can reject it ("none of these"), in which case no model answer is shown.
* Problems a spray does not cure (tuber rots, scab, bruising, fruit cracking, fruit fly) get **care advice and no chemical**. Fruit borers and anthracnose get DAE-registered brands where DAE lists the crop and pest.
* Datasets that photograph one tuber from several sides, or ship only augmented copies, are grouped so that no copy of a test photo is in training.

| Crop (part) | Accuracy | Test photos | Problems |
|---|---|---|---|
| Rice (stem) | 99.3% | 145 | Rice Stem Rot |
| Guava (fruit) | 99.2% | 480 | Guava Anthracnose, Guava Fruit Fly |
| Potato (tuber) | 92.7% | 2189 | Potato Blackleg, Potato Black Scurf, Potato Brown Rot (Bacterial Wilt), Potato Blackspot Bruising, Potato Common Scab, Potato Dry Rot, Potato Pink Rot, Potato Soft Rot |
| Tomato (fruit) | 92.2% | 192 | Tomato Fruit Anthracnose, Tomato Blossom End Rot, Tomato Fruit Borer, Tomato Fruit Cracking, Tomato Late Blight (fruit), Tomato Fruit Mould / Rot, Tomato Target Spot (fruit) |
| Brinjal (fruit) | 89.6% | 260 | Brinjal Shoot and Fruit Borer, Brinjal Fruit Cracking, Brinjal Phomopsis Blight (fruit rot), Brinjal Fruit Wet Rot |

Held-out test split: **93.7%** overall (3,266 photos). Some tomato-fruit classes rest on only a few distinct fruits, so their figures are rough.

| Dataset | Authors | Institutions | Licence | Photos used |
|---|---|---|---|---|
| [PotatoCare: Deep learning based potato disease dataset](https://doi.org/10.17632/7vm7xskfg4.2) | Samiul Islam et al. | East West University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 3,831 |
| [Multi-view RGB image dataset of four potato varieties with visually assessed scab and dry-rot severity](https://doi.org/10.17632/rgn2d2jb7f.1) | Samiul Islam Saif et al. | American International University-Bangladesh, Hajee Mohammad Danesh Science and Technology University, Jahangirnagar University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 8,863 |
| [Potato Disease Recognition Dataset](https://doi.org/10.17632/pmbc875pr7.1) | Md Mafiul Hasan Matin Mafi et al. | Daffodil International University, Jahangirnagar University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 483 |
| [TFDD: Tomato Fruit Disease Detection dataset](https://doi.org/10.17632/ktfnhjspjn.3) | Shraboni Biswas Naboni et al. | American International University-Bangladesh, International University of Business Agriculture and Technology | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 263 |
| [Tomato Leaf and Fruit Disease Image Dataset (fruit classes)](https://doi.org/10.17632/9jxvtgh325.1) | Foysal Sheikh et al. | Netrokona University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 985 |
| [Rice Disease Image Dataset (stem classes)](https://doi.org/10.17632/jw7hp6r5gj.1) | Nishat Sultana Raki et al. | Netrokona University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 999 |
| [BrinjalFruitX: A Field-Collected Image Dataset of brinjal fruit diseases](https://doi.org/10.17632/ngc58fsxgd.1) | Md. Zahid Hasan et al. | Daffodil International University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 1,741 |
| [Guava Fruit Disease Dataset](https://doi.org/10.17632/bkdkc4n835.1) | Md Al Amin et al. | Hajee Mohammad Danesh Science and Technology University | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0) | 3,784 |


### 9. Offline Diagnosis on the Phone (`frontend/src/services/offlineScan.js`)

Many fields have weak or no mobile internet. After the site has been opened once online, a service worker (`frontend/public/sw.js`) keeps the app, both models and the result cards on the phone, and a scan works with no connection at all:

* Both classifiers run in the browser with onnxruntime-web (WebAssembly). Weights are stored as float16 (8 MB per model) and computed in float32; on 60 test photos the browser gave the same answer as the server in 59 cases (the other was a plant-part setting), at about 80 ms per photo.
* The result card for every class, with its medicines, doses and care advice, is pre-built by the server's own code (`tests/cv_eval/train/export_offline_cards.py`), so an offline answer never differs from an online one in what it tells the farmer to spray.
* There is no vision double-check offline, so below the same confidence threshold at which the server would ask the vision model, the app says it is not sure, shows the closest matches and gives no medicine.
* Lesion area, weather, live prices and crops outside our models need internet. When the server cannot be reached (no signal, server asleep), the app switches to the phone automatically.

---

## 📂 Project Structure

```text
agro-ai/
├── backend/                        # FastAPI Python Backend
│   ├── config.py                   # API keys, path definitions, Groq & Open-Meteo configs
│   ├── database.py                 # SQLAlchemy database session & engine
│   ├── main.py                     # FastAPI application entrypoint & middleware
│   ├── data/                       # Ground-truth pathology databases & crop dictionaries
│   ├── models/                     # SQLAlchemy ORM models (CropPassport, MarketRate)
│   ├── routes/                     # REST API route handlers
│   │   ├── intake_routes.py        # Voice and text symptom intake endpoints
│   │   ├── vision_routes.py        # Image pathology analysis endpoints
│   │   ├── weather_routes.py       # Open-Meteo weather advisory endpoints
│   │   ├── market_routes.py        # Market syndicate anomaly endpoints
│   │   └── passport_routes.py      # Digital Crop Passport generation endpoints
│   ├── schemas/                    # Pydantic v2 request/response data contracts
│   └── services/                   # Core business logic & AI pipelines
│       ├── nlp_intake.py           # Speech parsing & LLaMA-3 intent extraction
│       ├── vision_engine.py        # OpenCV HSV lesion segmentation & severity math
│       ├── pathology_service.py    # BARI-grounded crop pathology database lookup
│       ├── weather_service.py      # Weather telemetry & spray safety index
│       ├── anomaly_detector.py     # Middleman price deviation algorithms
│       ├── market_prices.py        # Daily crop prices from TCB (retail + wholesale)
│       └── tcb_ocr.py              # Reads TCB's scanned PDF price tables (Bengali digits)
│
├── frontend/                       # React 19 + Vite Web Application
│   ├── index.html                  # HTML5 entrypoint with Google Fonts (Anek Bangla, Poppins)
│   ├── package.json                # Dependencies (React 19, Lucide React, html2pdf.js, Axios)
│   ├── vite.config.ts              # Vite bundle configuration
│   └── src/
│       ├── App.jsx                 # Top-level workspace coordinator & navigation
│       ├── main.jsx                # React root entrypoint
│       ├── index.css               # Modern emerald palette styles
│       ├── components/             # Reusable UI modules
│       │   ├── VoiceIntakeCard.jsx # Web Speech API voice intake with sample chips
│       │   ├── LeafScanner.jsx     # Leaf upload, camera stream & damage % gauge
│       │   ├── WeatherCard.jsx     # Live Open-Meteo weather & spray safety indicator
│       │   ├── MarketCard.jsx      # Syndicate price undercut comparison chart
│       │   ├── CropPassport.jsx    # QR-coded printable PDF synthesis preview
│       │   └── FertilizerCalc.jsx  # Decimal-wise N-P-K dosage calculator
│       └── utils/                  # Helper utilities & API connectors
│
├── requirements.txt                # Python backend dependencies
└── README.md                       # Master technical whitepaper & documentation
```

---

## 🚀 Local Development Setup

### Prerequisites
* **Node.js** v18+ and **npm**
* **Python** 3.10+
* A free **Groq Cloud API Key** (for LLaMA-3 and Whisper inference)

### 1. Clone the Repository
```bash
git clone https://github.com/sabrinamaimon/agro-ai.git
cd agro-ai
```

### 2. Backend Setup (FastAPI)
```bash
# Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate    # On Windows: venv\Scripts\activate

# Install backend dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env
# Edit .env and insert your GROQ_API_KEY

# Start the FastAPI backend server
uvicorn backend.main:app --reload --port 8000
```
* Interactive Swagger API Docs will be available at: `http://localhost:8000/docs`

### 3. Frontend Setup (React 19 + Vite)
```bash
# Open a new terminal and navigate to frontend
cd frontend

# Install dependencies
npm install

# Start the Vite development server
npm run dev
```
* Open `http://localhost:5173` in Google Chrome (recommended for full Web Speech API audio support).

---

## 🛡️ Responsible AI, Safety & Privacy

* **Zero Harmful Recommendations:** Onkur strictly prohibits recommending lethal chemical combinations or WHO Class Ia/Ib pesticides. Every chemical active ingredient is coupled with mandatory safety intervals (PHI) and eco-friendly organic alternatives.
* **Environmental Stewardship:** By integrating real-time rainfall forecasts, Onkur prevents farmers from spraying chemicals immediately before rainstorms, directly mitigating chemical runoff into Bangladesh's delta waterways.
* **Farmer Privacy by Design:** Onkur collects zero biometric, financial, or national identity data. Location coordinates are utilized in-memory strictly for querying localized weather forecasts and are immediately anonymized.

---

## 👥 Team Gray Metrics

* **Sabrina Maimon Mihiya** — *Team Lead, Product Architect & Frontend Engineer*
* **Md. Shifat Reza** — *AI Systems & Full-Stack Engineer*
* **Muntakim Fuad Mahi** — *Agronomic Logic & Research*
* **Sadia Binte Alam** — *UI/UX & Product Design*

---

## 📄 License
This project is open-source under the [MIT License](LICENSE). Built with heart for the farmers of Bangladesh.
