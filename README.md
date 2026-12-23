# AgriAssist SMS — Multilingual Farmer Support & Advisory Platform

AgriAssist SMS helps farmers and agricultural support teams deliver localized weather forecasts, live mandi prices, crop & soil guidance, leaf health checks, and **160-character SMS + automated regional-language voice calls** across **10 Indian languages** — working even on basic keypad phones with no internet.

---

## Architecture Highlights

- **Single Repo, Two Separate Websites (`APP_MODE`):**
  - **`APP_MODE=farmer`** — Public Farmer Portal (`/` & `/farmer/*`). Zero login/OTP friction. All admin pages, `/admin/login`, and admin APIs return **`404 Not Found`**.
  - **`APP_MODE=admin`** — Private internal Admin Panel (`/dashboard`, `/farmers`, `/admins`, `/advisory`, `/history`, `/chat`). Redirects `/` straight to `/dashboard` → `/admin/login`.
  - **`APP_MODE=both`** *(default)* — Local development mode with both accessible and admin routes protected by login.
- **Database & Persistence:** **MongoDB Atlas** (`farmers`, `sms_logs`, `admins`) with Zod validation, upsert-by-phone deduplication, and automatic DNS SRV fallback.
- **Distributed Rate Limiting:** **Upstash Redis** REST pipeline (with bounded in-memory fallback for local dev) across admin login, public farmer signup, SMS dispatch, and voice calls.
- **Dual SMS Gateways + Automated Voice Calls:**
  - **MSG91** (India TRAI/DLT compliant) & **Twilio** (global GSM + Programmable Voice IVR with safe `VoiceResponse` TwiML builder).
  - Twilio delivery-status webhook (`POST /api/webhooks/twilio/status`) with `X-Twilio-Signature` verification.
- **Automated Daily Briefing Cron (06:30 AM IST):**
  - `/api/cron/daily-briefing` + GitHub Actions workflow (`.github/workflows/daily_briefing.yml`).
  - Fetches weather once per district, matches latest `data.gov.in` mandi rate, caches translation once per `(district, crop, language)`, sends **each farmer their SMS + optional voice call in their own preferred language**. Supports `?dryRun=true`.

---

## Key Features

### Farmer Portal (`/farmer` — Open, No Login / No OTP)
- **Clean, jargon-free hub** tailored for farmers with Hindi subtitles and 10-language switcher.
- **Today's Farm Summary:** Shows local mandi rate from `/api/mandi-rates`, weather reminder, and soil care tip with **Listen Aloud (`सुनें`)** and **Send SMS to My Phone**.
- **Register Your Farm:** Single-farmer form with optional **6-digit Pincode auto-fill** (via India Post API), cascading **State → District → Village/Town** dropdowns, seasonal crop suggestions (**Kharif / Rabi / Zaid**), and **`Voice Call` opt-in (`बोलकर सुनें`)**.
- **Core Services:** Crop & Soil Guide, Leaf Health Check (Gemini Vision), Weather Forecast, Mandi Prices, and one-tap **Kisan Call Centre (`1800-180-1551`)**.

