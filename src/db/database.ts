import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  ExportBundle,
  MatchRecord,
  PlayerProfile,
  PointRecord,
  TrainingSession,
} from '../types/domain';
import { createDefaultProfile } from '../constants/tableTennis';

export class PingPongLabDB extends Dexie {
  profiles!: EntityTable<PlayerProfile, 'id'>;
  matches!: EntityTable<MatchRecord, 'id'>;
  points!: EntityTable<PointRecord, 'id'>;
  trainings!: EntityTable<TrainingSession, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;

  constructor(name = 'PingPongLabDB') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      matches: 'id, date, opponent, matchType, result, isDemo',
      points: 'id, matchId, [matchId+gameNumber], server, winner, isDemo',
      trainings: 'id, date, drillType, isDemo',
      settings: 'id',
    });
  }
}

export const db = new PingPongLabDB();

export function createDefaultSettings(): AppSettings {
  return {
    id: 'default',
    theme: 'light',
    defaultRecordMode: 'quick',
    showDemoData: false,
  };
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export class DataRepository {
  private database: PingPongLabDB;

  constructor(database: PingPongLabDB = db) {
    this.database = database;
  }

  async getProfile(): Promise<PlayerProfile> {
    const existing = await this.database.profiles.get('default');
    if (existing) return existing;
    const def = createDefaultProfile();
    await this.database.profiles.put(def);
    return def;
  }

  async saveProfile(profile: PlayerProfile): Promise<PlayerProfile> {
    const updated: PlayerProfile = {
      ...profile,
      id: 'default',
      name: profile.name.trim() || '未命名球友',
      updatedAt: new Date().toISOString(),
    };
    await this.database.profiles.put(updated);
    return updated;
  }

  async getSettings(): Promise<AppSettings> {
    const existing = await this.database.settings.get('default');
    if (existing) return existing;
    const def = createDefaultSettings();
    await this.database.settings.put(def);
    return def;
  }

  async saveSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
    const updated: AppSettings = { ...current, ...settings, id: 'default' };
    await this.database.settings.put(updated);
    return updated;
  }

  async listMatches(): Promise<MatchRecord[]> {
    const all = await this.database.matches.toArray();
    return all.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  async saveMatch(match: MatchRecord): Promise<MatchRecord> {
    const sanitized = sanitizeMatch(match);
    await this.database.matches.put(sanitized);
    return sanitized;
  }

  async deleteMatch(matchId: string): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.matches,
      this.database.points,
      async () => {
        await this.database.points.where('matchId').equals(matchId).delete();
        await this.database.matches.delete(matchId);
      },
    );
  }

  async listPoints(matchId?: string): Promise<PointRecord[]> {
    const rows = matchId
      ? await this.database.points.where('matchId').equals(matchId).toArray()
      : await this.database.points.toArray();
    return rows.sort((a, b) => {
      if (a.matchId !== b.matchId) return a.matchId.localeCompare(b.matchId);
      if (a.gameNumber !== b.gameNumber) return a.gameNumber - b.gameNumber;
      return a.pointIndex - b.pointIndex;
    });
  }

  async savePoint(point: PointRecord): Promise<PointRecord> {
    const sanitized: PointRecord = {
      ...point,
      gameNumber: Math.max(1, Math.floor(point.gameNumber || 1)),
      pointIndex: Math.max(1, Math.floor(point.pointIndex || 1)),
    };
    await this.database.points.put(sanitized);
    return sanitized;
  }

  async deletePoint(pointId: string): Promise<void> {
    await this.database.points.delete(pointId);
  }

  async listTrainings(): Promise<TrainingSession[]> {
    const all = await this.database.trainings.toArray();
    return all.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  async saveTraining(session: TrainingSession): Promise<TrainingSession> {
    const totalAttempts = Math.max(0, Math.floor(session.totalAttempts || 0));
    const successCount = Math.min(
      totalAttempts,
      Math.max(0, Math.floor(session.successCount || 0)),
    );
    const successRate = totalAttempts > 0 ? successCount / totalAttempts : 0;
    const sanitized: TrainingSession = {
      ...session,
      title: session.title.trim() || '专项训练',
      totalAttempts,
      successCount,
      successRate,
    };
    await this.database.trainings.put(sanitized);
    return sanitized;
  }

  async deleteTraining(id: string): Promise<void> {
    await this.database.trainings.delete(id);
  }

  async loadDemoData(demo: {
    matches: MatchRecord[];
    points: PointRecord[];
    trainings: TrainingSession[];
  }): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.matches,
      this.database.points,
      this.database.trainings,
      this.database.settings,
      async () => {
        await this.database.matches.bulkPut(demo.matches);
        await this.database.points.bulkPut(demo.points);
        await this.database.trainings.bulkPut(demo.trainings);
        const current = await this.database.settings.get('default');
        await this.database.settings.put({
          ...(current ?? createDefaultSettings()),
          id: 'default',
          showDemoData: true,
        });
      },
    );
  }

  async clearDemoData(): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.matches,
      this.database.points,
      this.database.trainings,
      this.database.settings,
      async () => {
        const demoMatches = (await this.database.matches.toArray())
          .filter((m) => m.isDemo)
          .map((m) => m.id);
        const demoPoints = (await this.database.points.toArray())
          .filter((p) => p.isDemo)
          .map((p) => p.id);
        const demoTrainings = (await this.database.trainings.toArray())
          .filter((t) => t.isDemo)
          .map((t) => t.id);

        if (demoMatches.length) await this.database.matches.bulkDelete(demoMatches);
        if (demoPoints.length) await this.database.points.bulkDelete(demoPoints);
        if (demoTrainings.length) await this.database.trainings.bulkDelete(demoTrainings);

        const current = await this.database.settings.get('default');
        if (current) {
          await this.database.settings.put({ ...current, showDemoData: false });
        }
      },
    );
  }

  async clearAllUserData(): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.matches,
      this.database.points,
      this.database.trainings,
      async () => {
        await this.database.matches.clear();
        await this.database.points.clear();
        await this.database.trainings.clear();
      },
    );
  }

  async exportBundle(): Promise<ExportBundle> {
    const [profile, matches, points, trainings, settings] = await Promise.all([
      this.getProfile(),
      this.listMatches(),
      this.listPoints(),
      this.listTrainings(),
      this.getSettings(),
    ]);
    return {
      schemaVersion: 1,
      appName: 'PingPong Lab',
      exportedAt: new Date().toISOString(),
      profile,
      matches,
      points,
      trainings,
      settings,
    };
  }

  async importBundle(
    bundle: ExportBundle,
    mode: 'replace' | 'merge',
  ): Promise<{ matchesImported: number; pointsImported: number; trainingsImported: number }> {
    const uniqueMatches = deduplicateById(bundle.matches.map(sanitizeMatch));
    const validMatchIds = new Set(uniqueMatches.map((m) => m.id));

    if (mode === 'merge') {
      const existingMatches = await this.database.matches.toArray();
      existingMatches.forEach((m) => validMatchIds.add(m.id));
    }

    const uniquePoints = deduplicateById(bundle.points).filter((p) =>
      validMatchIds.has(p.matchId),
    );
    const uniqueTrainings = deduplicateById(bundle.trainings).map((t) => {
      const totalAttempts = Math.max(0, Math.floor(t.totalAttempts || 0));
      const successCount = Math.min(totalAttempts, Math.max(0, Math.floor(t.successCount || 0)));
      return {
        ...t,
        totalAttempts,
        successCount,
        successRate: totalAttempts > 0 ? successCount / totalAttempts : 0,
      };
    });

    await this.database.transaction(
      'rw',
      this.database.profiles,
      this.database.matches,
      this.database.points,
      this.database.trainings,
      this.database.settings,
      async () => {
        if (mode === 'replace') {
          await this.database.matches.clear();
          await this.database.points.clear();
          await this.database.trainings.clear();
          await this.database.profiles.put({ ...bundle.profile, id: 'default' });
          if (bundle.settings) {
            await this.database.settings.put({ ...bundle.settings, id: 'default' });
          }
        } else {
          // merge mode: update profile only if current is still untouched default
          const current = await this.database.profiles.get('default');
          if (!current || current.name === '未命名球友') {
            await this.database.profiles.put({ ...bundle.profile, id: 'default' });
          }
        }
        if (uniqueMatches.length) await this.database.matches.bulkPut(uniqueMatches);
        if (uniquePoints.length) await this.database.points.bulkPut(uniquePoints);
        if (uniqueTrainings.length) await this.database.trainings.bulkPut(uniqueTrainings);
      },
    );

    return {
      matchesImported: uniqueMatches.length,
      pointsImported: uniquePoints.length,
      trainingsImported: uniqueTrainings.length,
    };
  }
}

