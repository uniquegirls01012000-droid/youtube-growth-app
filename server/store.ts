import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {UserProfile, WorkspaceState} from '../src/types.ts';

interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

interface DatabaseSchema {
  version: number;
  users: Record<string, StoredUser>;
  sessions: Record<string, StoredSession>;
  workspaces: Record<string, WorkspaceState>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store file path configuration.');
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function createEmptyDb(): DatabaseSchema {
  return {
    version: 1,
    users: {},
    sessions: {},
    workspaces: {},
  };
}

class FileBackedRepository {
  private db: DatabaseSchema;

  constructor() {
    this.db = this.loadFromDisk();
  }

  private loadFromDisk(): DatabaseSchema {
    try {
      if (!fs.existsSync(STORE_PATH)) {
        return createEmptyDb();
      }
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      return {
        version: 1,
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
        workspaces: parsed.workspaces && typeof parsed.workspaces === 'object' ? parsed.workspaces : {},
      };
    } catch {
      return createEmptyDb();
    }
  }

  private saveToDisk(): void {
    fs.mkdirSync(DATA_DIR, {recursive: true});
    const tmpPath = path.resolve(DATA_DIR, `store.${process.pid}.tmp`);
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid temporary store path.');
    }
    fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private hashPassword(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }

  private toUserProfile(user: StoredUser): UserProfile {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    };
  }

  registerUser(
    name: string,
    email: string,
    password: string,
    initialWorkspace?: WorkspaceState,
  ): {user: UserProfile; token: string} | {error: string} {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = Object.values(this.db.users).find((u) => u.email === normalizedEmail);
    if (existing) {
      return {error: 'EMAIL_EXISTS'};
    }

    const userId = `usr_${crypto.randomBytes(10).toString('hex')}`;
    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = this.hashPassword(password, passwordSalt);
    const now = new Date().toISOString();

    const storedUser: StoredUser = {
      id: userId,
      name: name.trim(),
      email: normalizedEmail,
      passwordSalt,
      passwordHash,
      createdAt: now,
    };

    this.db.users[userId] = storedUser;
    if (initialWorkspace) {
      this.db.workspaces[userId] = initialWorkspace;
    }

    const token = this.createSession(userId);
    this.saveToDisk();
    return {user: this.toUserProfile(storedUser), token};
  }

  loginUser(email: string, password: string): {user: UserProfile; token: string} | {error: string} {
    const normalizedEmail = email.trim().toLowerCase();
    const user = Object.values(this.db.users).find((u) => u.email === normalizedEmail);
    if (!user) {
      return {error: 'INVALID_CREDENTIALS'};
    }

    const candidateHash = Buffer.from(this.hashPassword(password, user.passwordSalt), 'hex');
    const storedHash = Buffer.from(user.passwordHash, 'hex');
    if (
      candidateHash.length !== storedHash.length ||
      !crypto.timingSafeEqual(candidateHash, storedHash)
    ) {
      return {error: 'INVALID_CREDENTIALS'};
    }

    const token = this.createSession(user.id);
    this.saveToDisk();
    return {user: this.toUserProfile(user), token};
  }

  private createSession(userId: string): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const now = Date.now();
    this.db.sessions[tokenHash] = {
      tokenHash,
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
    };
    return rawToken;
  }

  verifySession(rawToken: string): UserProfile | null {
    if (!rawToken || rawToken.length < 32) return null;
    const tokenHash = this.hashToken(rawToken);
    const session = this.db.sessions[tokenHash];
    if (!session) return null;

    if (Date.parse(session.expiresAt) < Date.now()) {
      delete this.db.sessions[tokenHash];
      this.saveToDisk();
      return null;
    }

    const user = this.db.users[session.userId];
    if (!user) return null;
    return this.toUserProfile(user);
  }

  revokeSession(rawToken: string): void {
    const tokenHash = this.hashToken(rawToken);
    if (this.db.sessions[tokenHash]) {
      delete this.db.sessions[tokenHash];
      this.saveToDisk();
    }
  }

  getWorkspace(userId: string): WorkspaceState | null {
    return this.db.workspaces[userId] ?? null;
  }

  saveWorkspace(userId: string, workspace: WorkspaceState): void {
    this.db.workspaces[userId] = workspace;
    this.saveToDisk();
  }
}

export const repository = new FileBackedRepository();
