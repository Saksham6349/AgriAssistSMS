# AgriAssist SMS — Farmer Support & Advisory Platform

AgriAssist SMS helps farmers and agricultural support teams manage farmer registrations, check soil/crop guidance, inspect leaf health photos, monitor local weather and mandi reference rates, and send concise **160-character SMS** and **voice alerts** across 10 Indian languages.

---

## Key Features

- **Clean Farmer-Focused Dashboard (`/dashboard`):** Manage farmer profiles, quick-launch farm services, view SMS counts, and register new farmers with a structured 3-step form.
- **Farmer Portal (`/farmer`):** Simple daily briefing card with voice playback (`बोलकर सुनें`), SMS dispatch, weather/mandi snapshots, and the 24×7 Kisan Call Centre helpline (`1800-180-1551`).
- **Crop & Fertilizer Guidance (`/crop-recommendation`):** Uses a `scikit-learn` Random Forest model trained on the Kaggle Crop Recommendation dataset (2,200 rows, 22 crops) and Kaggle Fertilizer Prediction dataset (99 rows, 7 fertilizers) served via FastAPI, with in-app fallback logic.
- **Crop Health Check (`/diagnosis`):** Uses **Google Gemini Vision** (`gemini-2.0-flash`) to inspect uploaded leaf photos. Returns an honest unavailable message if Gemini is not configured (no fabricated pesticide prescriptions).
- **Weather Forecast (`/weather`):** Live OpenWeatherMap forecasts with request timeouts (`AbortSignal.timeout(8000)`).
- **Mandi Prices (`/market-prices`):** Reference APMC commodity prices and 7-day trend forecasts (clearly labeled as synthetic benchmark data until wired to a live `data.gov.in` Agmarknet API key).
- **SMS & Voice Alerts (`/advisory`, `/history`):** 160-character Twilio GSM SMS and Twilio Programmable Voice IVR using safe `VoiceResponse` TwiML building, E.164 validation, and rate limiting.
- **10 Regional Languages:** English, Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati, Kannada, and Punjabi.

---

## Datasets & Verified Model Metrics

All models are trained locally on `scikit-learn 1.7.0` (`n_jobs=1` for Windows/Python 3.13 compatibility). See [`ml_service/DATASET_GUIDE.md`](ml_service/DATASET_GUIDE.md) for how to upgrade the smaller/synthetic datasets.

| Model | Dataset | Rows | Holdout Metric | Cross-Validation | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Crop Recommendation** | `ml_service/Crop_recommendation.csv` (Kaggle) | 2,200 (22 crops) | **99.55%** (Macro F1: 99.55%) | **99.59% ± 0.27%** (5-fold) | Real dataset |
| **Fertilizer Prescription** | `ml_service/Fertilizer_Prediction.csv` (Kaggle) | 99 (7 fertilizers) | **100.00%** (`n_test=20`) | **99.00% ± 2.00%** (5-fold) | Real but small — upgrade recommended |
| **Mandi Price Forecast** | Generated benchmark in `train_mandi_model.py` | 3,000 generated | MAE **₹66.55/qtl** / Trend **66.33%** | — | **Synthetic benchmark** (`is_synthetic: true`) |
| **Plant Disease Diagnosis** | Google Gemini 2.0 Flash Vision | Cloud VLM | — | — | Live API only (no fake fallback) |

---

## Security & Production Hardening

- **Twilio Safety:** Safe TwiML generation via `Twilio.twiml.VoiceResponse()`, E.164 phone validation, language allowlisting, bounded sliding-window rate limiting (per-recipient + global burst), and fail-closed behavior in `NODE_ENV=production`.
- **MongoDB Persistence (`src/lib/mongodb.ts`, `/api/farmers`, `/api/sms-logs`):** Farmer registrations and SMS dispatch/delivery logs are persisted in MongoDB Atlas (`agriassist` database) with Zod schema validation and automatic DNS SRV fallback. No `idProof` images are stored.
- **ID Privacy:** Base64 `idProof` documents are never stored in browser `localStorage` and legacy stored entries are stripped on load.
- **Cron & Microservice Auth:** `/api/cron/sync-mandi` fails closed (`401`) using constant-time `timingSafeEqual` against `CRON_SECRET`. FastAPI protects all `/predict/*` and `POST /sync/agmarknet` endpoints with `X-API-Key` (`ML_SERVICE_API_KEY`, enforced when `ENVIRONMENT=production`), restricts CORS via `ALLOWED_ORIGINS`, enforces 5 MB / MIME / `MAX_IMAGE_PIXELS` upload limits, and writes JSON files atomically.
- **HTTP Headers (`next.config.ts`):** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `poweredByHeader: false`.

---

## Getting Started

### Prerequisites
- Node.js 20+ and `npm`
- Python 3.12+ (for the ML microservice)

### 1. Install Dependencies
```bash
npm install
cd ml_service
pip install -r requirements.txt
cd ..
```

