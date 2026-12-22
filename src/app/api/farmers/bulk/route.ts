import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { E164_PHONE_REGEX } from '@/lib/rate-limit';

const BulkFarmerRowSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().transform((val) => {
    const cleaned = val.replace(/[\s\-()]/g, '');
    if (cleaned.startsWith('+')) return cleaned;
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return `+${cleaned}`;
  }).refine((val) => E164_PHONE_REGEX.test(val), 'Invalid phone number'),
  state: z.string().trim().max(80).optional().default(''),
  district: z.string().trim().min(1).max(100),
  village: z.string().trim().min(1).max(100),
  crop: z.string().trim().min(1).max(60),
  secondaryCrop: z.string().trim().max(60).optional().default(''),
  language: z.string().trim().min(1).max(30).optional().default('Hindi'),
  prefersVoice: z.boolean().optional().default(false),
});

const BulkRequestSchema = z.object({
  farmers: z.array(z.unknown()).min(1).max(500),
});

/**
 * POST /api/farmers/bulk
 * Bulk imports consented farmer records into MongoDB (skips duplicates by phone number).
 */
export async function POST(request: Request) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: 'MONGODB_URI is not configured.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsedReq = BulkRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json({ error: 'Expected { farmers: [...] } with 1–500 rows.' }, { status: 400 });
  }

  const validDocs: Array<z.infer<typeof BulkFarmerRowSchema>> = [];
  let invalidCount = 0;

  for (const row of parsedReq.data.farmers) {
    const r = BulkFarmerRowSchema.safeParse(row);
    if (r.success) {
      validDocs.push(r.data);
    } else {
      invalidCount++;
    }
  }

  if (validDocs.length === 0) {
    return NextResponse.json(
      { error: 'No valid farmer rows found in CSV.', inserted: 0, skippedDuplicates: 0, invalidRows: invalidCount },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const col = db.collection('farmers');

    // Deduplicate against existing phone numbers in MongoDB and within the batch itself
    const existingPhones = new Set<string>(
      (await col.find({}, { projection: { phone: 1 } }).toArray()).map((d) => String(d.phone))
    );

    const toInsert = [];
    let skippedDuplicates = 0;
    const now = new Date();

    for (const row of validDocs) {
      if (existingPhones.has(row.phone)) {
        skippedDuplicates++;
        continue;
      }
      existingPhones.add(row.phone);
      toInsert.push({ ...row, createdAt: now, updatedAt: now });
    }

    if (toInsert.length > 0) {
      await col.insertMany(toInsert);
    }

    return NextResponse.json({
      success: true,
      inserted: toInsert.length,
      skippedDuplicates,
      invalidRows: invalidCount,
    });
  } catch (err) {
    console.error('MongoDB POST /api/farmers/bulk failed:', err);
    return NextResponse.json({ error: 'Database error during bulk import.' }, { status: 500 });
  }
}
