import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { E164_PHONE_REGEX, SlidingWindowRateLimiter } from '@/lib/rate-limit';

const CreateFarmerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().transform((val) => (val.startsWith('+') ? val : `+${val}`)).refine(
    (val) => E164_PHONE_REGEX.test(val),
    'Phone number must be in E.164 format (e.g., +919876543210).'
  ),
  state: z.string().trim().max(80).optional().default(''),
  district: z.string().trim().min(1).max(100),
  village: z.string().trim().min(1).max(100),
  crop: z.string().trim().min(1).max(60),
  secondaryCrop: z.string().trim().max(60).optional().default(''),
  language: z.string().trim().min(1).max(30).default('English'),
  prefersVoice: z.boolean().optional().default(false),
});

const farmerSignupLimiter = new SlidingWindowRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxPerKey: 10,
  maxKeys: 5000,
  prefix: 'farmer_signup',
});

function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * GET /api/farmers
 * Lists registered farmers (protected by middleware — admin only).
 */
export async function GET() {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { farmers: [], configured: false, message: 'MONGODB_URI is not configured.' },
      { status: 503 }
    );
  }

  try {
    const db = await getMongoDb();
    const farmers = await db
      .collection('farmers')
      .find({}, { projection: { idProof: 0 } })
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();

    return NextResponse.json({
      configured: true,
      farmers: farmers.map((doc) => ({
        ...doc,
        state: doc.state || 'Unspecified',
        id: doc._id.toString(),
        _id: undefined,
      })),
    });
  } catch (err) {
    console.error('MongoDB GET /api/farmers failed:', err);
    return NextResponse.json({ error: 'Database error while fetching farmers.' }, { status: 500 });
  }
}

/**
 * POST /api/farmers
 * Rate-limited farmer registration with upsert by phone (prevents duplicates & double SMS).
 * Never stores idProof.
 */
export async function POST(request: Request) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { saved: false, configured: false, message: 'MONGODB_URI is not configured.' },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const limit = await farmerSignupLimiter.consume(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many registrations from this network. Please wait a few minutes and try again.' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = CreateFarmerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const now = new Date();
    const { phone, ...rest } = parsed.data;

    const result = await db.collection('farmers').findOneAndUpdate(
      { phone },
      {
        $set: { ...rest, phone, updatedAt: now },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true, returnDocument: 'after' }
    );

    const savedId = result?._id?.toString() || '';

    return NextResponse.json(
      {
        saved: true,
        configured: true,
        id: savedId,
        farmer: { ...rest, phone, id: savedId, updatedAt: now },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('MongoDB POST /api/farmers failed:', err);
    return NextResponse.json({ error: 'Database error while saving farmer.' }, { status: 500 });
  }
}