### Admin Panel (`/dashboard`, `/farmers`, `/admins` — Password Protected)
- **Multi-Admin Team (`/admins`):** Unlimited staff/field-officer accounts stored in MongoDB (`scrypt` salted password hashing, `HttpOnly` HMAC-SHA256 sessions, rate-limited login).
- **Collapsible Sidebar:** Smooth desktop collapse/expand (persisted in `localStorage`) and mobile slide-over drawer.
- **Single Registration & Bulk CSV Import (`/dashboard`):** Import consented farmer CSV sheets (`name, phone, state, district, village, crop`) straight into MongoDB with automatic duplicate phone skipping.
- **Farmers by Area & Group SMS/Voice (`/farmers`):** Expandable **State → District → Village** directory with search, counts, **`Voice`** opt-in badges, and **SMS State / District / Village** dispatch (auto-translated per farmer's language, with `opted_in`, `all`, or `none` voice call modes).
- **Regional Mandi Prices (`/market-prices`):** Live **`data.gov.in` Agmarknet** rates filtered by State & District, defaulting to the active farmer's region.

---

## Datasets & Verified Models

All models are trained locally with **`scikit-learn==1.7.0`** (pinned in `ml_service/requirements.txt` for deterministic CI & Docker loading). See [`ml_service/DATASET_GUIDE.md`](ml_service/DATASET_GUIDE.md).

| Component | Source | Rows | Verified Metric | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Crop Recommendation** | `ml_service/Crop_recommendation.csv` (Kaggle) | 2,200 (22 crops) | **99.55%** holdout / **99.59% ± 0.27%** 5-fold CV | Real dataset |
| **Fertilizer Prescription** | `ml_service/Fertilizer_Prediction.csv` (Kaggle) | 99 (7 fertilizers) | **100.00%** (`n_test=20`) / **99.00% ± 2.00%** 5-fold CV | Real but small — upgrade recommended |
| **Live Mandi Rates** | `api.data.gov.in` (`9ef84268-d588-465a-a308-a864a43d0070`) | Live daily sync | Appends real rows to `ml_service/mandi_history.csv` | **Live API** |
| **Mandi Forecast Model** | `train_mandi_model.py` | 3,000 benchmark | MAE **₹66.55/qtl** / Trend **66.33%** | Auto-switches to real `mandi_history.csv` once ≥ 1,500 rows |
| **Leaf Check, Chat, Translation, ID** | **Google Gemini** (`gemini-4-helium` / `gemini-3.8-flash-tts`) | Cloud API | 6 MB upload cap + MIME validation | Live API (no fake fallbacks) |

---

## Supported Languages (SMS + Voice)
English (`en-IN`), Hindi (`hi-IN`), Bengali (`bn-IN`), Telugu (`te-IN`), Marathi (`mr-IN`), Tamil (`ta-IN`), Urdu (`ur-IN`), Gujarati (`gu-IN`), Kannada (`kn-IN`), Punjabi (`pa-IN`).

---

## Getting Started (Local Development)

### Prerequisites
- Node.js 20+ and `npm`
- Python 3.12+ (for the ML microservice)

### 1. Install Dependencies
```bash
npm install
pip install -r ml_service/requirements.txt
```

### 2. Configure Environment
Copy `.env.example` to `.env` and fill in your credentials:
- **Database:** `MONGODB_URI`, `MONGODB_DB_NAME=agriassist`
- **Admin Login:** `APP_MODE=both`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
- **APIs:** `GEMINI_API_KEY`, `DATA_GOV_IN_API_KEY`, `OPENWEATHER_API_KEY`, `NEWS_API_KEY`
- **Rate Limiting (optional locally):** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- **Twilio Trial Note:** `sendSms` automatically falls back to `from: TWILIO_PHONE_NUMBER` when `TWILIO_MESSAGING_SERVICE_SID` is not set. Note that Twilio's free *Limited Trial* blocks custom SMS bodies (`572006`) and custom inline `twiml` voice parameters — upgrade Twilio (pay-as-you-go) or plug in **MSG91** (India DLT) for live production delivery.
- **Database Note:** Add `0.0.0.0/0` (or your host IPs) under MongoDB Atlas **Network Access** so both local networks and Vercel can connect.
- **Internal Security:** `CRON_SECRET`, `ML_SERVICE_URL=http://localhost:8000`, `ML_SERVICE_API_KEY`, `ALLOWED_ORIGINS=http://localhost:9002`

### 3. Run Locally
```bash
# Terminal 1 — Next.js web app (http://localhost:9002)
npm run dev

# Terminal 2 — Python FastAPI service (http://localhost:8000/docs)
python ml_service/app.py
```

### 4. Useful Commands
```bash
# Sync live daily Agmarknet prices & append to mandi_history.csv
python ml_service/sync_agmarknet.py

# Retrain ML models locally
python ml_service/train_crop_model.py
python ml_service/train_fertilizer_model.py
python ml_service/train_mandi_model.py

# Checks & tests (same as GitHub Actions CI)
npm run typecheck
npm run lint
python -m unittest discover -s ml_service -p "test_*.py" -v
```

### 5. Production Deployment
See **[`DEPLOYMENT.md`](DEPLOYMENT.md)** for the full step-by-step guide covering secret rotation, deploying the **2 separate Vercel sites** (`APP_MODE=farmer` & `APP_MODE=admin`), running `ml_service/Dockerfile`, Upstash Redis, and MSG91/Twilio setup.

---

## Security Features
- `HttpOnly`, `SameSite=Lax`, `Secure` HMAC-SHA256 admin session cookies (`src/lib/admin-auth.ts`)
- Salted `scrypt` password hashing for multi-admin accounts (`src/app/api/admins/route.ts`)
- Middleware isolation returning `404` on all admin routes/APIs when `APP_MODE=farmer`
- Safe TwiML generation via `Twilio.twiml.VoiceResponse()` (prevents XML injection)
- Upstash Redis distributed rate limiting (login, public farmer signup, SMS, voice)
- Fail-closed `CRON_SECRET`, `ML_SERVICE_API_KEY`, and production SMS/voice dispatch
- Zero raw `idProof` persistence in browser `localStorage` or MongoDB
- Upload size & MIME validation across API routes and AI vision flows
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`)

---

## Project Structure

```text
AgriAssistSMS/
├── .github/workflows/
│   ├── ci.yml                      # Typecheck, ESLint, Python syntax & unit tests
│   ├── agmarknet_sync.yml          # Daily Agmarknet sync workflow
│   └── daily_briefing.yml          # Daily 06:30 AM IST multilingual briefing cron
├── ml_service/
│   ├── Dockerfile / .dockerignore  # Production container (non-root, /health)
│   ├── DATASET_GUIDE.md            # Dataset documentation & upgrade guide
│   ├── app.py                      # FastAPI ML inference microservice
│   ├── test_app.py                 # Unit tests (5/5 passing)
│   ├── sync_agmarknet.py           # Live data.gov.in sync + mandi_history.csv append
│   ├── train_*.py                  # Model training scripts (scikit-learn==1.7.0)
│   ├── requirements.txt            # Pinned Python dependencies
│   └── *.csv / *.joblib / *.json   # Datasets, history, snapshots & model artifacts
├── src/
│   ├── app/
│   │   ├── admin/login/            # Admin sign-in page
│   │   ├── admins/                 # Multi-admin team management
│   │   ├── dashboard/              # Admin dashboard & farmer registration / Bulk CSV
│   │   ├── farmers/                # Area-grouped directory (State -> District -> Village)
│   │   ├── farmer/                 # Open public Farmer Portal
│   │   └── api/
│   │       ├── admins/             # Multi-admin CRUD API
│   │       ├── auth/               # Login / logout / session check
│   │       ├── cron/               # daily-briefing & sync-mandi endpoints
│   │       ├── farmers/            # Signup (rate-limited upsert), bulk CSV & group SMS/voice
│   │       ├── mandi-rates/        # Regional live Agmarknet rates API
│   │       ├── sms-logs/           # MongoDB SMS delivery log API
│   │       └── webhooks/twilio/    # Signature-verified Twilio delivery webhook
│   ├── ai/                         # Genkit flows (SMS, Voice, Translation, Vision, Chat)
│   ├── components/                 # Clean farmer-focused UI & collapsible sidebar
│   ├── context/                    # App & farmer language state
│   ├── lib/                        # MongoDB, admin auth, rate limiter, locations, voice codes
│   ├── translations/               # 10 regional languages
│   └── middleware.ts               # APP_MODE split & admin session enforcement
├── DEPLOYMENT.md                   # Production rollout & secret rotation playbook
├── next.config.ts                  # Security headers & image config
└── .env.example                    # Complete environment variable template
```
