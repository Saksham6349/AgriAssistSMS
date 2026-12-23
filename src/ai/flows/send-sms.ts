'use server';
/**
 * @fileOverview Multi-provider SMS dispatch flow supporting:
 *   1. MSG91 (India TRAI/DLT-compliant SMS gateway)
 *   2. Twilio Programmable Messaging (global GSM SMS)
 *   3. Fail-closed in production when unconfigured
 *   4. Simulator Mode in local development only
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import Twilio from 'twilio';
import { twilioConfig } from '@/config';
import { SlidingWindowRateLimiter, normalizePhoneE164 } from '@/lib/rate-limit';
import { verifyServerAuth } from '@/lib/auth-server';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';

async function logSmsToMongo(entry: {
  to: string;
  message: string;
  messageSid: string;
  status: string;
  mode: 'live' | 'simulator';
  provider: 'msg91' | 'twilio' | 'simulator';
}) {
  if (!isMongoConfigured()) return;
  try {
    const db = await getMongoDb();
    await db.collection('sms_logs').insertOne({
      ...entry,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  } catch (err) {
    console.warn('Could not log SMS to MongoDB:', err);
  }
}

const MAX_SMS_LENGTH = 160;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const recipientLimiter = new SlidingWindowRateLimiter({
  windowMs: RATE_LIMIT_WINDOW_MS,
  maxPerKey: 3,
  maxKeys: 5000,
  prefix: 'sms:recipient',
});
const globalLimiter = new SlidingWindowRateLimiter({
  windowMs: 60 * 1000,
  maxPerKey: 30,
  maxKeys: 10,
  prefix: 'sms:global',
});

const SendSmsInputSchema = z.object({
  to: z.string().describe('The phone number to send the SMS to, in E.164 format (e.g., +919876543210).'),
  message: z.string().describe('The content of the SMS message.'),
  idToken: z.string().optional().describe('Firebase ID token for server-side auth verification.'),
});
export type SendSmsInput = z.infer<typeof SendSmsInputSchema>;

const SendSmsOutputSchema = z.object({
  status: z.string().describe('The status of the SMS sending attempt.'),
  messageSid: z.string().optional().describe('The provider message ID / SID.'),
});
export type SendSmsOutput = z.infer<typeof SendSmsOutputSchema>;

export async function sendSms(input: SendSmsInput): Promise<SendSmsOutput> {
  return sendSmsFlow(input);
}

async function enforceSmsRateLimits(recipient: string) {
  const recipientCheck = await recipientLimiter.consume(recipient);
  if (!recipientCheck.allowed) {
    throw new Error('Rate limit exceeded for this recipient. Please wait before sending another SMS.');
  }
  const globalCheck = await globalLimiter.consume('global_sms');
  if (!globalCheck.allowed) {
    throw new Error('SMS dispatch capacity temporarily reached. Please try again shortly.');
  }
}

async function dispatchViaMsg91(to: string, message: string): Promise<{ messageSid: string; status: string }> {
  const authKey = process.env.MSG91_AUTH_KEY!.trim();
  const templateId = process.env.MSG91_TEMPLATE_ID!.trim();
  const senderId = process.env.MSG91_SENDER_ID?.trim() || 'AGRIAL';

  // MSG91 expects digits without '+' (e.g. 919876543210)
  const mobile = to.replace(/^\+/, '');

  const res = await fetch('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: {
      authkey: authKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      template_id: templateId,
      sender: senderId,
      short_url: '0',
      recipients: [
        {
          mobiles: mobile,
          message,
        },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });

  const data = (await res.json().catch(() => ({}))) as { type?: string; message?: string; request_id?: string };
  if (!res.ok || data.type === 'error') {
    throw new Error(data.message || `MSG91 HTTP ${res.status}`);
  }

  return {
    messageSid: data.request_id || `MSG91_${Date.now().toString(36)}`,
    status: 'queued',
  };
}

const sendSmsFlow = ai.defineFlow(
  {
    name: 'sendSmsFlow',
    inputSchema: SendSmsInputSchema,
    outputSchema: SendSmsOutputSchema,
  },
  async (input) => {
    await verifyServerAuth(input.idToken);

    let { to, message } = input;
    const { accountSid, authToken, messagingServiceSid, phoneNumber } = twilioConfig;
    const fromNumber = phoneNumber?.trim();

    const isMsg91Configured = Boolean(
      process.env.MSG91_AUTH_KEY?.trim() &&
      process.env.MSG91_TEMPLATE_ID?.trim() &&
      !process.env.MSG91_AUTH_KEY.includes('your_')
    );

    const hasMessagingService = Boolean(
      messagingServiceSid && !messagingServiceSid.includes('xxxx') && !messagingServiceSid.includes('your_')
    );

    const isTwilioConfigured = Boolean(
      accountSid &&
      authToken &&
      !accountSid.includes('xxxx') &&
      !authToken.includes('your_') &&
      (hasMessagingService || Boolean(fromNumber))
    );

    message = message.trim();
    if (!message) {
      throw new Error('SMS message cannot be empty.');
    }
    if (message.length > MAX_SMS_LENGTH) {
      message = `${message.substring(0, MAX_SMS_LENGTH - 3)}...`;
    }

    to = normalizePhoneE164(to);

    await enforceSmsRateLimits(to);

    // 1. Live MSG91 Dispatch (India TRAI/DLT compliant)
    const preferredProvider = (process.env.SMS_PROVIDER || '').trim().toLowerCase();
    if (isMsg91Configured && (preferredProvider !== 'twilio' || !isTwilioConfigured)) {
      try {
        const result = await dispatchViaMsg91(to, message);
        console.log(`[MSG91 DLT] SMS dispatched. ID: ${result.messageSid}`);
        await logSmsToMongo({
          to,
          message,
          messageSid: result.messageSid,
          status: result.status,
          mode: 'live',
          provider: 'msg91',
        });
        return {
          status: `SMS dispatched via MSG91 (DLT) to ${to}`,
          messageSid: result.messageSid,
        };
      } catch (error: any) {
        console.error('Failed to send SMS via MSG91:', error?.message || error);
        throw new Error('Failed to send SMS via MSG91. Please try again later.');
      }
    }

    // 2. Live Twilio Dispatch (Global GSM)
    if (isTwilioConfigured) {
      try {
        const client = Twilio(accountSid, authToken);
        const statusCallback = process.env.TWILIO_STATUS_CALLBACK_URL?.trim();
        const twilioMessage = await client.messages.create({
          body: message,
          ...(hasMessagingService
            ? { messagingServiceSid }
            : { from: fromNumber }),
          to: to,
          ...(statusCallback ? { statusCallback } : {}),
        });

        console.log(`[Twilio GSM] SMS dispatched. SID: ${twilioMessage.sid}`);
        await logSmsToMongo({
          to,
          message,
          messageSid: twilioMessage.sid,
          status: twilioMessage.status || 'queued',
          mode: 'live',
          provider: 'twilio',
        });
        return {
          status: `SMS dispatched via Twilio GSM network to ${to}`,
          messageSid: twilioMessage.sid,
        };
      } catch (error: any) {
        console.error('Failed to send SMS via Twilio:', error?.code || error?.message || error);
        throw new Error('Failed to send SMS. Please try again later.');
      }
    }

    // 3. Fail closed in production instead of silently simulating delivery
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMS service is not configured for production dispatch. Set MSG91_* or TWILIO_* variables.');
    }

    // 4. Development / Demo Simulation Mode (only outside production)
    const mockSid = `SM_DEV_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
    await logSmsToMongo({
      to,
      message,
      messageSid: mockSid,
      status: 'simulated',
      mode: 'simulator',
      provider: 'simulator',
    });
    console.log(`\n========================================`);
    console.log(`[SMS SIMULATOR (Demo Mode)] To: ${to}`);
    console.log(`[PAYLOAD (${message.length}/160 chars)]: "${message}"`);
    console.log(`[STATUS]: Delivered successfully (Mock SID: ${mockSid})`);
    console.log(`(Add MSG91_* for India DLT or TWILIO_* in .env for real SMS)`);
    console.log(`========================================\n`);

    return {
      status: `SMS simulated to ${to} (Simulator: View in SMS History)`,
      messageSid: mockSid,
    };
  }
);
