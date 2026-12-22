import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { sendSms } from '@/ai/flows/send-sms';
import { sendVoiceCall } from '@/ai/flows/send-voice-call';
import { translateAdvisoryAlerts } from '@/ai/flows/translate-advisory-alerts';
import { getVoiceLocaleForLanguage } from '@/lib/voice-languages';

const GroupSmsSchema = z.object({
  state: z.string().trim().min(1),
  district: z.string().trim().optional(),
  village: z.string().trim().optional(),
  message: z.string().trim().min(1).max(160),
  voiceMode: z.enum(['none', 'opted_in', 'all']).optional().default('opted_in'),
});

/**
 * POST /api/farmers/send-group-sms
 * Sends a 160-char SMS to every farmer matching the selected State / District / Village,
 * and optionally places an automated voice call in each farmer's preferred language.
 * Translations are cached per language to avoid redundant API calls.
 */
export async function POST(request: Request) {
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: 'MONGODB_URI is not configured.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = GroupSmsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input. Message must be 1–160 characters.' }, { status: 400 });
  }

  const { state, district, village, message, voiceMode } = parsed.data;
  const query: Record<string, any> = {};
  if (state === 'Unspecified') {
    query.$or = [{ state: '' }, { state: { $exists: false } }, { state: 'Unspecified' }];
  } else {
    query.state = state;
  }
  if (district) query.district = district;
  if (village) query.village = village;

  try {
    const db = await getMongoDb();
    const farmers = await db
      .collection('farmers')
      .find(query, { projection: { name: 1, phone: 1, language: 1, prefersVoice: 1 } })
      .limit(200)
      .toArray();

    if (farmers.length === 0) {
      return NextResponse.json({ error: 'No farmers found in this selected area.' }, { status: 404 });
    }

    // Cache translations by language so e.g. 50 Hindi farmers only translate once
    const translationCache = new Map<string, string>();
    const getLocalizedText = async (lang: string): Promise<string> => {
      const key = lang || 'English';
      if (key.toLowerCase() === 'english') return message;
      if (translationCache.has(key)) return translationCache.get(key)!;
      try {
        const res = await translateAdvisoryAlerts({ text: message, language: key });
        const translated = res?.translatedText?.trim() || message;
        translationCache.set(key, translated);
        return translated;
      } catch {
        return message;
      }
    };

    let sent = 0;
    let failed = 0;
    let voiceCallsPlaced = 0;
    let voiceCallsFailed = 0;
    const errors: Array<{ phone: string; error: string }> = [];

    for (const farmer of farmers) {
      const phone = String(farmer.phone);
      const lang = String(farmer.language || 'English');
      const wantsVoice = voiceMode === 'all' || (voiceMode === 'opted_in' && farmer.prefersVoice === true);
      const localizedMessage = await getLocalizedText(lang);

      try {
        await sendSms({ to: phone, message: localizedMessage });
        sent++;
      } catch (err: any) {
        failed++;
        errors.push({ phone, error: err?.message || 'Failed to send SMS' });
      }

      if (wantsVoice) {
        try {
          await sendVoiceCall({
            to: phone,
            message: localizedMessage,
            languageCode: getVoiceLocaleForLanguage(lang),
          });
          voiceCallsPlaced++;
        } catch (err: any) {
          voiceCallsFailed++;
          errors.push({ phone, error: err?.message || 'Failed to place voice call' });
        }
      }
    }

    return NextResponse.json({
      success: true,
      totalMatched: farmers.length,
      sent,
      failed,
      voiceCallsPlaced,
      voiceCallsFailed,
      errors: errors.slice(0, 10),
    });
  } catch (err) {
    console.error('POST /api/farmers/send-group-sms failed:', err);
    return NextResponse.json({ error: 'Failed to dispatch group SMS.' }, { status: 500 });
  }
}
