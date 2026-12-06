import type {
  MatchRecord,
  MatchType,
  PlayerProfile,
  PointOutcomeType,
  PointRecord,
  RallyStage,
  SpinType,
  TableDepth,
  TableSide,
  TechniqueSide,
  TrainingSession,
} from '../types/domain';
import {
  inferTechniqueSide,
  RALLY_STAGE_LABELS,
  SPIN_LABELS,
  TABLE_DEPTH_SHORT_LABELS,
  TABLE_SIDE_LABELS,
} from '../constants/tableTennis';

export interface AnalyticsFilter {
  opponent?: string; // '' or undefined = all
  dateFrom?: string;
  dateTo?: string;
  matchType?: MatchType | 'all';
  phaseFilter?: 'all' | 'key_points' | 'early_games' | 'late_games';
  includeDemo?: boolean;
}

export function safeRate(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  if (!Number.isFinite(numerator) || numerator < 0) return 0;
  return Math.min(1, Math.max(0, numerator / denominator));
}

export function formatPct(rate: number | null, digits = 1): string {
  if (rate === null || !Number.isFinite(rate)) return '—';
  return `${(rate * 100).toFixed(digits)}%`;
}

export function filterDataset(
  matches: MatchRecord[],
  points: PointRecord[],
  filter: AnalyticsFilter = {},
): { matches: MatchRecord[]; points: PointRecord[] } {
  const filteredMatches = matches.filter((m) => {
    if (!filter.includeDemo && m.isDemo) return false;
    if (filter.opponent && m.opponent !== filter.opponent) return false;
    if (filter.matchType && filter.matchType !== 'all' && m.matchType !== filter.matchType) {
      return false;
    }
    if (filter.dateFrom && m.date < filter.dateFrom) return false;
    if (filter.dateTo && m.date > filter.dateTo) return false;
    return true;
  });

  const allowedMatchIds = new Set(filteredMatches.map((m) => m.id));
  const filteredPoints = points.filter((p) => {
    if (!filter.includeDemo && p.isDemo) return false;
    if (!allowedMatchIds.has(p.matchId)) return false;
    if (filter.phaseFilter === 'key_points' && !p.isKeyPoint) return false;
    if (filter.phaseFilter === 'early_games' && p.gameNumber > 2) return false;
    if (filter.phaseFilter === 'late_games' && p.gameNumber < 3) return false;
    return true;
  });

  return { matches: filteredMatches, points: filteredPoints };
}

export interface OverviewMetrics {
  totalMatches: number;
  matchesWon: number;
  matchesLost: number;
  matchWinRate: number | null;
  totalGames: number;
  gamesWon: number;
  gameWinRate: number | null;
  totalPoints: number;
  pointsWon: number;
  pointWinRate: number | null;
  servePointsTotal: number;
  servePointsWon: number;
  serveRoundWinRate: number | null;
  receivePointsTotal: number;
  receivePointsWon: number;
  receiveRoundWinRate: number | null;
  outcomeBreakdown: Record<PointOutcomeType, { count: number; rate: number | null }>;
}

export interface MatchTrendPoint {
  matchId: string;
  date: string;
  opponent: string;
  result: 'win' | 'loss';
  scoreLabel: string;
  cumulativeWinRate: number;
  pointWinRate: number | null;
  serveRoundWinRate: number | null;
  receiveRoundWinRate: number | null;
  recordedPoints: number;
}

export interface ServeTypeStat {
  serveType: string;
  count: number;
  usageRate: number | null;
  faultCount: number;
  faultRate: number | null;
  directWinCount: number;
  directWinRate: number | null;
  roundWinCount: number;
  roundWinRate: number | null;
  thirdBallAttempts: number;
  thirdBallSuccessRate: number | null;
}

export interface ServeSpinStat {
  spin: SpinType;
  label: string;
  count: number;
  usageRate: number | null;
  directWinRate: number | null;
  roundWinRate: number | null;
  faultRate: number | null;
}

export interface SpinPlacementCombo {
  key: string;
  spin: SpinType;
  side: TableSide;
  depth: TableDepth;
  label: string;
  count: number;
  directWinCount: number;
  directWinRate: number | null;
  roundWinCount: number;
  roundWinRate: number | null;
  faultCount: number;
  faultRate: number | null;
}

export interface PlacementZoneStat {
  side: TableSide;
  depth: TableDepth;
  label: string;
  count: number;
  usageRate: number | null;
  roundWinCount: number;
  roundWinRate: number | null;
  directWinCount: number;
  directWinRate: number | null;
}

