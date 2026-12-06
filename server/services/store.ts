import fs from 'node:fs';
import path from 'node:path';
import { isMongoConnected } from '../config/db.ts';
import {
  FounderModel,
  OutreachModel,
  SavedFounderModel,
  SearchHistoryModel,
  StartupModel,
  UserModel,
} from '../models/schemas.ts';
import type {
  FounderRecord,
  OutreachRecord,
  SavedFounderRecord,
  SearchHistoryRecord,
  StartupRecord,
  UserRecord,
} from '../types.ts';
import { DEMO_OUTREACH, DEMO_USER, SEED_FOUNDERS, SEED_STARTUPS } from './seedData.ts';

interface LocalDbShape {
  users: UserRecord[];
  startups: StartupRecord[];
  founders: FounderRecord[];
  outreach: OutreachRecord[];
  savedFounders: SavedFounderRecord[];
  searchHistory: SearchHistoryRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_DB_PATH = path.resolve(DATA_DIR, 'local-db.json');

let memoryDb: LocalDbShape | null = null;

function defaultLocalDb(): LocalDbShape {
  return {
    users: [structuredClone(DEMO_USER)],
    startups: structuredClone(SEED_STARTUPS),
    founders: structuredClone(SEED_FOUNDERS),
    outreach: structuredClone(DEMO_OUTREACH),
    savedFounders: [
      {
        id: 'sav_demo_1',
        userId: DEMO_USER.id,
        founderId: 'fnd_karan',
        savedAt: DEMO_USER.createdAt,
      },
    ],
    searchHistory: [
      {
        id: 'sh_demo_1',
        userId: DEMO_USER.id,
        query: 'TypeScript',
        filters: { location: 'Bengaluru' },
        createdAt: DEMO_USER.createdAt,
      },
    ],
  };
}

function readLocalDb(): LocalDbShape {
  if (memoryDb) return memoryDb;
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDbShape>;
      memoryDb = {
        users: (parsed.users ?? [structuredClone(DEMO_USER)]).map((u) => ({
          ...u,
          emailVerified: u.isDemo ? false : Boolean(u.emailVerified),
        })),
        startups: parsed.startups ?? structuredClone(SEED_STARTUPS),
        founders: parsed.founders ?? structuredClone(SEED_FOUNDERS),
        outreach: parsed.outreach ?? [],
        savedFounders: parsed.savedFounders ?? [],
        searchHistory: parsed.searchHistory ?? [],
      };
      return memoryDb;
    }
  } catch (err) {
    console.warn('[store] Failed to read local-db.json, initializing fresh seed store.', err);
  }
  memoryDb = defaultLocalDb();
  writeLocalDb(memoryDb);
  return memoryDb;
}

function writeLocalDb(db: LocalDbShape): void {
  memoryDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.warn('[store] Could not persist local-db.json to disk; continuing in memory.', err);
  }
}

export async function initializeStore(): Promise<void> {
  if (isMongoConnected()) {
    // Idempotent seed initialization using upserts so partial seeds never fail or duplicate
    await Promise.all(
      SEED_STARTUPS.map((s) =>
        StartupModel.updateOne(
          { id: s.id },
          { $setOnInsert: { ...s, normalizedName: s.name.trim().toLowerCase(), createdByUserId: null } },
          { upsert: true },
        ),
      ),
    );
    await Promise.all(
      SEED_FOUNDERS.map((f) =>
        FounderModel.updateOne(
          { id: f.id },
          { $setOnInsert: { ...f, normalizedName: f.name.trim().toLowerCase(), createdByUserId: null } },
          { upsert: true },
        ),
      ),
    );
    const existingDemo = await UserModel.findOne({ id: DEMO_USER.id }).lean();
    if (!existingDemo) {
      await UserModel.create({ ...DEMO_USER, emailVerified: false });
      for (const item of DEMO_OUTREACH) {
        await OutreachModel.updateOne({ id: item.id }, { $setOnInsert: item }, { upsert: true });
      }
      await SavedFounderModel.updateOne(
        { userId: DEMO_USER.id, founderId: 'fnd_karan' },
        {
          $setOnInsert: {
            id: 'sav_demo_1',
            userId: DEMO_USER.id,
            founderId: 'fnd_karan',
            savedAt: DEMO_USER.createdAt,
          },
        },
        { upsert: true },
      );
    } else {
      // Ensure demo account is never left marked emailVerified
      await UserModel.updateOne({ id: DEMO_USER.id }, { $set: { emailVerified: false } });
    }
  } else {
    readLocalDb();
  }
}

