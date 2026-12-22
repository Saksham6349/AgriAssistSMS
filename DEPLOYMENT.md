# AgriAssist SMS — Production Deployment & Secret Rotation Guide

This guide covers everything needed to take AgriAssist SMS from local development to a real two-site production deployment.

---

## 1. Rotate Every Development Secret (Do This First)

Rotate any credential that was ever shared in chat, logs, or screenshots before going live:

| Secret | Where to Rotate |
| :--- | :--- |
| `MONGODB_URI` password | MongoDB Atlas → **Database Access** → Edit User → **Edit Password** |
| `GEMINI_API_KEY` | Google AI Studio → **API Keys** → Delete old & create new |
| `DATA_GOV_IN_API_KEY` | data.gov.in → **My Account → API Keys** → Regenerate |
| `OPENWEATHER_API_KEY` | OpenWeather → **API Keys** → Generate new & deactivate old |
| `NEWS_API_KEY` | NewsAPI → **Account** → Regenerate |
| `AUTH_SECRET`, `CRON_SECRET`, `ML_SERVICE_API_KEY` | Generate fresh 32-byte random strings (below) |
| `ADMIN_PASSWORD` | Change in hosting env vars (or update inside `/admins`) |

Generate fresh secrets in PowerShell:
```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

---

## 2. Deploy the Two Separate Websites (Same GitHub Repo)

Deploy your GitHub repository **twice** on Vercel (or Firebase App Hosting / Render):

### Site A — Public Farmer Website (`https://agriassist.in`)
- **Required env vars:**
  - `APP_MODE=farmer` *(returns `404` for all admin pages, `/admin/login`, and admin APIs)*
  - `MONGODB_URI`, `MONGODB_DB_NAME=agriassist`
  - `GEMINI_API_KEY`, `OPENWEATHER_API_KEY`, `NEWS_API_KEY`
  - `ML_SERVICE_URL`, `ML_SERVICE_API_KEY`
  - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
  - `MSG91_*` or `TWILIO_*` *(so farmers can receive daily briefing SMS)*

### Site B — Private Admin Website (`https://ops.agriassist.in`)
- **Required env vars:**
  - `APP_MODE=admin` *(redirects `/` straight to `/dashboard` → `/admin/login`)*
  - `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
  - Same `MONGODB_URI`, `MONGODB_DB_NAME`, `ML_SERVICE_URL`, `ML_SERVICE_API_KEY`, `CRON_SECRET`
  - Same `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
  - Same `MSG91_*` or `TWILIO_*`, plus `TWILIO_STATUS_CALLBACK_URL=https://ops.agriassist.in/api/webhooks/twilio/status`
- **Recommended extra lock:** Put **Cloudflare Access** or **Vercel Password Protection** in front of `ops.agriassist.in` so only approved staff emails can even see `/admin/login`.

---

## 3. Deploy the Python ML Microservice (`ml_service/`)

Deploy `ml_service/Dockerfile` to Render, Railway, Fly.io, or Google Cloud Run:
- `ENVIRONMENT=production`
- `ML_SERVICE_API_KEY=<same key as Site A & Site B>`
- `ALLOWED_ORIGINS=https://agriassist.in,https://ops.agriassist.in`
- `DATA_GOV_IN_API_KEY=<your rotated key>`
- Health check path: `GET /health`

Every run of `python ml_service/sync_agmarknet.py` automatically appends real daily prices to `ml_service/mandi_history.csv`. Once ≥ 1,500 rows / ≥ 200 multi-day pairs accumulate, `python ml_service/train_mandi_model.py` automatically trains on **real historical data** instead of the synthetic benchmark.

---

## 4. Enable Upstash Redis (Multi-Instance Rate Limiting)

1. Create a free database at https://console.upstash.com/ (region: `ap-south-1` Mumbai).
2. Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to **both** Site A and Site B.
3. Rate limiting in `src/lib/rate-limit.ts` automatically switches from in-memory to Redis with zero code changes.

---

## 5. Enable Real SMS to Indian `+91` Farmers

Choose **either** gateway (both are built into `src/ai/flows/send-sms.ts`):

### Option A — MSG91 (Recommended for India `+91` TRAI/DLT)
1. Register your **Entity ID, Sender ID (Header), and SMS Template** on an Indian DLT portal (Jio/Airtel/Vilpower).
2. Create a Flow/Template in https://msg91.com/ matching your DLT template.
3. Add to env vars:
   ```env
   MSG91_AUTH_KEY=your_msg91_auth_key
   MSG91_TEMPLATE_ID=your_template_id
   MSG91_SENDER_ID=AGRIAL
   ```

### Option B — Twilio (Fastest for Global / Trial Testing)
1. Create an account at https://www.twilio.com/, buy a number, and create a Messaging Service.
2. Enable **India (+91)** under *Messaging → Settings → Geo Permissions*.
3. Add to env vars:
   ```env
   TWILIO_ACCOUNT_SID=AC...
   TWILIO_AUTH_TOKEN=...
   TWILIO_MESSAGING_SERVICE_SID=MG...
   TWILIO_PHONE_NUMBER=+1...
   TWILIO_STATUS_CALLBACK_URL=https://ops.agriassist.in/api/webhooks/twilio/status
   ```
4. **End-to-end test:** Add your own `+91` number in Admin → Dashboard, send a test advisory from `/advisory`, and confirm delivery on your handset **and** status update inside MongoDB `sms_logs`.