export interface ServeAnalytics {
  totalServes: number;
  faultCount: number;
  faultRate: number | null;
  directWinCount: number;
  directWinRate: number | null;
  roundWinCount: number;
  roundWinRate: number | null;
  thirdBallAttempts: number;
  thirdBallSuccessCount: number;
  thirdBallSuccessRate: number | null;
  thirdBallDirectWinRate: number | null;
  thirdBallFinalWinRate: number | null;
  byServeType: ServeTypeStat[];
  bySpin: ServeSpinStat[];
  placementGrid: PlacementZoneStat[];
  spinPlacementCombos: SpinPlacementCombo[];
}

export interface ReceiveTechniqueStat {
  technique: string;
  count: number;
  usageRate: number | null;
  successCount: number;
  /** 技术成功率（非失误次数 / 总使用次数） */
  executionSuccessRate: number | null;
  /** 接发直接得分率 */
  directWinRate: number | null;
  /** 接发占优率（直接得分 + 占优） */
  advantageRate: number | null;
  /** 接发失误率 */
  errorRate: number | null;
  /** 使用该接发技术后的最终回合得分率 */
  finalPointWinRate: number | null;
}

export interface IncomingServeReceiveRelation {
  key: string;
  incomingSpin?: SpinType;
  incomingPlacement?: string;
  receiveTechnique: string;
  label: string;
  count: number;
  errorRate: number | null;
  finalPointWinRate: number | null;
}

export interface ReceiveAnalytics {
  totalReceives: number;
  roundWinCount: number;
  roundWinRate: number | null;
  errorCount: number;
  errorRate: number | null;
  directWinCount: number;
  directWinRate: number | null;
  advantageCount: number;
  advantageRate: number | null;
  byTechnique: ReceiveTechniqueStat[];
  byIncomingSpin: {
    spin: SpinType;
    label: string;
    count: number;
    errorRate: number | null;
    roundWinRate: number | null;
  }[];
  relations: IncomingServeReceiveRelation[];
}

/**
 * 明确区分三项统计口径：
 * - executionSuccessRate: 击球成功率 = (directWin + inPlay) / attempts
 * - directWinRate: 直接/主动得分率 = directWin / attempts
 * - activeErrorRate: 主动失误率 = activeError / attempts
 * - finalPointWinRate: 使用该技术后的最终回合得分率 = finalPointWins / attempts
 */
export interface TechniqueMetric {
  technique: string;
  side: TechniqueSide;
  attempts: number;
  usageRate: number | null;
  successCount: number;
  executionSuccessRate: number | null;
  directWinCount: number;
  directWinRate: number | null;
  activeErrorCount: number;
  activeErrorRate: number | null;
  finalPointWinCount: number;
  finalPointWinRate: number | null;
}

export interface SideComparisonMetric {
  side: 'forehand' | 'backhand';
  label: string;
  strokeAttempts: number;
  executionSuccessRate: number | null;
  directWinRate: number | null;
  activeErrorRate: number | null;
  finalPointWinRate: number | null;
  /** 点位归因统计（含快速记录 keySide） */
  attributedWins: number;
  attributedLosses: number;
  attributedWinRate: number | null;
}

export interface PhasePerformanceMetric {
  phase: 'serve_attack' | 'receive_attack' | 'rally';
  label: string;
  count: number;
  wins: number;
  winRate: number | null;
  activeWinRate: number | null;
  activeErrorRate: number | null;
}

export interface RallyStageMetric {
  stage: RallyStage;
  label: string;
  count: number;
  usageRate: number | null;
  wins: number;
  winRate: number | null;
  activeErrorRate: number | null;
}

export interface StrokeAndRallyAnalytics {
  totalStrokeRecords: number;
  techniques: TechniqueMetric[];
  forehand: SideComparisonMetric;
  backhand: SideComparisonMetric;
  byRallyStage: RallyStageMetric[];
  byPhase: PhasePerformanceMetric[];
}

export interface RadarDimension {
  key: string;
  label: string;
  score: number; // 0..100
  sampleSize: number;
  hasData: boolean;
  formulaNote: string;
}

export interface OpponentSummary {
  opponent: string;
  matches: number;
  wins: number;
  losses: number;
  winRate: number | null;
  recordedPoints: number;
  pointWinRate: number | null;
  serveRoundWinRate: number | null;
  receiveRoundWinRate: number | null;
}

export interface TrainingSummary {
  totalSessions: number;
  totalAttempts: number;
  totalSuccesses: number;
  overallSuccessRate: number | null;
  totalDurationMinutes: number;
  byDrillType: {
    drillType: string;
    sessions: number;
    attempts: number;
    successRate: number | null;
  }[];
}

