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

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_RUNTIME_MS = 45_000;
const WEATHER_TIMEOUT_MS = 6_000;
const TRANSLATE_TIMEOUT_MS = 6_000;
const SEND_TIMEOUT_MS = 8_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isFatalProviderError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /572006|not configured|trial accounts|limited parameter|authenticate|invalid credentials/i.test(msg);
}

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

  const searchParams = new URL(request.url).searchParams;
  const dryRun = searchParams.get('dryRun') === 'true';
  const rawLimit = Number(searchParams.get('limit') || '50');
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 500) : 50;
  const rawOffset = Number(searchParams.get('offset') || '0');
  const offset = Number.isFinite(rawOffset) ? Math.max(Math.floor(rawOffset), 0) : 0;
  const startTime = Date.now();

  try {
    const db = await getMongoDb();
    const totalFarmers = await db.collection('farmers').countDocuments({});
    const farmers = await db
      .collection('farmers')
      .find({}, { projection: { name: 1, phone: 1, state: 1, district: 1, village: 1, crop: 1, language: 1, prefersVoice: 1 } })
      .sort({ _id: 1 })
      .skip(offset)
      .limit(limit)
      .toArray();

    if (farmers.length === 0) {
      return NextResponse.json({
        success: true,
        totalFarmers,
        processed: 0,
        offset,
        message: 'No registered farmers found for this batch.',
      });
    }

    const mandiSnapshot = await loadMandiSnapshot();
    const weatherCache = new Map<string, string>();
    const translationCache = new Map<string, string>();

    // Pre-fetch weather for unique districts in parallel (batches of 5) with a strict timeout
    const uniqueLocations = new Map<string, { district: string; state: string }>();
    for (const farmer of farmers) {
      const district = String(farmer.district || 'India').trim();
      const state = String(farmer.state || '').trim();
      const key = `${district}|${state}`.toLowerCase();
      if (!uniqueLocations.has(key)) {
        uniqueLocations.set(key, { district, state });
      }
    }

    const locEntries = Array.from(uniqueLocations.entries());
    for (let i = 0; i < locEntries.length; i += 5) {
      if (Date.now() - startTime > MAX_RUNTIME_MS / 2) break;
      const chunk = locEntries.slice(i, i + 5);
      await Promise.allSettled(
        chunk.map(async ([key, loc]) => {
          try {
            const w = await withTimeout(
              fetchWeatherData(loc.state ? `${loc.district}, ${loc.state}` : loc.district),
              WEATHER_TIMEOUT_MS,
              'Weather fetch'
            );
            if (w?.forecast?.[0]) {
              const first = w.forecast[0];
              weatherCache.set(key, `${first.temp}, ${first.weather}`);
              return;
            }
          } catch {
            // Fallback below
          }
          weatherCache.set(key, 'check local forecast');
        })
      );
    }

    const getWeatherSnippet = (district: string, state: string): string => {
      const key = `${district}|${state}`.toLowerCase();
      return weatherCache.get(key) || 'check local forecast';
    };

    const getLocalizedBriefing = async (
      district: string,
      state: string,
      crop: string,
      language: string
    ): Promise<string> => {
      const cacheKey = `${district}|${crop}|${language}`.toLowerCase();
      if (translationCache.has(cacheKey)) return translationCache.get(cacheKey)!;

      const weather = getWeatherSnippet(district, state);
      const rate = findBestMandiRate(mandiSnapshot, crop, district, state);
      const ratePart = rate ? ` ${crop}: Rs.${rate}/qtl.` : '';
      const baseMsg = `Today in ${district}: ${weather}.${ratePart} -AgriAssist`;

      let finalMsg = baseMsg;
      if (language.toLowerCase() !== 'english' && Date.now() - startTime < MAX_RUNTIME_MS - 10_000) {
        try {
          const tr = await withTimeout(
            translateAdvisoryAlerts({ text: baseMsg, language }),
            TRANSLATE_TIMEOUT_MS,
            'Translation'
          );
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

    let processed = 0;
    let smsSent = 0;
    let smsFailed = 0;
    let voiceCallsPlaced = 0;
    let voiceCallsFailed = 0;
    let partial = false;
    let smsAbortedReason: string | null = null;
    let voiceAbortedReason: string | null = null;
    const previews: Array<{ name: string; language: string; message: string; voice: boolean }> = [];

    for (const farmer of farmers) {
      if (Date.now() - startTime >= MAX_RUNTIME_MS) {
        partial = true;
        break;
      }

      const phone = String(farmer.phone || '').trim();
      if (!phone) continue;

      processed++;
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

      if (smsAbortedReason) {
        smsFailed++;
      } else {
        try {
          await withTimeout(sendSms({ to: phone, message }), SEND_TIMEOUT_MS, 'SMS send');
          smsSent++;
        } catch (err) {
          smsFailed++;
          if (isFatalProviderError(err)) {
            smsAbortedReason = err instanceof Error ? err.message : 'SMS provider rejected request';
          }
        }
      }

      if (prefersVoice) {
        if (voiceAbortedReason) {
          voiceCallsFailed++;
        } else {
          try {
            await withTimeout(
              sendVoiceCall({
                to: phone,
                message,
                languageCode: getVoiceLocaleForLanguage(language),
              }),
              SEND_TIMEOUT_MS,
              'Voice call'
            );
            voiceCallsPlaced++;
          } catch (err) {
            voiceCallsFailed++;
            if (isFatalProviderError(err)) {
              voiceAbortedReason = err instanceof Error ? err.message : 'Voice provider rejected request';
            }
          }
        }
      }
    }

    const nextOffset = offset + processed < totalFarmers ? offset + processed : null;

    return NextResponse.json({
      success: true,
      dryRun,
      partial,
      totalFarmers,
      batchSize: farmers.length,
      processed,
      offset,
      nextOffset,
      smsSent,
      smsFailed,
      voiceCallsPlaced,
      voiceCallsFailed,
      uniqueDistrictsFetched: weatherCache.size,
      uniqueTranslationsCached: translationCache.size,
      elapsedMs: Date.now() - startTime,
      ...(smsAbortedReason ? { smsAbortedReason } : {}),
      ...(voiceAbortedReason ? { voiceAbortedReason } : {}),
      ...(dryRun ? { previews } : {}),
    });
  } catch (err) {
    console.error('GET /api/cron/daily-briefing failed:', err);
    return NextResponse.json({ error: 'Daily briefing job failed.' }, { status: 500 });
  }
}
