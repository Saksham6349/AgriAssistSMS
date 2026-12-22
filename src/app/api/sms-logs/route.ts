import { NextResponse } from 'next/server';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';

/**
 * GET /api/sms-logs
 * Returns recent SMS dispatch and Twilio delivery status logs from MongoDB.
 */
export async function GET() {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { logs: [], configured: false, message: 'MONGODB_URI is not configured.' },
      { status: 503 }
    );
  }

  try {
    const db = await getMongoDb();
    const logs = await db
      .collection('sms_logs')
      .find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    return NextResponse.json({
      configured: true,
      logs: logs.map((doc) => ({
        ...doc,
        id: doc._id.toString(),
        _id: undefined,
      })),
    });
  } catch (err) {
    console.error('MongoDB GET /api/sms-logs failed:', err);
    return NextResponse.json({ error: 'Database error while fetching SMS logs.' }, { status: 500 });
  }
}