export function computeOverview(
  matches: MatchRecord[],
  points: PointRecord[],
): OverviewMetrics {
  const totalMatches = matches.length;
  const matchesWon = matches.filter((m) => m.result === 'win').length;
  const matchesLost = totalMatches - matchesWon;

  let totalGames = 0;
  let gamesWon = 0;
  for (const m of matches) {
    totalGames += m.selfGamesWon + m.opponentGamesWon;
    gamesWon += m.selfGamesWon;
  }

  const totalPoints = points.length;
  const pointsWon = points.filter((p) => p.winner === 'self').length;

  const servePoints = points.filter((p) => p.server === 'self');
  const servePointsWon = servePoints.filter((p) => p.winner === 'self').length;

  const receivePoints = points.filter((p) => p.server === 'opponent');
  const receivePointsWon = receivePoints.filter((p) => p.winner === 'self').length;

  const outcomeTypes: PointOutcomeType[] = [
    'active_win',
    'active_error',
    'passive_loss',
    'opponent_error',
  ];
  const outcomeBreakdown = {} as Record<PointOutcomeType, { count: number; rate: number | null }>;
  for (const ot of outcomeTypes) {
    const count = points.filter((p) => p.pointOutcomeType === ot).length;
    outcomeBreakdown[ot] = { count, rate: safeRate(count, totalPoints) };
  }

  return {
    totalMatches,
    matchesWon,
    matchesLost,
    matchWinRate: safeRate(matchesWon, totalMatches),
    totalGames,
    gamesWon,
    gameWinRate: safeRate(gamesWon, totalGames),
    totalPoints,
    pointsWon,
    pointWinRate: safeRate(pointsWon, totalPoints),
    servePointsTotal: servePoints.length,
    servePointsWon,
    serveRoundWinRate: safeRate(servePointsWon, servePoints.length),
    receivePointsTotal: receivePoints.length,
    receivePointsWon,
    receiveRoundWinRate: safeRate(receivePointsWon, receivePoints.length),
    outcomeBreakdown,
  };
}

export function computeMatchTrend(
  matches: MatchRecord[],
  points: PointRecord[],
): MatchTrendPoint[] {
  const chronological = [...matches].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });

  const pointsByMatch = new Map<string, PointRecord[]>();
  for (const p of points) {
    const arr = pointsByMatch.get(p.matchId) ?? [];
    arr.push(p);
    pointsByMatch.set(p.matchId, arr);
  }

  let cumWins = 0;
  return chronological.map((m, idx) => {
    if (m.result === 'win') cumWins++;
    const mPoints = pointsByMatch.get(m.id) ?? [];
    const sPts = mPoints.filter((p) => p.server === 'self');
    const rPts = mPoints.filter((p) => p.server === 'opponent');
    return {
      matchId: m.id,
      date: m.date,
      opponent: m.opponent,
      result: m.result,
      scoreLabel: `${m.selfGamesWon}:${m.opponentGamesWon}`,
      cumulativeWinRate: cumWins / (idx + 1),
      pointWinRate: safeRate(mPoints.filter((p) => p.winner === 'self').length, mPoints.length),
      serveRoundWinRate: safeRate(sPts.filter((p) => p.winner === 'self').length, sPts.length),
      receiveRoundWinRate: safeRate(rPts.filter((p) => p.winner === 'self').length, rPts.length),
      recordedPoints: mPoints.length,
    };
  });
}

