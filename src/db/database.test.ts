import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataRepository, PingPongLabDB } from './database';
import { validateImportBundle } from './validation';
import { matchesToCsv, pointsToCsv, trainingsToCsv } from './exportUtils';
import { buildDemoDataset } from '../data/demoData';
import type { MatchRecord, PointRecord, TrainingSession } from '../types/domain';

describe('IndexedDB persistence, validation, and export', () => {
  let testDb: PingPongLabDB;
  let repo: DataRepository;

  beforeEach(() => {
    testDb = new PingPongLabDB(`PingPongLabTest_${Date.now()}_${Math.random()}`);
    repo = new DataRepository(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('persists profile, matches, points, and cascades match deletion', async () => {
    const profile = await repo.getProfile();
    await repo.saveProfile({ ...profile, name: '测试球手', handedness: 'left', grip: 'penhold_rpb' });
    const loadedProfile = await repo.getProfile();
    expect(loadedProfile.name).toBe('测试球手');
    expect(loadedProfile.handedness).toBe('left');
    expect(loadedProfile.grip).toBe('penhold_rpb');

    const match: MatchRecord = {
      id: 'm_1',
      date: '2026-11-20',
      opponent: '王强',
      matchType: 'club_league',
      format: 'bo3',
      games: [
        { gameNumber: 1, selfScore: 11, opponentScore: 8 },
        { gameNumber: 2, selfScore: 11, opponentScore: 9 },
      ],
      selfGamesWon: 2,
      opponentGamesWon: 0,
      result: 'win',
      notes: '发球占优',
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-11-20T10:00:00Z',
    };
    await repo.saveMatch(match);

    const point: PointRecord = {
      id: 'pt_1',
      matchId: 'm_1',
      gameNumber: 1,
      pointIndex: 1,
      recordMode: 'quick',
      server: 'self',
      winner: 'self',
      pointOutcomeType: 'active_win',
      createdAt: '2026-11-20T10:01:00Z',
    };
    await repo.savePoint(point);

    expect((await repo.listMatches()).length).toBe(1);
    expect((await repo.listPoints('m_1')).length).toBe(1);

    await repo.deleteMatch('m_1');
    expect((await repo.listMatches()).length).toBe(0);
    expect((await repo.listPoints('m_1')).length).toBe(0);
  });

  it('clamps invalid training counts and guards zero attempts', async () => {
    const session: TrainingSession = {
      id: 't_1',
      date: '2026-11-21',
      drillType: 'serve_spin_random',
      title: '随机旋转发球',
      totalAttempts: 10,
      successCount: 15, // exceeds totalAttempts -> should clamp to 10
      successRate: 1.5,
      notes: '',
      createdAt: '2026-11-21T10:00:00Z',
    };
    const saved = await repo.saveTraining(session);
    expect(saved.successCount).toBe(10);
    expect(saved.successRate).toBe(1);

    const zeroSession = await repo.saveTraining({
      ...session,
      id: 't_2',
      totalAttempts: 0,
      successCount: 0,
      successRate: 0,
    });
    expect(zeroSession.successRate).toBe(0);
  });

  it('keeps demo data isolated and clears demo records without affecting real records', async () => {
    const realMatch: MatchRecord = {
      id: 'real_m_1',
      date: '2026-12-01',
      opponent: '真实对手',
      matchType: 'official',
      format: 'bo5',
      games: [{ gameNumber: 1, selfScore: 11, opponentScore: 6 }],
      selfGamesWon: 1,
      opponentGamesWon: 0,
      result: 'win',
      notes: '',
      isDemo: false,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    };
    await repo.saveMatch(realMatch);

    const demo = buildDemoDataset();
    await repo.loadDemoData(demo);
    expect((await repo.listMatches()).length).toBe(1 + demo.matches.length);

    await repo.clearDemoData();
    const remaining = await repo.listMatches();
    expect(remaining.length).toBe(1);
    expect(remaining[0].id).toBe('real_m_1');
  });

  it('validates JSON backup bundles and supports round-trip export/import', async () => {
    const demo = buildDemoDataset();
    await repo.loadDemoData(demo);
    const bundle = await repo.exportBundle();

    const validation = validateImportBundle(bundle);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toEqual([]);

    // Test invalid input rejection
    const badResult = validateImportBundle({ appName: 'OtherApp', schemaVersion: 99 });
    expect(badResult.valid).toBe(false);
    expect(badResult.errors.length).toBeGreaterThan(0);

    // Import into clean repository
    await repo.clearAllUserData();
    expect((await repo.listMatches()).length).toBe(0);

    const stats = await repo.importBundle(validation.bundle!, 'replace');
    expect(stats.matchesImported).toBe(demo.matches.length);
    expect(stats.pointsImported).toBe(demo.points.length);
    expect(stats.trainingsImported).toBe(demo.trainings.length);
  });

  it('exports valid UTF-8 BOM CSV files with proper quoting', () => {
    const demo = buildDemoDataset();
    const mCsv = matchesToCsv(demo.matches);
    const pCsv = pointsToCsv(demo.points, demo.matches);
    const tCsv = trainingsToCsv(demo.trainings);

    expect(mCsv.startsWith('\uFEFF')).toBe(true);
    expect(mCsv).toContain('林晓峰（演示）');
    expect(pCsv).toContain('勾手发球');
    expect(tCsv).toContain('随机发球落点训练');
  });
});