export function sanitizeMatch(match: MatchRecord): MatchRecord {
  const games = (match.games || []).map((g, idx) => ({
    gameNumber: Math.max(1, Math.floor(g.gameNumber || idx + 1)),
    selfScore: Math.max(0, Math.floor(g.selfScore || 0)),
    opponentScore: Math.max(0, Math.floor(g.opponentScore || 0)),
  }));

  let selfGamesWon = match.selfGamesWon;
  let opponentGamesWon = match.opponentGamesWon;
  if (games.length > 0) {
    selfGamesWon = games.filter((g) => g.selfScore > g.opponentScore).length;
    opponentGamesWon = games.filter((g) => g.opponentScore > g.selfScore).length;
  } else {
    selfGamesWon = Math.max(0, Math.floor(selfGamesWon || 0));
    opponentGamesWon = Math.max(0, Math.floor(opponentGamesWon || 0));
  }

  const result: 'win' | 'loss' =
    selfGamesWon !== opponentGamesWon
      ? selfGamesWon > opponentGamesWon
        ? 'win'
        : 'loss'
      : match.result === 'win'
        ? 'win'
        : 'loss';

  return {
    ...match,
    opponent: match.opponent.trim() || '未知对手',
    games,
    selfGamesWon,
    opponentGamesWon,
    result,
    updatedAt: new Date().toISOString(),
  };
}

function deduplicateById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    if (item && typeof item.id === 'string' && item.id.trim()) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export const repository = new DataRepository(db);