function stripMongoInternals<T>(value: unknown): T {
  if (value && typeof value === 'object') {
    const raw =
      'toObject' in value && typeof (value as { toObject: () => unknown }).toObject === 'function'
        ? (value as { toObject: () => Record<string, unknown> }).toObject()
        : (value as Record<string, unknown>);
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k === '_id' || k === '__v' || k === 'normalizedName') continue;
      cleaned[k] = v;
    }
    return cleaned as T;
  }
  return value as T;
}

export const store = {
  // --- Users ---
  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ email: normalized }).lean();
      return doc ? stripMongoInternals<UserRecord>(doc) : null;
    }
    const db = readLocalDb();
    return db.users.find((u) => u.email.toLowerCase() === normalized) || null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ id }).lean();
      return doc ? stripMongoInternals<UserRecord>(doc) : null;
    }
    const db = readLocalDb();
    return db.users.find((u) => u.id === id) || null;
  },

  async findUserByVerificationTokenHash(tokenHash: string): Promise<UserRecord | null> {
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ emailVerificationTokenHash: tokenHash }).lean();
      return doc ? stripMongoInternals<UserRecord>(doc) : null;
    }
    const db = readLocalDb();
    return db.users.find((u) => u.emailVerificationTokenHash === tokenHash) || null;
  },

  async createUser(user: UserRecord): Promise<UserRecord> {
    const safeUser: UserRecord = {
      ...user,
      emailVerified: user.isDemo ? false : Boolean(user.emailVerified),
    };
    if (isMongoConnected()) {
      const doc = await UserModel.create(safeUser);
      return stripMongoInternals<UserRecord>(doc);
    }
    const db = readLocalDb();
    db.users.push(safeUser);
    writeLocalDb(db);
    return safeUser;
  },

  async updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await UserModel.findOneAndUpdate(
        { id },
        { $set: { ...patch, updatedAt: now } },
        { new: true },
      ).lean();
      return doc ? stripMongoInternals<UserRecord>(doc) : null;
    }
    const db = readLocalDb();
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    db.users[idx] = { ...db.users[idx], ...patch, updatedAt: now };
    writeLocalDb(db);
    return db.users[idx];
  },

  // --- Startups ---
  async listStartups(): Promise<StartupRecord[]> {
    if (isMongoConnected()) {
      const docs = await StartupModel.find({}).lean();
      return docs.map((d) => stripMongoInternals<StartupRecord>(d));
    }
    return [...readLocalDb().startups];
  },

  async findStartupById(id: string): Promise<StartupRecord | null> {
    if (isMongoConnected()) {
      const doc = await StartupModel.findOne({ id }).lean();
      return doc ? stripMongoInternals<StartupRecord>(doc) : null;
    }
    return readLocalDb().startups.find((s) => s.id === id) || null;
  },

  async findStartupByName(name: string): Promise<StartupRecord | null> {
    const normalized = name.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await StartupModel.findOne({ normalizedName: normalized }).lean();
      if (doc) return stripMongoInternals<StartupRecord>(doc);
      const all = await StartupModel.find({}).lean();
      const match = all.find((s) => String(s.name || '').trim().toLowerCase() === normalized);
      return match ? stripMongoInternals<StartupRecord>(match) : null;
    }
    return readLocalDb().startups.find((s) => s.name.trim().toLowerCase() === normalized) || null;
  },

  async createStartup(startup: StartupRecord): Promise<StartupRecord> {
    const normalizedName = startup.name.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await StartupModel.create({ ...startup, normalizedName });
      return stripMongoInternals<StartupRecord>(doc);
    }
    const db = readLocalDb();
    db.startups.unshift(startup);
    writeLocalDb(db);
    return startup;
  },

  async updateStartup(id: string, patch: Partial<StartupRecord>): Promise<StartupRecord | null> {
    const mongoPatch: Record<string, unknown> = { ...patch };
    if (typeof patch.name === 'string' && patch.name.trim()) {
      mongoPatch.normalizedName = patch.name.trim().toLowerCase();
    }
    if (isMongoConnected()) {
      const doc = await StartupModel.findOneAndUpdate({ id }, { $set: mongoPatch }, { new: true }).lean();
      return doc ? stripMongoInternals<StartupRecord>(doc) : null;
    }
    const db = readLocalDb();
    const idx = db.startups.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    db.startups[idx] = { ...db.startups[idx], ...patch };
    writeLocalDb(db);
    return db.startups[idx];
  },

  // --- Founders ---
  async listFounders(): Promise<FounderRecord[]> {
    if (isMongoConnected()) {
      const docs = await FounderModel.find({}).lean();
      return docs.map((d) => stripMongoInternals<FounderRecord>(d));
    }
    return [...readLocalDb().founders];
  },

  async findFounderById(id: string): Promise<FounderRecord | null> {
    if (isMongoConnected()) {
      const doc = await FounderModel.findOne({ id }).lean();
      return doc ? stripMongoInternals<FounderRecord>(doc) : null;
    }
    return readLocalDb().founders.find((f) => f.id === id) || null;
  },

  async findFounderByCompanyAndName(companyId: string, name: string): Promise<FounderRecord | null> {
    const normalized = name.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await FounderModel.findOne({ companyId, normalizedName: normalized }).lean();
      if (doc) return stripMongoInternals<FounderRecord>(doc);
      const all = await FounderModel.find({ companyId }).lean();
      const match = all.find((f) => String(f.name || '').trim().toLowerCase() === normalized);
      return match ? stripMongoInternals<FounderRecord>(match) : null;
    }
    return (
      readLocalDb().founders.find(
        (f) => f.companyId === companyId && f.name.trim().toLowerCase() === normalized,
      ) || null
    );
  },

  async createFounder(founder: FounderRecord): Promise<FounderRecord> {
    const normalizedName = founder.name.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await FounderModel.create({ ...founder, normalizedName });
      return stripMongoInternals<FounderRecord>(doc);
    }
    const db = readLocalDb();
    db.founders.unshift(founder);
    writeLocalDb(db);
    return founder;
  },

  async updateFounder(id: string, patch: Partial<FounderRecord>): Promise<FounderRecord | null> {
    const mongoPatch: Record<string, unknown> = { ...patch };
    if (typeof patch.name === 'string' && patch.name.trim()) {
      mongoPatch.normalizedName = patch.name.trim().toLowerCase();
    }
    if (isMongoConnected()) {
      const doc = await FounderModel.findOneAndUpdate({ id }, { $set: mongoPatch }, { new: true }).lean();
      return doc ? stripMongoInternals<FounderRecord>(doc) : null;
    }
    const db = readLocalDb();
    const idx = db.founders.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    db.founders[idx] = { ...db.founders[idx], ...patch };
    writeLocalDb(db);
    return db.founders[idx];
  },

  // --- Outreach ---
  async listOutreachByUser(userId: string): Promise<OutreachRecord[]> {
    if (isMongoConnected()) {
      const docs = await OutreachModel.find({ userId }).sort({ updatedAt: -1 }).lean();
      return docs.map((d) => stripMongoInternals<OutreachRecord>(d));
    }
    return readLocalDb()
      .outreach.filter((o) => o.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async findOutreachById(id: string, userId: string): Promise<OutreachRecord | null> {
    if (isMongoConnected()) {
      const doc = await OutreachModel.findOne({ id, userId }).lean();
      return doc ? stripMongoInternals<OutreachRecord>(doc) : null;
    }
    return readLocalDb().outreach.find((o) => o.id === id && o.userId === userId) || null;
  },

  async createOutreach(record: OutreachRecord): Promise<OutreachRecord> {
    if (isMongoConnected()) {
      const doc = await OutreachModel.create(record);
      return stripMongoInternals<OutreachRecord>(doc);
    }
    const db = readLocalDb();
    db.outreach.unshift(record);
    writeLocalDb(db);
    return record;
  },

  async updateOutreach(
    id: string,
    userId: string,
    patch: Partial<OutreachRecord>,
  ): Promise<OutreachRecord | null> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await OutreachModel.findOneAndUpdate(
        { id, userId },
        { $set: { ...patch, updatedAt: now } },
        { new: true },
      ).lean();
      return doc ? stripMongoInternals<OutreachRecord>(doc) : null;
    }
    const db = readLocalDb();
    const idx = db.outreach.findIndex((o) => o.id === id && o.userId === userId);
    if (idx === -1) return null;
    db.outreach[idx] = { ...db.outreach[idx], ...patch, updatedAt: now };
    writeLocalDb(db);
    return db.outreach[idx];
  },

  async deleteOutreach(id: string, userId: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await OutreachModel.deleteOne({ id, userId });
      return res.deletedCount > 0;
    }
    const db = readLocalDb();
    const before = db.outreach.length;
    db.outreach = db.outreach.filter((o) => !(o.id === id && o.userId === userId));
    if (db.outreach.length !== before) {
      writeLocalDb(db);
      return true;
    }
    return false;
  },

  // --- Saved Founders ---
  async listSavedFounders(userId: string): Promise<SavedFounderRecord[]> {
    if (isMongoConnected()) {
      const docs = await SavedFounderModel.find({ userId }).lean();
      return docs.map((d) => stripMongoInternals<SavedFounderRecord>(d));
    }
    return readLocalDb().savedFounders.filter((s) => s.userId === userId);
  },

  async toggleSavedFounder(userId: string, founderId: string): Promise<{ saved: boolean }> {
    if (isMongoConnected()) {
      const existing = await SavedFounderModel.findOne({ userId, founderId });
      if (existing) {
        await SavedFounderModel.deleteOne({ id: existing.id });
        return { saved: false };
      }
      await SavedFounderModel.create({
        id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId,
        founderId,
        savedAt: new Date().toISOString(),
      });
      return { saved: true };
    }
    const db = readLocalDb();
    const idx = db.savedFounders.findIndex((s) => s.userId === userId && s.founderId === founderId);
    if (idx !== -1) {
      db.savedFounders.splice(idx, 1);
      writeLocalDb(db);
      return { saved: false };
    }
    db.savedFounders.unshift({
      id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId,
      founderId,
      savedAt: new Date().toISOString(),
    });
    writeLocalDb(db);
    return { saved: true };
  },

  // --- Search History ---
  async listSearchHistory(userId: string): Promise<SearchHistoryRecord[]> {
    if (isMongoConnected()) {
      const docs = await SearchHistoryModel.find({ userId }).sort({ createdAt: -1 }).limit(10).lean();
      return docs.map((d) => stripMongoInternals<SearchHistoryRecord>(d));
    }
    return readLocalDb()
      .searchHistory.filter((s) => s.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 10);
  },

  async addSearchHistory(entry: SearchHistoryRecord): Promise<void> {
    if (isMongoConnected()) {
      await SearchHistoryModel.create(entry);
      return;
    }
    const db = readLocalDb();
    db.searchHistory.unshift(entry);
    db.searchHistory = db.searchHistory.slice(0, 40);
    writeLocalDb(db);
  },
};
