import { MongoClient, Db } from 'mongodb';
import dns from 'dns';

const DEFAULT_DB_NAME = 'agriassist';

declare global {
  // eslint-disable-next-line no-var
  var _agriMongoClientPromise: Promise<MongoClient> | undefined;
}

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim() || '';
  return Boolean(
    uri &&
    (uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://')) &&
    !uri.includes('<username>') &&
    !uri.includes('your_')
  );
}

async function connectWithDnsFallback(uri: string): Promise<MongoClient> {
  const options = {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  };

  try {
    const client = new MongoClient(uri, options);
    return await client.connect();
  } catch (err: any) {
    const msg = String(err?.message || '');
    // Some local Windows/ISP DNS resolvers refuse SRV lookups for mongodb+srv:// URIs
    if (uri.startsWith('mongodb+srv://') && (msg.includes('querySrv') || msg.includes('ECONNREFUSED'))) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      const fallbackClient = new MongoClient(uri, options);
      return await fallbackClient.connect();
    }
    throw err;
  }
}

/**
 * Returns a cached MongoDB Db instance (safe across Next.js hot reloads and serverless invocations).
 * Throws if MONGODB_URI is not configured.
 */
export async function getMongoDb(): Promise<Db> {
  if (!isMongoConfigured()) {
    throw new Error('MONGODB_URI is not configured.');
  }

  const uri = process.env.MONGODB_URI!.trim();
  const dbName = process.env.MONGODB_DB_NAME?.trim() || DEFAULT_DB_NAME;

  if (!global._agriMongoClientPromise) {
    global._agriMongoClientPromise = connectWithDnsFallback(uri).catch((err) => {
      // Clear failed promise so subsequent requests can retry
      global._agriMongoClientPromise = undefined;
      throw err;
    });
  }

  const client = await global._agriMongoClientPromise;
  return client.db(dbName);
}
