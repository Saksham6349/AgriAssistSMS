import { NextResponse } from 'next/server';
import Twilio from 'twilio';
import { twilioConfig } from '@/config';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';

/**
 * Twilio Delivery Status Callback Webhook.
 * Configure this URL in Twilio Console -> Messaging Service -> Integration:
 *   POST https://your-domain.com/api/webhooks/twilio/status
 *
 * Verifies X-Twilio-Signature to prevent forged status updates.
 */
export async function POST(request: Request) {
  const authToken = twilioConfig.authToken?.trim();
  const signature = request.headers.get('x-twilio-signature') ?? '';

  if (!authToken || authToken.includes('your_')) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
    }
  }

  const formData = await request.formData();
  const params: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    params[key] = String(value);
  }

  // Strictly verify Twilio signature in production or when configured
  if (authToken && !authToken.includes('your_')) {
    const callbackUrl =
      process.env.TWILIO_STATUS_CALLBACK_URL?.trim() || request.url;
    const isValid = Twilio.validateRequest(authToken, signature, callbackUrl, params);
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid Twilio signature' }, { status: 403 });
    }
  }

  const messageSid = params.MessageSid || params.SmsSid || 'unknown';
  const status = params.MessageStatus || params.SmsStatus || 'unknown';
  const errorCode = params.ErrorCode || null;

  // Emit structured delivery event for Cloud Logging / observability
  if (isMongoConfigured() && messageSid !== 'unknown') {
    try {
      const db = await getMongoDb();
      await db.collection('sms_logs').updateOne(
        { messageSid },
        {
          $set: {
            status,
            errorCode,
            updatedAt: new Date(),
          },
          $setOnInsert: {
            messageSid,
            createdAt: new Date(),
          },
        },
        { upsert: true }
      );
    } catch (err) {
      console.warn('Could not update Twilio status in MongoDB:', err);
    }
  }

  console.log(
    JSON.stringify({
      event: 'twilio_sms_status',
      messageSid,
      status,
      errorCode,
      timestamp: new Date().toISOString(),
    })
  );

  return NextResponse.json({ received: true, messageSid, status });
}
