'use server';

/**
 * @fileOverview Outbound Voice Call (IVR) dispatch engine via Twilio Programmable Voice.
 * Places an automated phone call to a farmer's mobile phone and speaks the alert
 * in their preferred language using Twilio's safe TwiML builder.
 */

import { z } from 'genkit';
import Twilio from 'twilio';
import { twilioConfig } from '@/config';
import { SlidingWindowRateLimiter, normalizePhoneE164 } from '@/lib/rate-limit';
import { verifyServerAuth } from '@/lib/auth-server';

const MAX_VOICE_MESSAGE_LENGTH = 1000;
const ALLOWED_LANGUAGES = new Set([
  'en-IN',
  'hi-IN',
  'bn-IN',
  'te-IN',
  'mr-IN',
  'ta-IN',
  'ur-IN',
  'gu-IN',
  'kn-IN',
  'pa-IN',
  'en-US',
]);

const voiceRecipientLimiter = new SlidingWindowRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxPerKey: 2,
  maxKeys: 5000,
});
const voiceGlobalLimiter = new SlidingWindowRateLimiter({
  windowMs: 60 * 1000,
  maxPerKey: 10,
  maxKeys: 10,
});

const SendVoiceCallInputSchema = z.object({
  to: z.string().describe('The farmer phone number in E.164 format (+91...)'),
  message: z.string().min(1).max(MAX_VOICE_MESSAGE_LENGTH).describe('The spoken advisory or weather text.'),
  languageCode: z.string().optional().default('hi-IN'),
  idToken: z.string().optional().describe('Firebase ID token for server-side auth verification.'),
});

export type SendVoiceCallInput = z.infer<typeof SendVoiceCallInputSchema>;

const SendVoiceCallOutputSchema = z.object({
  status: z.string(),
  callSid: z.string().optional(),
});

export type SendVoiceCallOutput = z.infer<typeof SendVoiceCallOutputSchema>;

export async function sendVoiceCall(input: SendVoiceCallInput): Promise<SendVoiceCallOutput> {
  const parsed = SendVoiceCallInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error('Invalid voice call input. Please provide a valid phone number and message (max 1000 chars).');
  }

  await verifyServerAuth(parsed.data.idToken);

  const to = normalizePhoneE164(parsed.data.to);
  const message = parsed.data.message.trim();
  if (!message) {
    throw new Error('Voice call message cannot be empty.');
  }

  const languageCode = ALLOWED_LANGUAGES.has(parsed.data.languageCode)
    ? parsed.data.languageCode
    : 'hi-IN';

  if (!(await voiceRecipientLimiter.consume(to)).allowed) {
    throw new Error('Rate limit exceeded for this recipient. Please wait before placing another voice call.');
  }
  if (!(await voiceGlobalLimiter.consume('global_voice')).allowed) {
    throw new Error('Voice call capacity temporarily reached. Please try again shortly.');
  }

  const { accountSid, authToken } = twilioConfig;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER?.trim();

  const isTwilioConfigured = Boolean(
    accountSid &&
    authToken &&
    fromNumber &&
    !accountSid.includes('xxxx') &&
    !authToken.includes('your_')
  );

  // 1. Live Twilio Programmable Voice Dispatch
  if (isTwilioConfigured) {
    try {
      const client = Twilio(accountSid, authToken);

      // Build TwiML safely via Twilio SDK to prevent XML/TwiML injection
      const response = new Twilio.twiml.VoiceResponse();
      response.pause({ length: 1 });
      response.say(
        { language: languageCode as any, voice: 'Polly.Aditi' },
        message
      );
      response.pause({ length: 1 });
      response.say({ language: 'en-IN' }, 'Thank you for using AgriAssist SMS.');

      const call = await client.calls.create({
        twiml: response.toString(),
        to,
        from: fromNumber!,
      });

      voiceRecipientLimiter.record(to);
      voiceGlobalLimiter.record('global_voice');

      console.log(`[Twilio Voice] Outbound call placed. SID: ${call.sid}`);
      return {
        status: `Voice Call placed successfully to ${to}`,
        callSid: call.sid,
      };
    } catch (error: any) {
      console.error('Twilio Voice call failed:', error?.code || error?.message || error);
      throw new Error('Failed to place voice call. Please try again later.');
    }
  }

  // 2. Fail closed in production instead of silently simulating calls
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Voice call service is not configured for production dispatch.');
  }

  // 3. Simulated Demo Voice Dispatch (development only)
  voiceRecipientLimiter.record(to);
  voiceGlobalLimiter.record('global_voice');
  const mockCallSid = `CA_DEV_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
  console.log(`\n========================================`);
  console.log(`[VOICE CALL SIMULATOR (Demo Mode)] To: ${to}`);
  console.log(`[SPOKEN SCRIPT (${languageCode})]: "${message}"`);
  console.log(`[CALL STATUS]: Ringing & Completed (Mock Call SID: ${mockCallSid})`);
  console.log(`========================================\n`);

  return {
    status: `Voice call simulated to ${to} (IVR Demo Mode)`,
    callSid: mockCallSid,
  };
}
