<div align="center">

<img src="frontend/public/onkur-logo.png" alt="Onkur logo" width="110" />

# Onkur (অঙ্কুর)

### AI crop doctor, disease early warning, spray planner and fair-price guard for Bangladeshi farmers

*Take a photo or speak in Bangla: Onkur names the disease, tells you what to spray and when, warns you before the weather brings a disease, and tells you if a trader offers too little.*

[![Live Web App](https://img.shields.io/badge/Live%20Demo-agro--ai--sooty.vercel.app-10b981?style=for-the-badge&logo=vercel)](https://agro-ai-sooty.vercel.app)
[![API Docs](https://img.shields.io/badge/API%20Docs-Swagger%20%2Fdocs-009688?style=for-the-badge&logo=fastapi)](https://agro-ai-backend-5uto.onrender.com/docs)
[![Docs Hub](https://img.shields.io/badge/Docs%20Hub-docs%2FREADME.md-334155?style=for-the-badge)](docs/README.md)
[![Video Demo](https://img.shields.io/badge/Video%20Demo-YouTube-FF0000?style=for-the-badge&logo=youtube)](https://youtu.be/2sl0mWZPtYY)
[![Model Card](https://img.shields.io/badge/Model%20Card-2%20Own%20Models-6366f1?style=for-the-badge)](docs/MODEL_CARD.md)
[![Works Offline](https://img.shields.io/badge/Offline%20WASM-ONNX%20Runtime-0ea5e9?style=for-the-badge)](#7-offline-diagnosis-on-the-phone)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)

[![NASA POWER](https://img.shields.io/badge/Telemetry-NASA%20POWER-0B3D91?style=flat-square&logo=nasa)](https://power.larc.nasa.gov/)
[![GBIF](https://img.shields.io/badge/Pathogen%20Registry-GBIF%20API-4C9A2A?style=flat-square)](https://www.gbif.org/)
[![Open-Meteo](https://img.shields.io/badge/Forecast-Open--Meteo%20%2B%20MET%20Norway-F97316?style=flat-square)](https://open-meteo.com/)
[![DAE Registered](https://img.shields.io/badge/Pesticides-DAE%20Bangladesh%20%2B%20PHI-15803D?style=flat-square)](#-features)
[![TCB Market OCR](https://img.shields.io/badge/Market%20Data-Live%20TCB%20OCR-0284C7?style=flat-square)](https://tcb.gov.bd/pages/daily-rmps)
[![React 19 + FastAPI](https://img.shields.io/badge/Stack-React%2019%20%C2%B7%20FastAPI%20%C2%B7%20OpenCV-1F2937?style=flat-square)](#-tech-stack)

Built by **Team Gray Metrics** for the *International AI Builders Congress: Idea to Unicorn* (**Crop Guardian** track).

> [!NOTE]
> The live web app ([agro-ai-sooty.vercel.app](https://agro-ai-sooty.vercel.app)) and [YouTube Video Demo](https://youtu.be/2sl0mWZPtYY) cover our full Crop Guardian experience—including the redesigned Bengali-first UI/UX, dual custom ONNX models, offline WebAssembly diagnosis, Multi-Crop Epidemiological Alerts, NASA POWER & GBIF telemetry, anti-hallucination symptom triage, daily TCB OCR, and BARC FRG-2024 dosage engine.

</div>

---

## ✨ At a Glance

| 🧠 Own AI models | 🌾 Coverage | 🎯 Test accuracy | 🔔 Early warning | 📴 Offline | 📈 Market prices |
|:---:|:---:|:---:|:---:|:---:|:---:|
| ![2 Own Models](https://img.shields.io/badge/2_ONNX_Models-88%2C000%2B_Photos-059669?style=flat-square)<br/>Trained on **88,000+** Bangladeshi field crop photos | ![Coverage](https://img.shields.io/badge/29_Crops-136_Problems-0284C7?style=flat-square)<br/>**29** crops · **114** leaf & **22** fruit/stem/tuber problems | ![Accuracy](https://img.shields.io/badge/90.5%25_Leaf-93.7%25_Organ-16A34A?style=flat-square)<br/>Cosine-dedup held-out field accuracy | ![Alerts](https://img.shields.io/badge/3_Crop_Engine-Web_Push-EA580C?style=flat-square)<br/>Late Blight, Rice Blast & Early Blight alerts | ![Offline](https://img.shields.io/badge/On--Device_WASM-%240_Cost-7C3AED?style=flat-square)<br/>Diagnosis runs **on the phone**, no internet needed | ![Market](https://img.shields.io/badge/Live_Daily_TCB-OpenCV_OCR-0EA5E9?style=flat-square)<br/>**Auto-updated daily** from government **TCB** |

> [!TIP]
> ### ⚡ 2-Minute Judge Testing Guide
> Verify the full **Crop Guardian** closed loop directly on [**agro-ai-sooty.vercel.app**](https://agro-ai-sooty.vercel.app):
> 1. **🧬 Disease Vision + OpenCV + GBIF:** Open **AI Disease Diagnosis** → pick **Potato (আলু)** + upload any diseased leaf (e.g. from [`frontend/public/samples/`](frontend/public/samples)) → verify ONKUR's own model score, OpenCV lesion bounding boxes & % damage, live **GBIF API** biodiversity records, DAE-registered medicines, PHI, and live pack prices.
> 2. **🛡️ Responsible Symptom Triage (Anti-Hallucination):** Open **Voice & AI Chat** → type `"alu patai daag"` → verify the bot **refuses to guess chemical pesticides** for vague symptoms and renders a **1-click Crop Scanner CTA** + symptom clarification chips.
> 3. **🛰️ NASA POWER + Multi-Crop Early Warning:** Open **Weather & Spray Advisory** (pick any district via top GPS pill) → view live **Multi-Crop Disease Risk** (`Potato Late Blight`, `Rice Blast`, `Early Blight`), 6-hour Spray Safety Window, and live **NASA POWER Satellite Agro-Solar Telemetry**.
> 4. **📴 Offline Browser Inference (`$0` Server Compute):** Wait ~10s for the background ONNX WASM bundle to cache → turn off internet (`DevTools → Offline` or Airplane Mode) → reload **AI Disease Diagnosis** → see the formal **online-verification advisory** at the top and run diagnosis with **0 KB network traffic**.

---

## 📸 Screenshots

| Home | Disease diagnosis result |
|:---:|:---:|
| ![Home](docs/screenshots/1-home.jpg) | ![Diagnosis result](docs/screenshots/2-leaf-scan.jpg) |
| **Fair price check** (live TCB prices) | **Weather & spray safety** |
| ![Fair price check](docs/screenshots/5-price-check.jpg) | ![Weather and spray advice](docs/screenshots/4-weather.jpg) |
| **Fertilizer calculator** | **AI farming chat** |
| ![Fertilizer calculator](docs/screenshots/6-fertilizer.jpg) | ![AI chat](docs/screenshots/3-ai-chat.jpg) |

<details><summary>Model accuracy page (in the app)</summary>

![Model accuracy](docs/screenshots/7-accuracy.jpg)

</details>

---

## 📑 Contents

1. [Crop Guardian & Judging Criteria Alignment](#-crop-guardian--judging-criteria-alignment)
2. [The Problem](#-the-problem)
3. [How a Farmer Uses Onkur](#-how-a-farmer-uses-onkur)
4. [System Architecture](#️-system-architecture)
5. [Features](#-features)
6. [Datasets & Credits](#-datasets--credits)
7. [Tech Stack](#-tech-stack)
8. [Project Structure](#-project-structure)
9. [Sustainability & Global Business Model](#-sustainability--global-business-model)
10. [Scalability, Standards & NRB Collaboration](#-scalability-standards--nrb-collaboration)
11. [Run It Locally](#-run-it-locally)
12. [Responsible AI & Safety](#️-responsible-ai--safety)
13. [Team](#-team-gray-metrics)

---

## 🎯 Crop Guardian & Judging Criteria Alignment

| Judging Criterion | Weight | Live Proof in Onkur (`Phase 1` vs `Phase 2 Roadmap`) |
|---|---|---|
| **Innovation** | ![20%](https://img.shields.io/badge/20%25-8B5CF6?style=flat-square) | Browser **WebAssembly ONNX** pathology (`~80 ms`, `$0` GPU), custom **OpenCV Bengali digit OCR** for scanned govt TCB PDFs, and **Anti-Hallucination Symptom Triage**. |
| **Technical Execution** | ![20%](https://img.shields.io/badge/20%25-0284C7?style=flat-square) | **2 own ONNX models** (`88,000+` photos, `90.5%` / `93.7%` cosine-dedup accuracy), **NASA POWER + GBIF + Open-Meteo/MET Norway**, FastAPI [`/docs`](https://agro-ai-backend-5uto.onrender.com/docs), automated GitHub Actions. |
| **Real-World Impact & Ethical AI** | ![20%](https://img.shields.io/badge/20%25-10B981?style=flat-square) | **DAE-registered** pesticides + mandatory **PHI** + WHO Class Ia/Ib exclusion, non-spray tuber/root guardrails, formal offline online-verification advisory, local-only GPS privacy. |
| **Business Model** | ![20%](https://img.shields.io/badge/20%25-F59E0B?style=flat-square) | Cooperative SaaS (`৳35/farmer/mo`), Digital Crop Passport B2B API (`৳15/passport`), Regional SaaS (`$1.5k–$3k/mo`), yielding **~90% gross margin** (`৳0.00` scan GPU cost). |
| **Scalability** | ![10%](https://img.shields.io/badge/10%25-0EA5E9?style=flat-square) | Zero backend ML compute per mobile scan, SQLAlchemy DB portability, plug-and-play country adapters. *Phase-2 roadmap:* Sentinel-2 imagery & Federated Learning. |
| **Presentation** | ![10%](https://img.shields.io/badge/10%25-64748B?style=flat-square) | Bilingual (`Kalpurush` Bengali + English) PWA, Bangla voice intake & neural TTS, **BARC FRG-2024** fertilizer dosage engine, QR Crop Passport PDF & [Docs Hub](docs/README.md). |

---

## 🌾 The Problem

1. **Language and literacy:** many farmers cannot type plant symptoms or read English menus. They describe problems by voice, in their own dialect.
2. **Guesswork spraying:** a wrong pesticide, the wrong dose, or spraying just before rain wastes money and pollutes canals.
3. **Disease names without action:** generic plant apps give a textbook name, but not what to buy in a Bangladeshi shop, how much to mix, or how many days to wait before harvest.
4. **Unfair prices:** without market information, farmers sell to local traders (*foria / aratdar*) at whatever price is offered.

**Onkur (অঙ্কুর, "new sprout")** answers all four in Bangla, on a basic smartphone, even with a weak connection.

---

## 🚜 How a Farmer Uses Onkur

```mermaid
flowchart LR
    W["🔔 Early warning<br/>weather favours a disease"] --> A
    A["📷 Photo of the sick plant<br/>or 🎤 describe it by voice"] --> B["🧠 Onkur names the disease<br/>(own model + vision check)"]
    B --> C["💊 What to spray<br/>DAE-registered brand, dose, PHI, price"]
    C --> D["🌦️ When to spray<br/>rain & wind check for the field"]
    D --> E["💰 Selling the harvest<br/>is the trader's price fair?"]
```

1. **Get warned early:** when the forecast for the field favours a disease (now potato late blight), the phone gets a notification in Bangla, with what to do before it spreads.
2. **Diagnose:** choose the crop and plant part, upload a photo (or speak). Onkur's own model names the disease with its confidence and the damaged area.
3. **Treat:** organic and chemical treatment, with DAE-registered brands, dose per litre, pre-harvest interval (PHI) and today's shop price.
4. **Time the spray:** a field-level forecast says whether rain or wind will wash the spray away.
5. **Sell fairly:** type the price a trader offers; Onkur compares it with the latest government market price.
6. **Prove it:** a QR-coded Digital Crop Passport (PDF) records the diagnosis for loans, insurance or buyers.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Phone["📱 Farmer's phone (React 19 + Vite)"]
        UI["Bangla / English UI"]
        Mic["Voice input (Web Speech API)"]
        Cam["Camera / photo upload"]
        Offline["Offline diagnosis<br/>onnxruntime-web + service worker"]
        Passport["QR Crop Passport (html2pdf.js)"]
    end

    subgraph Server["⚙️ Backend (FastAPI on Render)"]
        subgraph Diagnosis["Disease diagnosis"]
            Leaf["ONKUR leaf model<br/>EfficientNet-B0 · ONNX"]
            Organ["ONKUR fruit / stem / tuber model<br/>EfficientNet-B0 · ONNX"]
            Vision["Groq vision check<br/>(qwen3.8-27b, low-confidence cases)"]
            CV["OpenCV lesion area %"]
            Rx["Treatment: DAE-registered pesticides,<br/>dose, PHI, organic options"]
        end
        subgraph Voice["Voice & chat"]
            Whisper["Groq Whisper (Bangla speech)"]
            LLM["Groq LLM (gpt-oss-120b)<br/>with date, season & field weather"]
            TTS["Bangla voice (edge-tts)"]
        end
        subgraph Field["Field & market"]
            Weather["Open-Meteo / MET Norway forecast +<br/>NASA POWER satellite solar & soil"]
            Alerts["Disease early warning<br/>(late blight: Hutton Criteria)"]
            GBIF["GBIF biodiversity registry<br/>(pathogen occurrence check)"]
            TCB["TCB daily prices<br/>(Excel + scanned-PDF reader)"]
            Anomaly["Price check<br/>Isolation Forest + z-score"]
            Medicine["Medicine shop prices<br/>(daily) + farmer reports"]
        end
        DB[("SQLite: passports,<br/>alert subscriptions")]
    end

    Cron["⏰ GitHub Actions<br/>alert check 5× a day"]

    Cam --> Leaf & Organ
    Leaf & Organ --> Vision --> Rx
    Cam --> CV --> Rx
    Rx --> Medicine
    Mic --> Whisper --> LLM --> TTS --> UI
    Weather --> Rx
    Weather --> Alerts
    Rx --> GBIF --> UI
    Cron --> Alerts
    Alerts -->|web push| UI
    TCB --> Anomaly
    Rx & Anomaly & Weather --> UI
    UI --> Passport --> DB
    Cam -. "no internet" .-> Offline
```

---

## 🔬 Features

### 1. Crop Disease Diagnosis with Our Own Models

`backend/services/leaf_model.py` · full details in the **[Model card](docs/MODEL_CARD.md)**

* **Two image classifiers trained by us** (EfficientNet-B0, exported to ONNX, run on a normal CPU with no paid API):

  | Model | Covers | Training photos | Held-out test accuracy |
  |---|---|---:|---|
  | 🌿 **Leaf model** | 29 crops, 114 diseases & pests (143 classes) | 67,396 | ![90.5%](https://img.shields.io/badge/90.5%25_Accuracy-16A34A?style=flat-square) (9,876 photos) |
  | 🍅 **Fruit, stem & tuber model** | potato tuber, tomato / brinjal / guava fruit, rice stem: 22 problems (27 classes) | 20,949 | ![93.7%](https://img.shields.io/badge/93.7%25_Accuracy-0D9488?style=flat-square) (3,266 photos) |

* The farmer picks the crop, so only that crop's diseases can win and every scan gets one clear answer. The plant part picks the model (*Auto-Detect* runs both).
* When the model is not confident, a vision model (Groq) looks at the photo too and chooses among that crop's diseases, or rejects them all.
* Field photos from a source never used in training (PlantDoc): **66%**, up from 36% before we added field photos to training.
* Near-duplicate photos (the same leaf rotated or flipped) are grouped before splitting, so the test set has no copies of training photos.
* OpenCV measures the damaged leaf area (**Healthy, Mild < 15%, Moderate < 30%, Severe < 50%, Critical**).
* **GBIF Biodiversity Verification** (`backend/services/external_science.py`): For diagnosed pathogens (e.g. *Alternaria solani*, *Phytophthora infestans*), Onkur queries the **Global Biodiversity Information Facility (GBIF API)** to surface verified Bangladesh and global occurrence counts with a direct taxonomy link.

<details><summary>Accuracy per crop, leaf model (held-out test split)</summary>

| Crop | Accuracy | Tier | Test photos |
|---|---|---:|---:|
| Mango | **100.0%** | 🟢 Excellent | 546 |
| Mung bean | **100.0%** | 🟢 Excellent | 10 |
| Potato | **100.0%** | 🟢 Excellent | 582 |
| Wheat | **100.0%** | 🟢 Excellent | 224 |
| Radish | **99.6%** | 🟢 Excellent | 243 |
| Cauliflower | **99.4%** | 🟢 Excellent | 169 |
| Lemon | **98.9%** | 🟢 Excellent | 715 |
| Pumpkin | **98.8%** | 🟢 Excellent | 170 |
| Banana | **98.5%** | 🟢 Excellent | 134 |
| Snake gourd | **98.4%** | 🟢 Excellent | 184 |
| Chilli | **98.0%** | 🟢 Excellent | 201 |
| Tea | **98.0%** | 🟢 Excellent | 736 |
| Bottle gourd | **97.9%** | 🟢 Excellent | 239 |
| Betel leaf | **97.0%** | 🟢 Excellent | 236 |
| Sesame | **96.2%** | 🟢 Excellent | 26 |
| Jackfruit | **95.3%** | 🟢 Excellent | 445 |
| Cucumber | **93.8%** | 🟢 Excellent | 276 |
| Rice | **93.8%** | 🟢 Excellent | 465 |
| Okra | **92.6%** | 🟢 Excellent | 458 |
| Ridge gourd | **90.1%** | 🟢 Excellent | 292 |
| Guava | **87.7%** | 🟡 Strong | 65 |
| Papaya | **85.3%** | 🟡 Strong | 482 |
| Lentil | **84.0%** | 🟡 Strong | 798 |
| Jute | **83.6%** | 🟡 Strong | 122 |
| Bitter gourd | **81.5%** | 🟡 Strong | 648 |
| Maize | **78.2%** | 🟠 Vision Check <90% | 133 |
| Cabbage | **77.0%** | 🟠 Vision Check <90% | 296 |
| Tomato | **70.8%** | 🟠 Vision Check <90% | 496 |
| Brinjal | **64.3%** | 🟠 Vision Check <90% | 485 |

For the crops at the bottom of this list the app asks the vision model to double-check below 90% confidence (60% for the rest).

</details>

<details><summary>Accuracy per crop, fruit / stem / tuber model</summary>

| Crop (part) | Accuracy | Test photos | Problems |
|---|---|---|---|
| Rice (stem) | 99.3% | 145 | Rice Stem Rot |
| Guava (fruit) | 99.2% | 480 | Anthracnose, Fruit Fly |
| Potato (tuber) | 92.7% | 2,189 | Blackleg, Black Scurf, Brown Rot, Blackspot Bruising, Common Scab, Dry Rot, Pink Rot, Soft Rot |
| Tomato (fruit) | 92.2% | 192 | Anthracnose, Blossom End Rot, Fruit Borer, Fruit Cracking, Late Blight, Fruit Mould / Rot, Target Spot |
| Brinjal (fruit) | 89.6% | 260 | Shoot and Fruit Borer, Fruit Cracking, Phomopsis Blight, Fruit Wet Rot |

</details>

### 2. Treatment a Farmer Can Actually Buy

`backend/services/vision_engine.py` · `backend/services/medicine_prices.py`

* Medicines come from the DAE Plant Protection Wing's **List of Registered Agricultural Pesticides**. A brand registered for exactly that crop and pest is shown with its registration number; otherwise the active ingredient is shown with a note to check the label ([leaf](docs/leaf_class_medicines.md), [fruit / stem](docs/organ_class_medicines.md)).
* Every chemical comes with its dose per litre, **pre-harvest interval (PHI)** and an organic alternative.
* Problems a spray cannot cure (tuber rots, scab, bruising, fruit cracking) get care advice and **no chemical**.
* **Live medicine prices:** checked once a day from an online agri shop (krishigor.com), plus "how much did you pay?" reports from farmers (median of the last 30 days). Every price shows its source and date.

### 3. Voice-First Bangla Intake & AI Chat

`backend/services/nlp_intake.py`

* Farmers speak in Bangla (browser speech recognition, or Groq Whisper for recorded audio). The LLM pulls out the crop, symptoms, affected part and timing.
* Everyday farming words (*আলুর মড়ক, ধানের ব্লাস্ট, পাতা কুঁকড়ানো, লেদা পোকা*) are understood without typing.
* The AI chat answers farming questions in Bangla, in short answers with headings and bullet points that are easy to read on a phone.
* Each answer knows **today's date, the season and the field's real forecast**, and is told not to invent weather, doses or mixing ratios: when unsure it says to follow the product label or ask the local Sub-Assistant Agriculture Officer.
* **Safe Symptom Triage (Zero Chemical Guesswork):** When a farmer enters a brief, unconfirmed visual symptom (such as `"alu patai daag"` / *"spots on potato leaf"*), backend triage withholds chemical brand/dosage guessing, explains possible causes safely, and displays a **1-click Crop Scanner button** plus tap-to-clarify symptom chips directly under the reply.
* **Listen** reads the answer aloud in a natural Bangla voice (Microsoft's neural voice through `edge-tts`). Long answers are split into sentences, so the voice starts in about a second.

### 4. Weather-Gated Spray Window, NASA POWER & Multi-Crop Early Warning

`backend/services/weather_service.py` · `backend/services/external_science.py`

* Hourly forecast for the farmer's field from the **Open-Meteo API** (rain chance, humidity, temperature, wind), enriched with **NASA POWER Satellite Agro-Climate Telemetry** (surface solar irradiance `MJ/m²/day`, topsoil wetness `%`, and 2m temperature) for leaf-drying and fungal stress assessment. If Open-Meteo does not answer, the forecast comes from **MET Norway** (the free source behind yr.no) instead, and if neither answers the app says so rather than showing made-up numbers.
* Warns against spraying when **rain chance ≥ 40%** in the coming hours or **wind > 15 km/h** (spray drift), and suggests a better time.

**Multi-crop epidemiological early warning** (`backend/services/disease_alerts.py`, `backend/routes/alert_routes.py`)

* Evaluates field-level outbreak risk across **three priority Bangladeshi fungal threats**:
  1. **Potato Late Blight** (*Phytophthora infestans*) — **UK AHDB Hutton Criteria**: two consecutive days with lowest temp ≥ 10°C and ≥ 6 hours at ≥ 90% RH (Nov–Feb).
  2. **Rice Blast** (*Magnaporthe oryzae*) — Daily mean temp 17.5–28.5°C and ≥ 8 hours at ≥ 85% RH.
  3. **Potato & Tomato Early Blight** (*Alternaria solani*) — Warm-humid cycles (daily max 20–33°C and ≥ 7 hours at ≥ 80% RH).
* Surfaces the highest active threat first with live multi-crop status pills, voice playback, and daily **RFC 8030 Web Push notifications** checked 5×/day via GitHub Actions (capped at once/day per phone and silenced 9 PM–7 AM).

### 5. Fair Price Check, Updated Every Day

`backend/services/anomaly_detector.py` · `backend/services/market_prices.py` · `backend/services/tcb_ocr.py`

* The farmer types the price a trader offers. An **Isolation Forest** and a **z-score** over the crop's recent prices flag an unusually low offer and show how much lower it is.
* **Prices update themselves.** Once a day the server reads the newest report from the Trading Corporation of Bangladesh ([TCB](https://tcb.gov.bd/pages/daily-rmps)), Dhaka's official daily retail and wholesale prices. The page shows the report date ("Last updated: 10 Dec 2026 (TCB)") and a link to the source.
* Potato, onion, green chilli, brinjal, rice and atta come from TCB. Onion wholesale is TCB's own; other wholesale benchmarks are estimated from the retail price (marked `*`). Crops TCB does not list keep hand-checked prices with their date.

<details><summary>How we read TCB's scanned PDF reports</summary>

TCB publishes an Excel file about once a week; on other days the report is a **scanned PDF**, a photo of the printed table with no text inside. A general-purpose vision model (we tried Groq's) confused the Bengali digits ১, ২ and ৯, so we built a small reader for TCB's fixed template instead:

1. take the page images out of the PDF and straighten them;
2. find the table's ruling lines and cells with OpenCV;
3. recognise our rows by comparing each row's name with a stored picture of that name;
4. read each Bengali digit by matching it against stored pictures of the ten digits, cut from a report whose values were checked by hand.

Anything uncertain is dropped, never guessed: a digit that matches no stored digit closely, two copies of a row on the page that disagree, or a price more than double or less than half the last known one. Such an item falls back to the newest older report that could be read. On the 7–10 Dec 2026 reports every value read matches the printed table (`tests/tcb_ocr/build_templates.py --check`).

`tcb.gov.bd` does not send its intermediate TLS certificate, so the public Sectigo intermediate is bundled in `backend/data/certs/`; certificate checking stays on.

</details>

### 6. Fertilizer Calculator & Digital Crop Passport

`frontend/src/components/FertilizerCalculator.jsx` · `frontend/src/components/CropPassport.jsx`

* **Fertilizer calculator:** urea, TSP, MOP and zinc sulphate ranges calculated from **BARC FRG-2024**, **BARI** and **BRRI** crop & soil guidelines for the plot size (decimals/bigha/acre), with split-application schedules and clear reminders to follow local soil tests or the SAAO.
* **Digital Crop Passport:** a one-page PDF made in the browser, with a QR code recording the crop, diagnosis, severity, location and date, for micro-loans, crop insurance or buyers.

### 7. Offline Diagnosis on the Phone

`frontend/src/services/offlineScan.js` · `frontend/public/sw.js`

* After the site has been opened once with internet, a scan works **with no connection at all**, and displays a clear **online-verification advisory** at the top of the scanner whenever offline so farmers re-check critical chemical choices once connected.
* When mobile PWAs return online with stale `navigator.onLine=false`, Onkur verifies live connectivity via `/api/health` before falling back, preventing false offline lockouts.

* A service worker keeps the app, both models and every result card on the phone.
* Both classifiers run in the browser with onnxruntime-web (WebAssembly), at about **80 ms per photo**. On 60 test photos the phone gave the same answer as the server in 59.
* The result cards (medicines, doses, care advice) are built by the server's own code, so an offline answer tells the farmer exactly what an online one would.
* If the server cannot be reached (no signal, server asleep), the app switches to the phone automatically. When the phone's model is unsure, it shows the closest matches instead of recommending a chemical.

---

## 📚 Datasets & Credits

Thank you to the researchers who published these datasets openly.

<details><summary><b>Leaf model: 18 datasets, 67,396 photos</b></summary>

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

</details>

<details><summary><b>Fruit, stem & tuber model: 8 datasets, 20,949 photos</b></summary>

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

</details>

**Other sources:** pesticide registrations from the Department of Agricultural Extension (DAE), Plant Protection Wing, *List of Registered Agricultural Pesticides*; market prices from the Trading Corporation of Bangladesh (TCB); weather forecasts from Open-Meteo and MET Norway (`api.met.no`, CC BY 4.0); satellite solar irradiance & topsoil wetness from **NASA POWER API** (`power.larc.nasa.gov`); global & regional pathogen occurrence records from **GBIF** (`api.gbif.org`). MangoLeafBD is licensed CC BY-NC (non-commercial); Onkur is free and non-commercial.

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| 🎨 **Frontend** | `React 19`, `Vite 8`, `Lucide icons`, `html2pdf.js`, `onnxruntime-web`, service worker (offline + notifications), installable web app |
| ⚙️ **Backend** | `FastAPI`, `Pydantic v2`, `SQLAlchemy + SQLite`, `pywebpush` (notifications), `edge-tts` (Bangla voice) |
| 🧠 **Own AI models** | `EfficientNet-B0` (`timm`, `PyTorch`) → `ONNX`, ONNX Runtime on CPU |
| ⚡ **Hosted AI (Groq)** | `openai/gpt-oss-120b` (LLM), `qwen/qwen3.8-27b` (vision check), `Whisper` (Bangla speech) |
| 👁️ **Computer vision** | `OpenCV` (lesion area, TCB table reader), `scikit-learn` (Isolation Forest) |
| 🛰️ **Science & Data** | `Open-Meteo`, `MET Norway` & **`NASA POWER API`** (weather, solar & soil telemetry), **`GBIF API`** (pathogen registry), `TCB` (market prices), `DAE` pesticide list, `krishigor.com` (medicine prices), `BARI / BRRI` (fertilizer rates) |
| ☁️ **Hosting** | ![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?style=flat-square&logo=vercel) ![Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=flat-square&logo=render) ![GitHub Actions](https://img.shields.io/badge/Automation-GitHub_Actions-2088FF?style=flat-square&logo=githubactions) |

---

## 📂 Project Structure

```text
agro-ai/
├── backend/                         # FastAPI backend
│   ├── main.py                      # App entry point, routers, daily price refresh
│   ├── config.py                    # API keys, model names, paths
│   ├── data/                        # Disease database, DAE pesticide list, prices, OCR templates
│   ├── models/                      # onkur_leaf.onnx, onkur_organ.onnx + labels
│   ├── routes/                      # intake, vision, weather, alerts, market, passport, medicine prices
│   └── services/
│       ├── leaf_model.py            # Runs the two ONKUR disease models (ONNX)
│       ├── vision_engine.py         # Diagnosis pipeline: models, vision check, lesion %, treatment
│       ├── nlp_intake.py            # Bangla voice / text intake and AI chat
│       ├── weather_service.py       # Open-Meteo / MET Norway forecast and spray safety window
│       ├── external_science.py      # NASA POWER satellite agro-climate & GBIF occurrence lookup
│       ├── disease_alerts.py        # Disease early warning (potato late blight)
│       ├── audio_tts.py             # Natural Bangla voice (edge-tts)
│       ├── anomaly_detector.py      # Fair price check (Isolation Forest + z-score)
│       ├── market_prices.py         # Daily crop prices from TCB
│       ├── tcb_ocr.py               # Reader for TCB's scanned PDF tables
│       └── medicine_prices.py       # Daily medicine shop prices + farmer reports
├── frontend/                        # React 19 + Vite app
│   ├── public/                      # sw.js (offline + notifications), manifest, offline/ (browser models), samples/
│   └── src/
│       ├── App.jsx                  # Tabs and navigation
│       ├── services/                # api.js (backend calls), offlineScan.js (on-phone diagnosis),
│       │                            # alerts.js (notifications), speech.js (Listen)
│       └── components/              # LeafScanner, PriceChecker, AdvisoryPanel, DiseaseAlert, AIChatPrompt,
│                                    # VoiceIntake, FertilizerCalculator, CropPassport, ModelAccuracy ...
├── .github/workflows/               # keep-awake, disease-alerts, refresh-prices (daily TCB OCR)
├── docs/                            # Documentation hub (README), model card, medicine tables, screenshots
├── tests/                           # Model training & evaluation, TCB reader check
└── requirements.txt                 # Python dependencies
```

---

## 🚀 Run It Locally

**Needs:** Python 3.10+, Node.js 18+, and a free [Groq API key](https://console.groq.com/keys).

```bash
git clone https://github.com/sabrinamaimon/agro-ai.git
cd agro-ai
```

**Backend**

```bash
python3 -m venv venv
source venv/bin/activate           # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # then put your GROQ_API_KEY in .env
uvicorn backend.main:app --reload --port 8000
```

Live API docs: [`https://agro-ai-backend-5uto.onrender.com/docs`](https://agro-ai-backend-5uto.onrender.com/docs) · Local: `http://localhost:8000/docs` · Full Index: [`docs/README.md`](docs/README.md)

**Frontend** (in a second terminal)

```bash
cd frontend
npm install
VITE_API_BASE_URL=http://localhost:8000 npm run dev
```

Open `http://localhost:5173` in Chrome (best support for Bangla voice input).

<details><summary>Environment variables</summary>

| Variable | Default | What it does |
|---|---|---|
| `GROQ_API_KEY` | (none) | Groq key for the LLM, vision check and Whisper |
| `GROQ_LLM_MODEL` | `openai/gpt-oss-120b` | Text model for chat, intake and explanations |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` | Double-checks low-confidence photos; empty turns it off |
| `GROQ_WHISPER_MODEL` | `whisper-large-v3-turbo` | Bangla speech to text |
| `DATABASE_URL` | `sqlite:///backend/agro_ai.db` | Database for crop passports and alert subscriptions |
| `DISABLE_PRICE_REFRESH` | (unset) | `1` turns off the daily medicine and crop price refresh |
| `VITE_API_BASE_URL` | the Render backend | Frontend: which backend to call |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | (none) | Key pair for disease alert notifications; without them alerts show in the app only. Make a pair with `venv/bin/python -m backend.make_push_keys` |

</details>

<details><summary>API endpoints</summary>

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/diagnose-vision` | Diagnose a crop photo |
| GET | `/api/leaf-model` | Model accuracy and dataset credits |
| POST | `/api/intake-voice` | Bangla voice / text symptom intake |
| POST | `/api/agro-chat` | AI farming chat |
| GET | `/api/weather-advisory` | Forecast and spray safety window |
| POST | `/api/agronomic-reasoning` | Field advice from weather and crop |
| GET | `/api/market-benchmarks` | Latest market prices with source and date |
| POST | `/api/price-anomaly` | Check a trader's offered price |
| GET | `/api/medicine-prices`, `/api/medicine-prices/{brand}` | Medicine shop prices |
| POST | `/api/medicine-prices/report` | Farmer reports a price paid |
| POST | `/api/generate-passport` | Create a Digital Crop Passport |
| POST | `/api/speak` | Bangla text to speech (MP3, for Listen) |
| GET | `/api/alerts` | Disease risk for a field from its forecast |
| POST | `/api/alerts/subscribe`, `/api/alerts/unsubscribe` | Turn phone notifications on or off |
| POST | `/api/alerts/test` | Send this phone its current alert now (marked as a test) |
| POST | `/api/alerts/run` | Check all subscribed fields and notify (run by GitHub Actions) |
| POST | `/api/tts` | Bangla text to speech (older, returns a file link) |
| POST | `/api/market-benchmarks/refresh` | Fetch & OCR latest TCB price reports on demand |

</details>

<details><summary>Reproduce the model numbers</summary>

Training and evaluation scripts are in `tests/cv_eval/`; the exact commands are in the [Model card](docs/MODEL_CARD.md). The TCB reader can be re-checked with:

```bash
venv/bin/python tests/tcb_ocr/build_templates.py --check
```

</details>

---

## 💼 Sustainability & Global Business Model

**Core Principle — Free Forever for Farmers:** No farmer pays a fee, sees advertisements, or has personal data sold. Removing paywalls eliminates adoption friction for smallholder farmers and Sub-Assistant Agriculture Officers (SAAOs).

### 1. Why Onkur Has SaaS-Grade Unit Economics (Hybrid Edge-AI vs. Cloud-Only AI)

> [!IMPORTANT]
> **Why Onkur Wins on Unit Economics:** Because both `EfficientNet-B0` ONNX models require **zero GPU servers**—running **on-device in the browser via WebAssembly** offline and on **lightweight CPU-only ONNX + OpenCV** online (calling cloud AI only for uncertain tie-breaks/RAG)—serving costs stay at **~৳3.0–৳3.5 (~$0.03) / farmer / month**, enabling **~66–90% projected institutional gross margins** while keeping access **৳0 / free forever** for farmers.
A typical agri-chatbot that sends every photo and voice query to heavyweight commercial vision APIs (e.g., frontier cloud VLMs) burns **~৳12–৳25+ ($0.10–$0.20) per active farmer/month** and stops working offline. Onkur reverses that cost curve by running **`EfficientNet-B0` ONNX inference on CPU/WASM (`৳0` GPU cost)**—on the farmer's browser offline and lightweight CPU workers online—and calling cloud VLM (`qwen3.8-27b`) only when confidence is below threshold:

| Architecture / Serving Tier *(4 scans + 4 chats/mo)* | Monthly Cost / Farmer | 10,000 Farmers / Mo | Gross Margin @ ৳35 ($0.29) B2G Seat |
|---|---|---|---|
| 🟢 **Onkur Hybrid Edge-ONNX + Groq** *(Current Stack)* | **~৳3.0–৳3.5** ($0.03) | ~৳29,850 | ![~90% Gross Margin](https://img.shields.io/badge/~90%25_Gross_Margin-10B981?style=flat-square) |
| 🔵 **Enterprise SLA Cloud Fallback** *(Non-Groq Commercial Vision/LLM)* | ~৳9.0–৳12.0 ($0.08–$0.10) | ~৳1,05,000 | ![~66-74% Margin](https://img.shields.io/badge/66--74%25_Gross_Margin-0284C7?style=flat-square) |
| 🔴 Cloud-Only Frontier Vision API *(Competitor Baseline)* | ~৳18.0–৳25.0+ ($0.15–$0.21) | ~৳2,15,000+ | ![High COGS](https://img.shields.io/badge/Compressed_Margin_%C2%B7_No_Offline-DC2626?style=flat-square) |

<details><summary>Detailed cost breakdown for Onkur's hybrid stack</summary>

| Cost Component | Cost per Unit | Monthly Cost (1,000 Farmers) | Monthly Cost (10,000 Farmers) |
|---|---|---|---|
| 📱 On-device leaf/fruit scan (ONNX WASM + OpenCV) | ![৳0](https://img.shields.io/badge/%E0%A7%B30.00_GPU-10B981?style=flat-square) | **৳0** | **৳0** |
| 👁️ Fallback Qwen Vision (`qwen3.8-27b` on low-confidence) | **~৳0.45** / triggered scan | ~৳1,800 | ~৳18,000 |
| 💬 Voice / Bangla AI Chat (Groq Whisper + `gpt-oss-120b` + Edge-TTS) | **~৳0.22** / query | ~৳880 | ~৳8,800 |
| ☁️ Cloud hosting (Render + Vercel + Open-Meteo / MET Norway) | Shared server overhead | ~৳850 | ~৳3,050 |
| **Total Operating Cost** | — | **~৳3,530 (৳3.5 / farmer)** | **~৳29,850 (৳3.0 / farmer)** |

</details>

### 2. Projected Institutional Revenue & Profitability Pathways (B2G / B2B2C)
Because institutional buyers (agricultural agencies, NGOs, MFIs, insurers) pay per cohort or verification event while farmers use the app free:

| Revenue Stream | Buyer | Projected Pricing | Value Delivered |
|---|---|---|---|
| 🌱 **Regional Extension & Outbreak License** | NGOs, DAE Projects, Agri-Enterprises | ![৳35/mo](https://img.shields.io/badge/%E0%A7%B335_%2F_Farmer_%2F_Mo-059669?style=flat-square) *($0.29 USD)* | Union-level multi-crop alerts, SAAO triage analytics, Bengali crop advisory |
| 📄 **Crop Passport Verification API** | MFIs, Agri-Banks, Crop Insurers | ![৳15/passport](https://img.shields.io/badge/%E0%A7%B315_%2F_Passport-2563EB?style=flat-square) | HMAC-SHA256 signed QR inspection record (`GET /api/verify-passport/{id}`), spray/PHI compliance, loss-risk data for underwriting |
| 🌍 **Cross-Border White-Label SaaS** | Regional Ministries / Co-ops | ![$1.5k-$3k/mo](https://img.shields.io/badge/%241.5k--%243k_%2F_Region_%2F_Mo-7C3AED?style=flat-square) | Localized language voice, national registered pesticide table & market scraper |

* **Projected Profitability Benchmark:** Sponsoring a cohort of **50,000 smallholder farmers** at ৳35/farmer/month yields **৳17.5 lakh (~$14,500 USD) MRR** against ~৳1.5–৳5.5 lakh total serving cost (across both Groq and commercial enterprise LLM SLAs), leaving **>70–90% gross margin** to fund local agronomy validation and platform expansion.
* **Market Scale & GTM Fit:** Bangladesh alone has **1.65 crore+ (16.5M+) farm households** supported by ~14,000+ field extension officers (SAAOs), starting with high-value winter crops (potato, tomato, rice) in Bogura, Rangpur, and Rajshahi belts.
* **Strict Anti-Bias Trust Rule:** Zero paid pesticide placements—agrochemical companies cannot pay to rank or alter treatment recommendations.
* **Clean Commercial IP Separation:** The open public demo includes `MangoLeafBD` (`CC BY-NC 3.0`) strictly non-commercially. For commercial deployments, weights retrain cleanly from the **17 leaf + 7 fruit/stem `CC BY 4.0` datasets** only (`tests/cv_eval/train/`).

### 3. Field Validation Protocol & Measurable Pilot KPIs
Following technical verification on **13,142 held-out field photos** across 26 open datasets and live production API checks, our pre-rollout field pilot with rural smallholder growers and Sub-Assistant Agriculture Officers (SAAOs) is structured around four measurable evaluation metrics:
* **Zero-Typing Accessibility:** First-pass task completion rate for non-technical growers using Bengali/Banglish voice intake and edge-TTS audio playback without assistance.
* **Offline Field Reliability:** On-device WebAssembly ONNX latency and successful diagnosis rate in low/zero-connectivity rural plots compared against online Qwen Vision verification.
* **Spray & Chemical Savings:** Number of unnecessary or rain-washed chemical sprays avoided via the 6-hour Spray Safety Window and DAE-verified organic/PHI guidance.
* **Fair-Price Transparency:** Frequency of middleman price undercuts flagged against daily TCB OCR benchmarks during harvest sales.

### 4. Cross-Border Global Readiness
Agriculture across South Asia, Southeast Asia, and East Africa shares identical smallholder bottlenecks (low literacy, climate volatility, pesticide overuse, middleman price cuts). Onkur is **config-driven and cross-border ready**:
* **Global Weather & Alert Core:** `Open-Meteo`, `MET Norway`, and UK **Hutton Criteria** already operate at any global GPS coordinate.
* **Plug-and-Play Localization:** Deploying Onkur in **West Bengal / India, Nepal, Myanmar, Vietnam, or Kenya** requires swapping only three decoupled data files/adapters: (1) local language & Edge-TTS voice code, (2) national registered pesticide JSON, and (3) local wholesale price scraper.

---

## 🌍 Scalability, Standards & NRB Collaboration

### Technical & Operational Scalability
* **Zero GPU Bottleneck at Scale:** Float16 ONNX models (`8.4 MB` leaf, `8.1 MB` organ) run directly on the farmer's phone via `onnxruntime-web` offline and on lightweight CPU-only ONNX workers online (**`৳0` GPU server cost**), allowing online pre-screening to shift effortlessly to browser WASM at scale without provisioning GPUs.
* **Stateless Cloud Deployment:** Frontend served globally over Vercel Edge CDN with Service Worker offline caching; FastAPI backend uses SQLAlchemy ORM so switching from SQLite (`agro_ai.db`) to managed PostgreSQL requires changing only `DATABASE_URL`.
* **Automated Resilience:** `.github/workflows/` keep-awake pings, 5x-daily disease alert dispatches, daily TCB market price OCR sync (`refresh-prices.yml`), and automatic Open-Meteo → MET Norway weather failover keep reliability high even on low-cost infrastructure.

### Alignment with International Standards
* **ONNX (Open Neural Network Exchange):** Cross-platform open inference format running identically on CPU servers and mobile WebAssembly.
* **UK AHDB Hutton Criteria:** Globally peer-reviewed epidemiological threshold for *Phytophthora infestans* late blight forecasting.
* **WHO Hazard Classification & PHI Compliance:** Excludes Class Ia/Ib hazardous molecules and binds every registered chemical to mandatory Pre-Harvest Intervals.
* **WMO Weather Codes & RFC 8030 Web Push (VAPID):** International meteorological formatting and encrypted W3C-standard push notifications.
* **Open Science & Leak-Free Evaluation:** Reproducible cosine-similarity deduplication (`≥ 0.91`) and documented limitations in [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

### NRB (Non-Resident Bangladeshi) & Global Builder Collaboration
Onkur is intentionally structured so **NRB AI researchers, diaspora agronomists, NGO engineers, and international builders** can collaborate directly via GitHub:
* **Improve Low-Resource Crop Classes:** Use our documented [`leaf_model_report.json`](backend/data/leaf_model_report.json) and `tests/cv_eval/train/` pipeline to contribute verified field samples and raise weaker classes (e.g., Brinjal `64.3%`, Tomato `70.8%`).
* **Modular Crop & Dialect Extensions:** Add regional Bengali dialect dictionaries (`backend/services/nlp_intake.py`), country-specific DAE pesticide JSONs, or MFI/insurance webhook integrations without touching the core CV or frontend engine.
* **Grounded in Bangladeshi & Global Open Research:** Built directly on open datasets from researchers across Daffodil International University, IUB, EWU, DU, CUET, HSTU, AIUB, Netrokona University, and IIT Gandhinagar.

---

## 🛡️ Responsible AI & Safety

* **Only registered pesticides:** chemical advice comes from the DAE list of registered pesticides, always with the dose, the pre-harvest interval and an organic alternative.
* **Careful with chemicals:** low-confidence results are double-checked by a vision model; whenever neither ONNX nor the vision check can confirm (both offline and online), Onkur returns closest matches and care guidance only (`careOnly`) with zero chemical spray prescriptions.
* **Rain-aware spraying:** the spray window helps keep chemicals from being washed into canals and rivers by rain.
* **Grounded chat:** the AI chat gets the real date, season and forecast, and is told not to make up weather, doses or mixing ratios.
* **Calm alerts:** a phone hears about a disease risk at most once a day and never at night (9 pm to 7 am); every alert says what to do, not just that there is a risk.
* **Honest prices:** every market and medicine price shows where it came from and when it was checked.
* **Privacy:** no sign-up or account. The field location is kept in the farmer's own browser; it is used for the weather forecast and, if the farmer makes a Crop Passport, printed on it. Only a farmer who turns on alerts has the field's location and the phone's notification address stored on the server, and turning alerts off deletes them.

---

## 👥 Team Gray Metrics

| Member | Focus Badge | Role |
|---|---|---|
| **Sabrina Maimon Mihiya** | ![Team Lead](https://img.shields.io/badge/Team_Lead_%26_Architecture-10B981?style=flat-square) | Product Architect & Frontend Engineer |
| **Md. Shifat Reza** | ![AI & Full-Stack](https://img.shields.io/badge/AI_Systems_%26_Full--Stack-0284C7?style=flat-square) | Computer Vision, LLM Pipelines & Full-Stack Engineer |
| **Muntakim Fuad Mahi** | ![Agronomy](https://img.shields.io/badge/Agronomic_Research-D97706?style=flat-square) | Agronomic Logic & DAE Dataset Research |
| **Sadia Binte Alam** | ![UI/UX](https://img.shields.io/badge/UI%2FUX_%26_Design-7C3AED?style=flat-square) | UI/UX Architecture & Product Design |

---

<div align="center">

📄 Open source under the [MIT License](LICENSE) · Built with ❤️ for the farmers of Bangladesh

</div>