### 2. Configure Environment
Copy `.env.example` to `.env` and fill in your keys:
```env
# Twilio SMS & Voice
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_MESSAGING_SERVICE_SID=MGxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_PHONE_NUMBER=+15551234567

# AI & External APIs
GEMINI_API_KEY=your_gemini_api_key
OPENWEATHER_API_KEY=your_openweathermap_api_key
NEWS_API_KEY=your_newsapi_key
ELEVENLABS_API_KEY=your_elevenlabs_api_key

# Security & Internal Service
CRON_SECRET=your_random_cron_secret
ML_SERVICE_URL=http://localhost:8000
ML_SERVICE_API_KEY=your_random_internal_api_key
ALLOWED_ORIGINS=http://localhost:9002
ENVIRONMENT=development
```

### 3. Run Locally
```bash
# Terminal 1 — Next.js web app (http://localhost:9002)
npm run dev

# Terminal 2 — Python FastAPI service (http://localhost:8000/docs)
python ml_service/app.py
```

### 4. Retrain Models (Optional)
```bash
python ml_service/train_crop_model.py
python ml_service/train_fertilizer_model.py
python ml_service/train_mandi_model.py
```

### 5. Run with Docker (ML Service)
```bash
docker build -t agriassist-ml ./ml_service
docker run -p 8000:8000 \
  -e ENVIRONMENT=production \
  -e ML_SERVICE_API_KEY=your_internal_key \
  -e ALLOWED_ORIGINS=https://your-domain.com \
  agriassist-ml
```

---

## Enabling Real SMS to Farmers (Twilio)

1. Create a **Twilio** account at `https://www.twilio.com/`.
2. Get a **Twilio Phone Number** (for voice calls) and create a **Messaging Service** under *Messaging → Services* (copy its `MG...` SID).
3. Copy your **Account SID** (`AC...`) and **Auth Token** from the Twilio Console into `.env`:
   ```env
   TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   TWILIO_AUTH_TOKEN=your_auth_token
   TWILIO_MESSAGING_SERVICE_SID=MGxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   TWILIO_PHONE_NUMBER=+1XXXXXXXXXX
   ```
4. **Trial account limit:** On a free Twilio trial, you can only send SMS to phone numbers **verified** inside your Twilio Console (*Phone Numbers → Verified Caller IDs*). Upgrade to a paid account to message any farmer.
5. **Sending to Indian numbers (`+91`):**
   - Enable **India** under *Messaging → Settings → Geo Permissions*.
   - For reliable commercial/bulk delivery in India (TRAI regulations), register a **DLT Entity ID, Sender ID (Header), and SMS Templates** on an Indian telecom DLT portal (e.g., Jio/Airtel/Vilpower) or use an Indian DLT-compliant SMS provider (MSG91, Gupshup, Exotel) alongside Twilio.
6. **Development vs Production:**
   - In `development` (`npm run dev`), missing Twilio credentials trigger **Simulator Mode** (logs payload to terminal and shows a mock SID).
   - In `production` (`NODE_ENV=production`), `sendSms` and `sendVoiceCall` **fail closed** if Twilio credentials are missing.
7. Always enter farmer numbers in **E.164 format** (e.g., `+919876543210`).

---

## Verification & CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request:
```bash
npm run typecheck
npm run lint
python -m py_compile ml_service/app.py ml_service/sync_agmarknet.py ml_service/train_crop_model.py ml_service/train_fertilizer_model.py ml_service/train_mandi_model.py
python -m unittest discover -s ml_service -p "test_*.py" -v
```

---

## Project Structure

```text
AgriAssistSMS/
├── .github/workflows/
│   ├── ci.yml                      # Typecheck, lint, syntax check & unit tests
│   └── agmarknet_sync.yml          # Daily scheduled sync workflow
├── ml_service/
│   ├── Dockerfile / .dockerignore  # Production container (non-root, /health)
│   ├── DATASET_GUIDE.md            # Guide for upgrading real datasets
│   ├── app.py                      # FastAPI inference server
│   ├── test_app.py                 # Unit tests (5/5 passing)
│   ├── sync_agmarknet.py           # Mandi snapshot sync (atomic writes)
│   ├── train_crop_model.py         # Crop Random Forest training
│   ├── train_fertilizer_model.py   # Fertilizer Random Forest training
│   ├── train_mandi_model.py        # Mandi price benchmark training
│   └── *.csv / *.joblib / *.json   # Datasets & trained artifacts
├── src/
│   ├── app/                        # Next.js App Router (/dashboard, /farmer, /api/cron)
│   ├── components/                 # Clean farmer-focused UI components
│   ├── ai/                         # Genkit flows (SMS, Voice, Chat, Vision, ID)
│   ├── context/                    # App & farmer language state
│   ├── lib/                        # Firebase, rate limiter, ML helpers
│   └── translations/               # 10 regional languages
├── apphosting.yaml                 # Firebase App Hosting scaling config
├── next.config.ts                  # Security headers & image config
└── .env.example                    # Environment variable template
```
