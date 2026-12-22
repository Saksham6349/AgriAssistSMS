import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { fetchWeatherData } from '@/app/actions/weather';
import { translateAdvisoryAlerts } from '@/ai/flows/translate-advisory-alerts';
import { sendSms } from '@/ai/flows/send-sms';
import { sendVoiceCall } from '@/ai/flows/send-voice-call';
import { getVoiceLocaleForLanguage } from '@/lib/voice-languages';

function isAuthorizedCron(authHeader: string | null, cronSecret: string | undefined): boolean {
  if (!cronSecret || !authHeader) return false;
  const expected = `Bearer ${cronSecret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

interface MandiSnapshotItem {
  crop: string;
  base_price: number;
  mandis?: Array<{ state?: string; district?: string; modal_price?: number }>;
}

async function loadMandiSnapshot(): Promise<MandiSnapshotItem[]> {
  try {
    const filePath = path.join(process.cwd(), 'ml_service', 'mandi_market_data.json');
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function findBestMandiRate(snapshot: MandiSnapshotItem[], crop: string, district: string, state: string): number | null {
  const cLower = crop.toLowerCase();
  const match = snapshot.find((item) => item.crop.toLowerCase().includes(cLower) || cLower.includes(item.crop.toLowerCase().split(' ')[0]));
  if (!match) return null;

  const dLower = district.toLowerCase();
  const sLower = state.toLowerCase();
  const distMandi = (match.mandis || []).find((m) => (m.district || '').toLowerCase() === dLower && m.modal_price);
  if (distMandi?.modal_price) return Math.round(distMandi.modal_price);

  const stateMandis = (match.mandis || []).filter((m) => (m.state || '').toLowerCase() === sLower && m.modal_price);
  if (stateMandis.length > 0) {
    const avg = stateMandis.reduce((sum, m) => sum + Number(m.modal_price || 0), 0) / stateMandis.length;
    return Math.round(avg);
  }

  return match.base_price ? Math.round(match.base_price) : null;
}

/**
 * Automated Daily Morning Farmer Briefing Cron.
 * Triggered daily at 06:30 AM IST via GitHub Actions or Vercel Cron.
 *
 * GET /api/cron/daily-briefing
 * Optional: ?dryRun=true to preview generated multilingual messages without sending.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!isAuthorizedCron(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized cron invocation' }, { status: 401 });
  }

  if (!isMongoConfigured()) {
    return NextResponse.json({ error: 'MONGODB_URI is not configured.' }, { status: 503 });
  }

  const dryRun = new URL(request.url).searchParams.get('dryRun') === 'true';
  const startTime = Date.now();

  try {
    const db = await getMongoDb();
    const farmers = await db
      .collection('farmers')
      .find({}, { projection: { name: 1, phone: 1, state: 1, district: 1, village: 1, crop: 1, language: 1, prefersVoice: 1 } })
      .limit(500)
      .toArray();

    if (farmers.length === 0) {
      return NextResponse.json({ success: true, totalFarmers: 0, message: 'No registered farmers found.' });
    }

    const mandiSnapshot = await loadMandiSnapshot();
    const weatherCache = new Map<string, string>();
    const translationCache = new Map<string, string>();

    const getWeatherSnippet = async (district: string, state: string): Promise<string> => {
      const key = `${district}|${state}`.toLowerCase();
      if (weatherCache.has(key)) return weatherCache.get(key)!;
      try {
        const w = await fetchWeatherData(state ? `${district}, ${state}` : district);
        if (w?.forecast?.[0]) {
          const first = w.forecast[0];
          const snippet = `${first.temp}, ${first.weather}`;
          weatherCache.set(key, snippet);
          return snippet;
        }
      } catch {
        // Fallback below
      }
      weatherCache.set(key, 'check local forecast');
      return 'check local forecast';
    };

    const getLocalizedBriefing = async (
      district: string,
      state: string,
      crop: string,
      language: string
    ): Promise<string> => {
      const cacheKey = `${district}|${crop}|${language}`.toLowerCase();
      if (translationCache.has(cacheKey)) return translationCache.get(cacheKey)!;

      const weather = await getWeatherSnippet(district, state);
      const rate = findBestMandiRate(mandiSnapshot, crop, district, state);
      const ratePart = rate ? ` ${crop}: Rs.${rate}/qtl.` : '';
      const baseMsg = `Today in ${district}: ${weather}.${ratePart} -AgriAssist`;

      let finalMsg = baseMsg;
      if (language.toLowerCase() !== 'english') {
        try {
          const tr = await translateAdvisoryAlerts({ text: baseMsg, language });
          if (tr?.translatedText?.trim()) {
            finalMsg = tr.translatedText.trim();
          }
        } catch {
          finalMsg = baseMsg;
        }
      }

      translationCache.set(cacheKey, finalMsg);
      return finalMsg;
    };

    let smsSent = 0;
    let smsFailed = 0;
    let voiceCallsPlaced = 0;
    let voiceCallsFailed = 0;
    const previews: Array<{ name: string; language: string; message: string; voice: boolean }> = [];

    for (const farmer of farmers) {
      const phone = String(farmer.phone || '').trim();
      if (!phone) continue;

      const district = String(farmer.district || 'India').trim();
      const state = String(farmer.state || '').trim();
      const crop = String(farmer.crop || 'Wheat').trim();
      const language = String(farmer.language || 'Hindi').trim();
      const prefersVoice = farmer.prefersVoice === true;

      const message = await getLocalizedBriefing(district, state, crop, language);

      if (dryRun) {
        if (previews.length < 15) {
          previews.push({
            name: String(farmer.name || 'Farmer'),
            language,
            message,
            voice: prefersVoice,
          });
        }
        smsSent++;
        if (prefersVoice) voiceCallsPlaced++;
        continue;
      }

      try {
        await sendSms({ to: phone, message });
        smsSent++;
      } catch {
        smsFailed++;
      }

      if (prefersVoice) {
        try {
          await sendVoiceCall({
            to: phone,
            message,
            languageCode: getVoiceLocaleForLanguage(language),
          });
          voiceCallsPlaced++;
        } catch {
          voiceCallsFailed++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      dryRun,
      totalFarmers: farmers.length,
      smsSent,
      smsFailed,
      voiceCallsPlaced,
      voiceCallsFailed,
      uniqueDistrictsFetched: weatherCache.size,
      uniqueTranslationsCached: translationCache.size,
      elapsedMs: Date.now() - startTime,
      ...(dryRun ? { previews } : {}),
    });
  } catch (err) {
    console.error('GET /api/cron/daily-briefing failed:', err);
    return NextResponse.json({ error: 'Daily briefing job failed.' }, { status: 500 });
  }
}
