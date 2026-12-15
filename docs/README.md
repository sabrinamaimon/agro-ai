# 📚 Onkur (অঙ্কুর) — Technical Documentation & API Hub

[![Live Web App](https://img.shields.io/badge/Live%20Web%20App-agro--ai--sooty.vercel.app-10b981?style=for-the-badge&logo=vercel)](https://agro-ai-sooty.vercel.app)
[![Interactive API Docs](https://img.shields.io/badge/FastAPI%20Swagger-%2Fdocs-009688?style=for-the-badge&logo=fastapi)](https://agro-ai-backend-5uto.onrender.com/docs)
[![Video Demo](https://img.shields.io/badge/Video%20Demo-YouTube-FF0000?style=for-the-badge&logo=youtube)](https://youtu.be/2sl0mWZPtYY)
[![API Health](https://img.shields.io/badge/API%20Status-%2Fapi%2Fhealth-16a34a?style=for-the-badge)](https://agro-ai-backend-5uto.onrender.com/api/health)
[![Main README](https://img.shields.io/badge/Repository-README.md-1f2937?style=for-the-badge&logo=github)](../README.md)

Official documentation index for **Onkur (অঙ্কুর)** — built by **Team Gray Metrics** for the *International AI Builders Congress: Idea to Unicorn* (**Crop Guardian** track).

---

## 🔗 Quick Links for Evaluators & Builders

| Resource | Purpose | URL |
|---|---|---|
| 🌐 **Live Application** | Production PWA (Vercel Edge CDN + Offline WASM ONNX) | [`https://agro-ai-sooty.vercel.app`](https://agro-ai-sooty.vercel.app) |
| 📖 **Live API Docs (`/docs`)** | Interactive FastAPI Swagger / OpenAPI 3 specification | [`https://agro-ai-backend-5uto.onrender.com/docs`](https://agro-ai-backend-5uto.onrender.com/docs) |
| 💚 **Backend Health Check** | Live service status & supported pipeline check | [`https://agro-ai-backend-5uto.onrender.com/api/health`](https://agro-ai-backend-5uto.onrender.com/api/health) |
| 🎬 **Video Demo** | Full ~3-min walkthrough & feature demo (YouTube) | [`https://youtu.be/2sl0mWZPtYY`](https://youtu.be/2sl0mWZPtYY) |
| 🏠 **Main Overview** | Full architecture, datasets, benchmarks & business model | [`../README.md`](../README.md) |

---

## 📑 Included Reference Documents

| Document | Description |
|---|---|
| [`MODEL_CARD.md`](MODEL_CARD.md) | Architecture, cosine-deduplication methodology (`≥ 0.91`), per-crop evaluation (`90.5%` Leaf / `93.7%` Organ), class counts (`114` leaf + `22` organ across `29` crops), and known limitations. |
| [`disease_targets.md`](disease_targets.md) | Epidemiological criteria and target pathogen reference (including Potato Late Blight Hutton Criteria, Rice Blast, and Early Blight). |
| [`leaf_class_medicines.md`](leaf_class_medicines.md) | DAE Bangladesh Plant Protection Wing registered pesticide & organic guidance mapping for leaf disease classes (with active ingredients & PHI). |
| [`organ_class_medicines.md`](organ_class_medicines.md) | DAE-verified pesticide & non-spray agronomic care mapping for fruit, stem, and tuber disease classes. |
| [`Onkur_Demo_Pitch_Script.pdf`](Onkur_Demo_Pitch_Script.pdf) | Structured pitch walkthrough reference. |

---

## 🔌 FastAPI Endpoint Directory (Live at [`/docs`](https://agro-ai-backend-5uto.onrender.com/docs))

All REST endpoints are exposed with interactive request/response schemas at [**`https://agro-ai-backend-5uto.onrender.com/docs`**](https://agro-ai-backend-5uto.onrender.com/docs):

| Router / Module | Method & Path | Summary |
|---|---|---|
| **System Health** (`backend/main.py`) | `GET /api/health` · `GET /` | Service health status, version, and active capabilities. |
| **Voice, NLP & Triage Chat** (`intake_routes.py`) | `POST /api/intake-voice` | Bengali/Banglish speech-to-intent intake (Groq Whisper + agricultural normalization). |
| | `POST /api/agro-chat` | Grounded agronomic chat with live weather context & responsible symptom triage. |
| **Computer Vision** (`vision_routes.py`) | `POST /api/diagnose-vision` | Dual-ONNX inference + OpenCV HSV lesion quantification + GBIF occurrence + DAE treatment lookup. |
| | `GET /api/leaf-model` | Serves ONNX model weights & metadata for offline client-side WebAssembly caching. |
| **Weather & Alerts** (`weather_routes.py`, `alert_routes.py`) | `GET /api/weather-advisory` | Open-Meteo / MET Norway hourly forecast, NASA POWER solar/moisture telemetry, and 6h spray safety window. |
| | `POST /api/agronomic-reasoning` | Field-calibrated agronomic guidance from weather & crop state. |
| | `GET /api/alerts` · `POST /api/alerts/run` | Multi-crop epidemiological risk engine (Potato Late Blight, Rice Blast, Early Blight). |
| | `GET /api/alerts/push-key` · `POST /api/alerts/subscribe` · `POST /api/alerts/unsubscribe` · `POST /api/alerts/test` | RFC 8030 VAPID Web Push notification management (with 9 PM–7 AM quiet hours). |
| **Market & Medicine Transparency** (`market_routes.py`, `medicine_price_routes.py`) | `POST /api/price-anomaly` | Isolation Forest + Z-score price anomaly check against daily TCB OCR benchmarks. |
| | `GET /api/market-benchmarks` · `POST /api/market-benchmarks/refresh` | Serves current crop benchmarks and triggers TCB PDF OCR refresh. |
| | `GET /api/medicine-prices` · `GET /api/medicine-prices/{brand}` · `POST /api/medicine-prices/report` | Registered agrochemical pack pricing and farmer price reporting. |
| **Voice Output & Crop Passport** (`passport_routes.py`) | `POST /api/tts` · `POST /api/speak` | Microsoft Neural Bengali voice synthesis (`edge-tts`) with sentence streaming. |
| | `POST /api/generate-passport` | Digital Crop Health Passport payload for PDF/QR generation. |

---

## 🎯 Crop Guardian Track & Judging Rubric Alignment

| Judging Criterion | Weight | Where It Is Implemented & Verified in Onkur |
|---|---|---|
| **Innovation** | 20% | Client-side WebAssembly ONNX crop pathology (`$0` GPU serving, ~80 ms/scan) + custom OpenCV Bengali digit OCR for scanned govt TCB PDFs + Anti-hallucination symptom triage. |
| **Technical Execution** | 20% | 2 custom ONNX models (`88,000+` curated images, `90.5%` / `93.7%` cosine-dedup held-out accuracy), NASA POWER + GBIF + Open-Meteo/MET Norway failover, automated GitHub Actions pipelines, FastAPI [`/docs`](https://agro-ai-backend-5uto.onrender.com/docs). |
| **Real-World Impact & Ethical AI** | 20% | DAE-registered pesticides + mandatory PHI + WHO Class Ia/Ib exclusion, formal offline online-verification advisory, non-chemical root/tuber guardrails, privacy-first local GPS storage. |
| **Business Model** | 20% | Cooperative SaaS (`৳35/farmer/mo`), Digital Crop Passport B2B API (`৳15/passport`), Regional SaaS (`$1.5k–$3k/mo`), zero-GPU unit economics yielding **~90% gross margin**. |
| **Scalability** | 10% | Stateless Vercel Edge + zero backend ML compute for mobile scans; SQLAlchemy DB portability; plug-and-play country adapters for South/SE Asia & East Africa. Phase-2 roadmap: Sentinel-2 + Federated Learning. |
| **Presentation** | 10% | Bilingual (`Kalpurush` Bengali + English) PWA, Bangla voice intake & TTS, BARC FRG-2024 evidence-based fertilizer ranges, verified screenshots & interactive docs. |

---

*Built with open science and verifiable safety for Bangladeshi farmers · Open source under [`MIT License`](../LICENSE).*
