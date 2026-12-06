import { describe, expect, it } from 'vitest';
import {
  computeMatchTrend,
  computeOverview,
  computeReceiveAnalytics,
  computeServeAnalytics,
  computeStrokeAndRallyAnalytics,
  filterDataset,
  formatPct,
  safeRate,
} from './engine';
import { generateTechnicalReport } from './report';
import { buildDemoDataset } from '../data/demoData';
import type { MatchRecord, PointRecord } from '../types/domain';

describe('safeRate & zero-denominator handling', () => {
  it('returns null on zero or negative denominators', () => {
    expect(safeRate(0, 0)).toBeNull();
    expect(safeRate(5, 0)).toBeNull();
    expect(safeRate(2, -1)).toBeNull();
    expect(formatPct(null)).toBe('—');
  });

  it('handles empty datasets without NaN or Infinity', () => {
    const overview = computeOverview([], []);
    expect(overview.matchWinRate).toBeNull();
    expect(overview.serveRoundWinRate).toBeNull();
    expect(overview.receiveRoundWinRate).toBeNull();

    const serve = computeServeAnalytics([]);
    expect(serve.totalServes).toBe(0);
    expect(serve.faultRate).toBeNull();
    expect(serve.thirdBallSuccessRate).toBeNull();

    const receive = computeReceiveAnalytics([]);
    expect(receive.totalReceives).toBe(0);
    expect(receive.errorRate).toBeNull();

    const stroke = computeStrokeAndRallyAnalytics([]);
    expect(stroke.totalStrokeRecords).toBe(0);
    expect(stroke.forehand.executionSuccessRate).toBeNull();
    expect(stroke.backhand.finalPointWinRate).toBeNull();
  });
});

describe('statistical definition separation (executionSuccess vs directWin vs finalPointWin)', () => {
  it('strictly distinguishes executionSuccessRate, directWinRate, activeErrorRate, and finalPointWinRate', () => {
    const points: PointRecord[] = [
      // 1. Direct win with 正手弧圈 -> success=Y, directWin=Y, error=N, finalWin=Y
      {
        id: 'p1',
        matchId: 'm1',
        gameNumber: 1,
        pointIndex: 1,
        recordMode: 'detailed',
        server: 'self',
        thirdBallTechnique: '正手弧圈',
        thirdBallOutcome: 'direct_win',
        winner: 'self',
        pointOutcomeType: 'active_win',
        createdAt: '2026-11-01T00:00:00Z',
      },
      // 2. In-play with 正手弧圈, later WON the point -> success=Y, directWin=N, error=N, finalWin=Y
      {
        id: 'p2',
        matchId: 'm1',
        gameNumber: 1,
        pointIndex: 2,
        recordMode: 'detailed',
        server: 'self',
        thirdBallTechnique: '正手弧圈',
        thirdBallOutcome: 'in_play',
        winner: 'self',
        pointOutcomeType: 'opponent_error',
        createdAt: '2026-11-01T00:01:00Z',
      },
      // 3. In-play with 正手弧圈, later LOST the point -> success=Y, directWin=N, error=N, finalWin=N
      {
        id: 'p3',
        matchId: 'm1',
        gameNumber: 1,
        pointIndex: 3,
        recordMode: 'detailed',
        server: 'self',
        thirdBallTechnique: '正手弧圈',
        thirdBallOutcome: 'in_play',
        winner: 'opponent',
        pointOutcomeType: 'passive_loss',
        createdAt: '2026-11-01T00:02:00Z',
      },
      // 4. Error with 正手弧圈 -> success=N, directWin=N, error=Y, finalWin=N
      {
        id: 'p4',
        matchId: 'm1',
        gameNumber: 1,
        pointIndex: 4,
        recordMode: 'detailed',
        server: 'self',
        thirdBallTechnique: '正手弧圈',
        thirdBallOutcome: 'error',
        winner: 'opponent',
        pointOutcomeType: 'active_error',
        createdAt: '2026-11-01T00:03:00Z',
      },
    ];

    const analytics = computeStrokeAndRallyAnalytics(points);
    const fhLoop = analytics.techniques.find((t) => t.technique === '正手弧圈');
    expect(fhLoop).toBeDefined();
    expect(fhLoop!.attempts).toBe(4);
    // 3/4 = 75% execution success (direct_win + 2 in_play)
    expect(fhLoop!.executionSuccessRate).toBeCloseTo(0.75, 5);
    // 1/4 = 25% direct win
    expect(fhLoop!.directWinRate).toBeCloseTo(0.25, 5);
    // 1/4 = 25% active error
    expect(fhLoop!.activeErrorRate).toBeCloseTo(0.25, 5);
    // 2/4 = 50% final point win
    expect(fhLoop!.finalPointWinRate).toBeCloseTo(0.5, 5);
  });
});

describe('serve, receive, filter, and report analytics on demo dataset', () => {
  const demo = buildDemoDataset();

  it('excludes demo data by default when includeDemo is false', () => {
    const filtered = filterDataset(demo.matches, demo.points, { includeDemo: false });
    expect(filtered.matches.length).toBe(0);
    expect(filtered.points.length).toBe(0);
  });

  it('computes consistent serve & receive totals that sum to total points', () => {
    const filtered = filterDataset(demo.matches, demo.points, { includeDemo: true });
    const overview = computeOverview(filtered.matches, filtered.points);
    const serve = computeServeAnalytics(filtered.points);
    const receive = computeReceiveAnalytics(filtered.points);

    expect(serve.totalServes + receive.totalReceives).toBe(overview.totalPoints);
    const placementSum = serve.placementGrid.reduce((acc, z) => acc + z.count, 0);
    expect(placementSum).toBe(serve.totalServes);
    expect(serve.byServeType.length).toBeGreaterThan(0);
    expect(receive.byTechnique.length).toBeGreaterThan(0);
    expect(receive.relations.length).toBeGreaterThan(0);
  });

  it('computes chronological trend correctly', () => {
    const trend = computeMatchTrend(demo.matches, demo.points);
    expect(trend.length).toBe(5);
    expect(trend[0].date <= trend[4].date).toBe(true);
    expect(trend[4].cumulativeWinRate).toBeCloseTo(3 / 5, 5);
  });

  it('flags insufficient data gracefully when sample size is small', () => {
    const oneMatch: MatchRecord[] = [demo.matches[0]];
    const twoPoints: PointRecord[] = demo.points.slice(0, 2);
    const report = generateTechnicalReport(oneMatch, twoPoints);
    expect(report.hasSufficientData).toBe(false);
    expect(report.sampleNotice).toBeTruthy();
    expect(report.balanceAssessment.severity).toBe('insufficient');
    expect(report.trendAssessment.severity).toBe('insufficient');
  });

  it('generates evidence-backed report with recommendations when data is sufficient', () => {
    const report = generateTechnicalReport(demo.matches, demo.points);
    expect(report.hasSufficientData).toBe(true);
    expect(report.sampleNotice).toBeNull();
    expect(report.strengths.length).toBeGreaterThan(0);
    expect(report.lossCauses.length).toBeGreaterThan(0);
    expect(report.recommendations.length).toBeGreaterThan(0);
    for (const item of report.strengths) {
      expect(item.sampleSize).toBeGreaterThan(0);
      expect(item.evidence.length).toBeGreaterThan(0);
    }
  });
});
