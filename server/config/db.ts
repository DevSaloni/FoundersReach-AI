import mongoose from 'mongoose';
import { EXPECTED_MONGO_DB_NAME, env } from './env.ts';

let mongoConnected = false;
let lastDbReason = 'Database has not been initialized.';

export async function connectDatabase(): Promise<{
  mode: 'mongodb' | 'local-demo';
  databaseName: string | null;
  reason: string;
}> {
  const uri = env.mongodbUri;
  const hasValidMongoScheme = uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');

  if (!uri || !hasValidMongoScheme) {
    mongoConnected = false;
    lastDbReason = uri
      ? 'MONGODB_URI does not use a mongodb:// or mongodb+srv:// scheme; running in local-demo fallback mode (data/local-db.json).'
      : 'MONGODB_URI is not configured; running in local-demo fallback mode (data/local-db.json).';
    return {
      mode: 'local-demo',
      databaseName: null,
      reason: lastDbReason,
    };
  }

  try {
    await mongoose.connect(uri, {
      dbName: EXPECTED_MONGO_DB_NAME,
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = mongoose.connection.readyState === 1;
    const connectedName = mongoose.connection.name || EXPECTED_MONGO_DB_NAME;
    lastDbReason = `Connected to MongoDB database "${connectedName}".`;
    return {
      mode: mongoConnected ? 'mongodb' : 'local-demo',
      databaseName: mongoConnected ? connectedName : null,
      reason: lastDbReason,
    };
  } catch (err) {
    mongoConnected = false;
    const rawMsg = err instanceof Error ? err.message : 'Unknown connection error';
    const safeMsg = rawMsg.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[redacted-uri]');
    console.log(`[db] MongoDB unreachable (${safeMsg}). Using local file-backed persistence.`);
    lastDbReason = `MongoDB connection failed (${safeMsg}); running in local-demo fallback mode.`;
    return {
      mode: 'local-demo',
      databaseName: null,
      reason: lastDbReason,
    };
  }
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export function getDatabaseStatus(): {
  mode: 'mongodb' | 'local-demo';
  databaseName: string | null;
  reason: string;
} {
  const active = isMongoConnected();
  return {
    mode: active ? 'mongodb' : 'local-demo',
    databaseName: active ? mongoose.connection.name || EXPECTED_MONGO_DB_NAME : null,
    reason: active
      ? `Connected to MongoDB database "${mongoose.connection.name || EXPECTED_MONGO_DB_NAME}".`
      : lastDbReason,
  };
}
