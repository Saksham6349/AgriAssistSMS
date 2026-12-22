import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { randomBytes, scryptSync } from 'crypto';
import { ObjectId } from 'mongodb';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { ADMIN_COOKIE_NAME, verifyAdminSession } from '@/lib/admin-auth';

const CreateAdminSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().transform((e) => e.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
  role: z.enum(['admin', 'superadmin']).optional().default('admin'),
});

function hashPasswordScrypt(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * GET /api/admins
 * Lists all admin accounts in MongoDB (never returns passwordHash).
 */
export async function GET() {
  if (!isMongoConfigured()) {
    return NextResponse.json({ admins: [], configured: false }, { status: 503 });
  }

  try {
    const db = await getMongoDb();
    const admins = await db
      .collection('admins')
      .find({}, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();

    return NextResponse.json({
      configured: true,
      admins: admins.map((a) => ({
        id: a._id.toString(),
        name: a.name || a.email,
        email: a.email,
        role: a.role || 'admin',
        disabled: Boolean(a.disabled),
        createdAt: a.createdAt,
        createdBy: a.createdBy || null,
      })),
    });
  } catch (err) {
    console.error('GET /api/admins failed:', err);
    return NextResponse.json({ error: 'Database error while fetching admins.' }, { status: 500 });
  }
}

/**
 * POST /api/admins
 * Creates a new admin account in MongoDB with scrypt salted password hashing.
 */
export async function POST(request: NextRequest) {
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: 'MONGODB_URI is not configured.' }, { status: 503 });
  }

  const session = await verifyAdminSession(request.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = CreateAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid admin details.' },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const col = db.collection('admins');

    const existing = await col.findOne({ email: parsed.data.email });
    if (existing) {
      return NextResponse.json({ error: 'An admin with that email already exists.' }, { status: 409 });
    }

    const doc = {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: hashPasswordScrypt(parsed.data.password),
      role: parsed.data.role,
      disabled: false,
      createdBy: session.email,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await col.insertOne(doc);

    return NextResponse.json(
      {
        success: true,
        admin: {
          id: result.insertedId.toString(),
          name: doc.name,
          email: doc.email,
          role: doc.role,
          disabled: false,
          createdBy: doc.createdBy,
          createdAt: doc.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/admins failed:', err);
    return NextResponse.json({ error: 'Database error while creating admin.' }, { status: 500 });
  }
}

/**
 * DELETE /api/admins?id=<objectId>
 * Removes an admin account from MongoDB (prevents deleting your own active account).
 */
export async function DELETE(request: NextRequest) {
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: 'MONGODB_URI is not configured.' }, { status: 503 });
  }

  const session = await verifyAdminSession(request.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid admin ID.' }, { status: 400 });
  }

  try {
    const db = await getMongoDb();
    const col = db.collection('admins');
    const target = await col.findOne({ _id: new ObjectId(id) });
    if (!target) {
      return NextResponse.json({ error: 'Admin account not found.' }, { status: 404 });
    }
    if (String(target.email).toLowerCase() === session.email.toLowerCase()) {
      return NextResponse.json({ error: 'You cannot delete your own currently signed-in account.' }, { status: 400 });
    }

    await col.deleteOne({ _id: new ObjectId(id) });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admins failed:', err);
    return NextResponse.json({ error: 'Database error while removing admin.' }, { status: 500 });
  }
}