export function computeServeAnalytics(points: PointRecord[]): ServeAnalytics {
  const selfServes = points.filter((p) => p.server === 'self');
  const totalServes = selfServes.length;
  const faultCount = selfServes.filter((p) => p.serveFault).length;
  const directWinCount = selfServes.filter((p) => p.serveDirectWin).length;
  const roundWinCount = selfServes.filter((p) => p.winner === 'self').length;

  const thirdBallPoints = selfServes.filter((p) => Boolean(p.thirdBallTechnique));
  const thirdBallAttempts = thirdBallPoints.length;
  const thirdBallSuccessCount = thirdBallPoints.filter(
    (p) => p.thirdBallOutcome === 'direct_win' || p.thirdBallOutcome === 'in_play',
  ).length;
  const thirdBallDirectWins = thirdBallPoints.filter(
    (p) => p.thirdBallOutcome === 'direct_win',
  ).length;
  const thirdBallFinalWins = thirdBallPoints.filter((p) => p.winner === 'self').length;

  // Group by serveType
  const typeGroups = new Map<string, PointRecord[]>();
  for (const p of selfServes) {
    if (!p.serveType) continue;
    const list = typeGroups.get(p.serveType) ?? [];
    list.push(p);
    typeGroups.set(p.serveType, list);
  }
  const typedTotal = Array.from(typeGroups.values()).reduce((sum, arr) => sum + arr.length, 0);

  const byServeType: ServeTypeStat[] = Array.from(typeGroups.entries())
    .map(([serveType, list]) => {
      const tb = list.filter((p) => Boolean(p.thirdBallTechnique));
      const tbSuccess = tb.filter(
        (p) => p.thirdBallOutcome === 'direct_win' || p.thirdBallOutcome === 'in_play',
      ).length;
      const faults = list.filter((p) => p.serveFault).length;
      const directWins = list.filter((p) => p.serveDirectWin).length;
      const roundWins = list.filter((p) => p.winner === 'self').length;
      return {
        serveType,
        count: list.length,
        usageRate: safeRate(list.length, typedTotal),
        faultCount: faults,
        faultRate: safeRate(faults, list.length),
        directWinCount: directWins,
        directWinRate: safeRate(directWins, list.length),
        roundWinCount: roundWins,
        roundWinRate: safeRate(roundWins, list.length),
        thirdBallAttempts: tb.length,
        thirdBallSuccessRate: safeRate(tbSuccess, tb.length),
      };
    })
    .sort((a, b) => b.count - a.count);

  // Group by spin
  const spinGroups = new Map<SpinType, PointRecord[]>();
  for (const p of selfServes) {
    if (!p.serveSpin) continue;
    const list = spinGroups.get(p.serveSpin) ?? [];
    list.push(p);
    spinGroups.set(p.serveSpin, list);
  }
  const spinTotal = Array.from(spinGroups.values()).reduce((s, arr) => s + arr.length, 0);
  const bySpin: ServeSpinStat[] = Array.from(spinGroups.entries())
    .map(([spin, list]) => ({
      spin,
      label: SPIN_LABELS[spin],
      count: list.length,
      usageRate: safeRate(list.length, spinTotal),
      directWinRate: safeRate(list.filter((p) => p.serveDirectWin).length, list.length),
      roundWinRate: safeRate(list.filter((p) => p.winner === 'self').length, list.length),
      faultRate: safeRate(list.filter((p) => p.serveFault).length, list.length),
    }))
    .sort((a, b) => b.count - a.count);

  // Placement 3x3 grid
  const sides: TableSide[] = ['forehand', 'middle', 'backhand'];
  const depths: TableDepth[] = ['short', 'half_long', 'long'];
  const placementTotal = selfServes.filter((p) => Boolean(p.servePlacement)).length;
  const placementGrid: PlacementZoneStat[] = [];
  for (const depth of depths) {
    for (const side of sides) {
      const zonePts = selfServes.filter(
        (p) => p.servePlacement?.side === side && p.servePlacement?.depth === depth,
      );
      const rWins = zonePts.filter((p) => p.winner === 'self').length;
      const dWins = zonePts.filter((p) => p.serveDirectWin).length;
      placementGrid.push({
        side,
        depth,
        label: `${TABLE_SIDE_LABELS[side]}·${TABLE_DEPTH_SHORT_LABELS[depth]}`,
        count: zonePts.length,
        usageRate: safeRate(zonePts.length, placementTotal),
        roundWinCount: rWins,
        roundWinRate: safeRate(rWins, zonePts.length),
        directWinCount: dWins,
        directWinRate: safeRate(dWins, zonePts.length),
      });
    }
  }

  // Spin + Placement combos
  const comboMap = new Map<string, PointRecord[]>();
  for (const p of selfServes) {
    if (!p.serveSpin || !p.servePlacement) continue;
    const key = `${p.serveSpin}|${p.servePlacement.side}|${p.servePlacement.depth}`;
    const list = comboMap.get(key) ?? [];
    list.push(p);
    comboMap.set(key, list);
  }
  const spinPlacementCombos: SpinPlacementCombo[] = Array.from(comboMap.entries())
    .map(([key, list]) => {
      const [spin, side, depth] = key.split('|') as [SpinType, TableSide, TableDepth];
      const dWins = list.filter((p) => p.serveDirectWin).length;
      const rWins = list.filter((p) => p.winner === 'self').length;
      const faults = list.filter((p) => p.serveFault).length;
      return {
        key,
        spin,
        side,
        depth,
        label: `${SPIN_LABELS[spin]} → ${TABLE_SIDE_LABELS[side]}${TABLE_DEPTH_SHORT_LABELS[depth]}`,
        count: list.length,
        directWinCount: dWins,
        directWinRate: safeRate(dWins, list.length),
        roundWinCount: rWins,
        roundWinRate: safeRate(rWins, list.length),
        faultCount: faults,
        faultRate: safeRate(faults, list.length),
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    totalServes,
    faultCount,
    faultRate: safeRate(faultCount, totalServes),
    directWinCount,
    directWinRate: safeRate(directWinCount, totalServes),
    roundWinCount,
    roundWinRate: safeRate(roundWinCount, totalServes),
    thirdBallAttempts,
    thirdBallSuccessCount,
    thirdBallSuccessRate: safeRate(thirdBallSuccessCount, thirdBallAttempts),
    thirdBallDirectWinRate: safeRate(thirdBallDirectWins, thirdBallAttempts),
    thirdBallFinalWinRate: safeRate(thirdBallFinalWins, thirdBallAttempts),
    byServeType,
    bySpin,
    placementGrid,
    spinPlacementCombos,
  };
}

export function computeReceiveAnalytics(points: PointRecord[]): ReceiveAnalytics {
  const receives = points.filter((p) => p.server === 'opponent');
  const totalReceives = receives.length;
  const roundWinCount = receives.filter((p) => p.winner === 'self').length;

  const withEffect = receives.filter((p) => Boolean(p.receiveEffect));
  const effectDenom = withEffect.length;
  const errorCount = withEffect.filter((p) => p.receiveEffect === 'error').length;
  const directWinCount = withEffect.filter((p) => p.receiveEffect === 'direct_win').length;
  const advantageCount = withEffect.filter(
    (p) => p.receiveEffect === 'direct_win' || p.receiveEffect === 'advantage',
  ).length;

  const techGroups = new Map<string, PointRecord[]>();
  for (const p of receives) {
    if (!p.receiveTechnique) continue;
    const list = techGroups.get(p.receiveTechnique) ?? [];
    list.push(p);
    techGroups.set(p.receiveTechnique, list);
  }
  const techTotal = Array.from(techGroups.values()).reduce((s, arr) => s + arr.length, 0);

  const byTechnique: ReceiveTechniqueStat[] = Array.from(techGroups.entries())
    .map(([technique, list]) => {
      const errors = list.filter((p) => p.receiveEffect === 'error').length;
      const directWins = list.filter((p) => p.receiveEffect === 'direct_win').length;
      const advantages = list.filter(
        (p) => p.receiveEffect === 'direct_win' || p.receiveEffect === 'advantage',
      ).length;
      const finalWins = list.filter((p) => p.winner === 'self').length;
      const successCount = list.length - errors;
      return {
        technique,
        count: list.length,
        usageRate: safeRate(list.length, techTotal),
        successCount,
        executionSuccessRate: safeRate(successCount, list.length),
        directWinRate: safeRate(directWins, list.length),
        advantageRate: safeRate(advantages, list.length),
        errorRate: safeRate(errors, list.length),
        finalPointWinRate: safeRate(finalWins, list.length),
      };
    })
    .sort((a, b) => b.count - a.count);

  // Incoming spin analysis
  const spinGroups = new Map<SpinType, PointRecord[]>();
  for (const p of receives) {
    if (!p.serveSpin) continue;
    const list = spinGroups.get(p.serveSpin) ?? [];
    list.push(p);
    spinGroups.set(p.serveSpin, list);
  }
  const byIncomingSpin = Array.from(spinGroups.entries())
    .map(([spin, list]) => ({
      spin,
      label: SPIN_LABELS[spin],
      count: list.length,
      errorRate: safeRate(list.filter((p) => p.receiveEffect === 'error').length, list.length),
      roundWinRate: safeRate(list.filter((p) => p.winner === 'self').length, list.length),
    }))
    .sort((a, b) => b.count - a.count);

  // Incoming spin/placement -> Receive technique relation
  const relMap = new Map<string, PointRecord[]>();
  for (const p of receives) {
    if (!p.receiveTechnique) continue;
    if (!p.serveSpin && !p.servePlacement) continue;
    const spinPart = p.serveSpin ?? 'unknown';
    const placePart = p.servePlacement
      ? `${TABLE_SIDE_LABELS[p.servePlacement.side]}${TABLE_DEPTH_SHORT_LABELS[p.servePlacement.depth]}`
      : '';
    const key = `${spinPart}|${placePart}|${p.receiveTechnique}`;
    const list = relMap.get(key) ?? [];
    list.push(p);
    relMap.set(key, list);
  }

  const relations: IncomingServeReceiveRelation[] = Array.from(relMap.entries())
    .map(([key, list]) => {
      const [spinRaw, placePart, receiveTechnique] = key.split('|');
      const incomingSpin = spinRaw === 'unknown' ? undefined : (spinRaw as SpinType);
      const prefix = [incomingSpin ? SPIN_LABELS[incomingSpin] : '', placePart]
        .filter(Boolean)
        .join('·');
      return {
        key,
        incomingSpin,
        incomingPlacement: placePart || undefined,
        receiveTechnique,
        label: `接 ${prefix} → ${receiveTechnique}`,
        count: list.length,
        errorRate: safeRate(list.filter((p) => p.receiveEffect === 'error').length, list.length),
        finalPointWinRate: safeRate(list.filter((p) => p.winner === 'self').length, list.length),
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    totalReceives,
    roundWinCount,
    roundWinRate: safeRate(roundWinCount, totalReceives),
    errorCount,
    errorRate: safeRate(errorCount, effectDenom),
    directWinCount,
    directWinRate: safeRate(directWinCount, effectDenom),
    advantageCount,
    advantageRate: safeRate(advantageCount, effectDenom),
    byTechnique,
    byIncomingSpin,
    relations,
  };
}

interface ExtractedStroke {
  technique: string;
  side: TechniqueSide;
  outcome: 'direct_win' | 'in_play' | 'error';
  pointWon: boolean;
}

export function computeStrokeAndRallyAnalytics(
  points: PointRecord[],
  profile?: PlayerProfile,
): StrokeAndRallyAnalytics {
  const strokes: ExtractedStroke[] = [];

  for (const p of points) {
    const pointWon = p.winner === 'self';

    // Third ball belongs to self when server === 'self'
    if (p.server === 'self' && p.thirdBallTechnique) {
      strokes.push({
        technique: p.thirdBallTechnique,
        side: inferTechniqueSide(p.thirdBallTechnique, profile),
        outcome: p.thirdBallOutcome ?? (pointWon ? 'in_play' : 'error'),
        pointWon,
      });
    }

    // Fourth ball belongs to self when server === 'opponent'
    if (p.server === 'opponent' && p.fourthBallTechnique) {
      strokes.push({
        technique: p.fourthBallTechnique,
        side: inferTechniqueSide(p.fourthBallTechnique, profile),
        outcome: p.fourthBallOutcome ?? (pointWon ? 'in_play' : 'error'),
        pointWon,
      });
    }

    // Rally strokes recorded for self
    if (p.rallyTechniques && p.rallyTechniques.length > 0) {
      for (const entry of p.rallyTechniques) {
        if (!entry.technique) continue;
        strokes.push({
          technique: entry.technique,
          side: entry.side ?? inferTechniqueSide(entry.technique, profile),
          outcome: entry.outcome,
          pointWon,
        });
      }
    }
  }

  const totalStrokeRecords = strokes.length;
  const techMap = new Map<string, ExtractedStroke[]>();
  for (const s of strokes) {
    const list = techMap.get(s.technique) ?? [];
    list.push(s);
    techMap.set(s.technique, list);
  }

  const techniques: TechniqueMetric[] = Array.from(techMap.entries())
    .map(([technique, list]) => {
      const attempts = list.length;
      const directWinCount = list.filter((x) => x.outcome === 'direct_win').length;
      const activeErrorCount = list.filter((x) => x.outcome === 'error').length;
      const successCount = attempts - activeErrorCount;
      const finalPointWinCount = list.filter((x) => x.pointWon).length;
      return {
        technique,
        side: list[0].side,
        attempts,
        usageRate: safeRate(attempts, totalStrokeRecords),
        successCount,
        executionSuccessRate: safeRate(successCount, attempts),
        directWinCount,
        directWinRate: safeRate(directWinCount, attempts),
        activeErrorCount,
        activeErrorRate: safeRate(activeErrorCount, attempts),
        finalPointWinCount,
        finalPointWinRate: safeRate(finalPointWinCount, attempts),
      };
    })
    .sort((a, b) => b.attempts - a.attempts);

  const buildSideMetric = (side: 'forehand' | 'backhand', label: string): SideComparisonMetric => {
    const sideStrokes = strokes.filter((s) => s.side === side);
    const attempts = sideStrokes.length;
    const directWins = sideStrokes.filter((s) => s.outcome === 'direct_win').length;
    const errors = sideStrokes.filter((s) => s.outcome === 'error').length;
    const successes = attempts - errors;
    const finalWins = sideStrokes.filter((s) => s.pointWon).length;

    const attributedPoints = points.filter((p) => p.keySide === side);
    const attributedWins = attributedPoints.filter((p) => p.winner === 'self').length;
    const attributedLosses = attributedPoints.length - attributedWins;

    return {
      side,
      label,
      strokeAttempts: attempts,
      executionSuccessRate: safeRate(successes, attempts),
      directWinRate: safeRate(directWins, attempts),
      activeErrorRate: safeRate(errors, attempts),
      finalPointWinRate: safeRate(finalWins, attempts),
      attributedWins,
      attributedLosses,
      attributedWinRate: safeRate(attributedWins, attributedPoints.length),
    };
  };

  const forehand = buildSideMetric('forehand', '正手技术体系');
  const backhand = buildSideMetric('backhand', '反手技术体系');

  // Rally stage distribution
  const stages: RallyStage[] = ['serve_receive', 'third_fourth', 'short_rally', 'long_rally'];
  const stagedPoints = points.filter((p) => Boolean(p.rallyStage));
  const byRallyStage: RallyStageMetric[] = stages.map((stage) => {
    const list = stagedPoints.filter((p) => p.rallyStage === stage);
    const wins = list.filter((p) => p.winner === 'self').length;
    const activeErrors = list.filter((p) => p.pointOutcomeType === 'active_error').length;
    return {
      stage,
      label: RALLY_STAGE_LABELS[stage],
      count: list.length,
      usageRate: safeRate(list.length, stagedPoints.length),
      wins,
      winRate: safeRate(wins, list.length),
      activeErrorRate: safeRate(activeErrors, list.length),
    };
  });

  // Phase comparison: 发球抢攻 vs 接发球抢攻 vs 相持阶段
  const serveAttackPoints = points.filter(
    (p) =>
      p.server === 'self' &&
      (Boolean(p.thirdBallTechnique) ||
        p.serveDirectWin ||
        p.rallyStage === 'third_fourth' ||
        p.rallyStage === 'serve_receive'),
  );
  const receiveAttackPoints = points.filter(
    (p) =>
      p.server === 'opponent' &&
      (Boolean(p.fourthBallTechnique) ||
        p.receiveEffect === 'direct_win' ||
        p.receiveEffect === 'advantage' ||
        p.rallyStage === 'serve_receive' ||
        p.rallyStage === 'third_fourth'),
  );
  const rallyPoints = points.filter(
    (p) => p.rallyStage === 'short_rally' || p.rallyStage === 'long_rally',
  );

  const buildPhase = (
    phase: PhasePerformanceMetric['phase'],
    label: string,
    list: PointRecord[],
  ): PhasePerformanceMetric => {
    const wins = list.filter((p) => p.winner === 'self').length;
    const activeWins = list.filter((p) => p.pointOutcomeType === 'active_win').length;
    const activeErrors = list.filter((p) => p.pointOutcomeType === 'active_error').length;
    return {
      phase,
      label,
      count: list.length,
      wins,
      winRate: safeRate(wins, list.length),
      activeWinRate: safeRate(activeWins, list.length),
      activeErrorRate: safeRate(activeErrors, list.length),
    };
  };

  const byPhase: PhasePerformanceMetric[] = [
    buildPhase('serve_attack', '发球抢攻段（发球+前三板）', serveAttackPoints),
    buildPhase('receive_attack', '接发球抢攻段（接发+第四板）', receiveAttackPoints),
    buildPhase('rally', '相持阶段（5板及以上）', rallyPoints),
  ];

  return {
    totalStrokeRecords,
    techniques,
    forehand,
    backhand,
    byRallyStage,
    byPhase,
  };
}

export function computeRadarDimensions(
  serve: ServeAnalytics,
  receive: ReceiveAnalytics,
  stroke: StrokeAndRallyAnalytics,
): RadarDimension[] {
  const clampScore = (val: number) => Math.round(Math.max(0, Math.min(100, val)));

  // 1. 发球威胁
  const serveScore =
    serve.totalServes > 0
      ? clampScore(
          (serve.roundWinRate ?? 0) * 75 +
            (serve.directWinRate ?? 0) * 40 -
            (serve.faultRate ?? 0) * 35 +
            15,
        )
      : 0;

  // 2. 接发球质量
  const receiveScore =
    receive.totalReceives > 0
      ? clampScore(
          (receive.roundWinRate ?? 0) * 65 +
            (receive.advantageRate ?? 0) * 30 -
            (receive.errorRate ?? 0) * 25 +
            15,
        )
      : 0;

  // 3. 前三板衔接
  const thirdBallSample = serve.thirdBallAttempts;
  const thirdBallScore =
    thirdBallSample > 0
      ? clampScore(
          (serve.thirdBallSuccessRate ?? 0) * 45 + (serve.thirdBallFinalWinRate ?? 0) * 55,
        )
      : 0;

  // 4. 正手进攻
  const fhSample =
    stroke.forehand.strokeAttempts > 0
      ? stroke.forehand.strokeAttempts
      : stroke.forehand.attributedWins + stroke.forehand.attributedLosses;
  const fhScore =
    stroke.forehand.strokeAttempts > 0
      ? clampScore(
          (stroke.forehand.executionSuccessRate ?? 0) * 45 +
            (stroke.forehand.finalPointWinRate ?? 0) * 45 +
            (stroke.forehand.directWinRate ?? 0) * 15,
        )
      : fhSample > 0
        ? clampScore((stroke.forehand.attributedWinRate ?? 0) * 100)
        : 0;

  // 5. 反手技术
  const bhSample =
    stroke.backhand.strokeAttempts > 0
      ? stroke.backhand.strokeAttempts
      : stroke.backhand.attributedWins + stroke.backhand.attributedLosses;
  const bhScore =
    stroke.backhand.strokeAttempts > 0
      ? clampScore(
          (stroke.backhand.executionSuccessRate ?? 0) * 45 +
            (stroke.backhand.finalPointWinRate ?? 0) * 45 +
            (stroke.backhand.directWinRate ?? 0) * 15,
        )
      : bhSample > 0
        ? clampScore((stroke.backhand.attributedWinRate ?? 0) * 100)
        : 0;

  // 6. 相持稳定
  const rallyPhase = stroke.byPhase.find((p) => p.phase === 'rally');
  const rallySample = rallyPhase?.count ?? 0;
  const rallyScore =
    rallySample > 0
      ? clampScore(
          (rallyPhase?.winRate ?? 0) * 65 +
            (1 - (rallyPhase?.activeErrorRate ?? 0)) * 35,
        )
      : 0;

  return [
    {
      key: 'serve',
      label: '发球轮控制',
      score: serveScore,
      sampleSize: serve.totalServes,
      hasData: serve.totalServes > 0,
      formulaNote: '发球轮得分率×75 + 直接得分率×40 - 失误率×35 + 15',
    },
    {
      key: 'receive',
      label: '接发球质量',
      score: receiveScore,
      sampleSize: receive.totalReceives,
      hasData: receive.totalReceives > 0,
      formulaNote: '接发轮得分率×65 + 占优率×30 - 失误率×25 + 15',
    },
    {
      key: 'third_ball',
      label: '前三板抢攻',
      score: thirdBallScore,
      sampleSize: thirdBallSample,
      hasData: thirdBallSample > 0,
      formulaNote: '第三板成功率×45 + 第三板最终得分率×55',
    },
    {
      key: 'forehand',
      label: '正手进攻',
      score: fhScore,
      sampleSize: fhSample,
      hasData: fhSample > 0,
      formulaNote: '正手成功率×45 + 最终得分率×45 + 直接得分率×15',
    },
    {
      key: 'backhand',
      label: '反手技术',
      score: bhScore,
      sampleSize: bhSample,
      hasData: bhSample > 0,
      formulaNote: '反手成功率×45 + 最终得分率×45 + 直接得分率×15',
    },
    {
      key: 'rally',
      label: '相持稳定',
      score: rallyScore,
      sampleSize: rallySample,
      hasData: rallySample > 0,
      formulaNote: '相持得分率×65 + (1-主动失误率)×35',
    },
  ];
}

export function computeOpponentSummaries(
  matches: MatchRecord[],
  points: PointRecord[],
): OpponentSummary[] {
  const byOpp = new Map<string, MatchRecord[]>();
  for (const m of matches) {
    const arr = byOpp.get(m.opponent) ?? [];
    arr.push(m);
    byOpp.set(m.opponent, arr);
  }

  return Array.from(byOpp.entries())
    .map(([opponent, mList]) => {
      const ids = new Set(mList.map((m) => m.id));
      const pts = points.filter((p) => ids.has(p.matchId));
      const sPts = pts.filter((p) => p.server === 'self');
      const rPts = pts.filter((p) => p.server === 'opponent');
      const wins = mList.filter((m) => m.result === 'win').length;
      return {
        opponent,
        matches: mList.length,
        wins,
        losses: mList.length - wins,
        winRate: safeRate(wins, mList.length),
        recordedPoints: pts.length,
        pointWinRate: safeRate(pts.filter((p) => p.winner === 'self').length, pts.length),
        serveRoundWinRate: safeRate(sPts.filter((p) => p.winner === 'self').length, sPts.length),
        receiveRoundWinRate: safeRate(rPts.filter((p) => p.winner === 'self').length, rPts.length),
      };
    })
    .sort((a, b) => b.matches - a.matches);
}

export function computeTrainingSummary(
  trainings: TrainingSession[],
  includeDemo = false,
): TrainingSummary {
  const list = trainings.filter((t) => includeDemo || !t.isDemo);
  const totalSessions = list.length;
  const totalAttempts = list.reduce((s, t) => s + t.totalAttempts, 0);
  const totalSuccesses = list.reduce((s, t) => s + t.successCount, 0);
  const totalDurationMinutes = list.reduce((s, t) => s + (t.durationMinutes ?? 0), 0);

  const drillMap = new Map<string, TrainingSession[]>();
  for (const t of list) {
    const arr = drillMap.get(t.drillType) ?? [];
    arr.push(t);
    drillMap.set(t.drillType, arr);
  }

  const byDrillType = Array.from(drillMap.entries())
    .map(([drillType, items]) => {
      const attempts = items.reduce((s, x) => s + x.totalAttempts, 0);
      const successes = items.reduce((s, x) => s + x.successCount, 0);
      return {
        drillType,
        sessions: items.length,
        attempts,
        successRate: safeRate(successes, attempts),
      };
    })
    .sort((a, b) => b.attempts - a.attempts);

  return {
    totalSessions,
    totalAttempts,
    totalSuccesses,
    overallSuccessRate: safeRate(totalSuccesses, totalAttempts),
    totalDurationMinutes,
    byDrillType,
  };
}
