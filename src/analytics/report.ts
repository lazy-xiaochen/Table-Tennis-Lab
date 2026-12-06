import type {
  DrillType,
  MatchRecord,
  PlayerProfile,
  PointRecord,
} from '../types/domain';
import {
  computeMatchTrend,
  computeOverview,
  computeReceiveAnalytics,
  computeServeAnalytics,
  computeStrokeAndRallyAnalytics,
  formatPct,
  safeRate,
} from './engine';
import { KEY_SIDE_LABELS, POINT_OUTCOME_LABELS } from '../constants/tableTennis';

export interface ReportFinding {
  id: string;
  title: string;
  summary: string;
  evidence: string;
  sampleSize: number;
  severity: 'positive' | 'neutral' | 'warning' | 'insufficient';
}

export interface TrainingRecommendation {
  id: string;
  title: string;
  targetIssue: string;
  drillPlan: string;
  suggestedDrillType: DrillType;
  evidence: string;
  sampleSize: number;
}

export interface TechnicalReport {
  generatedAt: string;
  totalMatches: number;
  totalPoints: number;
  hasSufficientData: boolean;
  sampleNotice: string | null;
  strengths: ReportFinding[];
  lossCauses: ReportFinding[];
  serveReceiveAssessment: ReportFinding[];
  balanceAssessment: ReportFinding;
  effectiveCombos: ReportFinding[];
  trendAssessment: ReportFinding;
  recommendations: TrainingRecommendation[];
}

const MIN_POINTS_OVERALL = 10;
const MIN_ITEM_SAMPLE = 3;

export function generateTechnicalReport(
  matches: MatchRecord[],
  points: PointRecord[],
  profile?: PlayerProfile,
): TechnicalReport {
  const generatedAt = new Date().toISOString();
  const overview = computeOverview(matches, points);
  const serve = computeServeAnalytics(points);
  const receive = computeReceiveAnalytics(points);
  const stroke = computeStrokeAndRallyAnalytics(points, profile);
  const trend = computeMatchTrend(matches, points);

  const hasSufficientData = points.length >= MIN_POINTS_OVERALL;
  const sampleNotice = !hasSufficientData
    ? `当前仅包含 ${matches.length} 场比赛、${points.length} 条逐分记录（低于统计建议下限 ${MIN_POINTS_OVERALL} 分）。系统仅展示已观测到的客观事实，不对技术水平做武断结论，建议继续积累至少 1-2 场逐分记录。`
    : null;

  // 1. 当前技术优势
  const strengths: ReportFinding[] = [];
  if (serve.totalServes >= MIN_ITEM_SAMPLE && (serve.roundWinRate ?? 0) >= 0.58) {
    strengths.push({
      id: 'str_serve_round',
      title: '发球轮掌控力突出',
      summary: `我方发球轮得分率达到 ${formatPct(serve.roundWinRate)}，高于 58% 基准线，发球轮能够稳定建立领先。`,
      evidence: `发球轮 ${serve.roundWinCount}/${serve.totalServes} 分获胜，发球直接得分率 ${formatPct(serve.directWinRate)}，失误率 ${formatPct(serve.faultRate)}`,
      sampleSize: serve.totalServes,
      severity: 'positive',
    });
  }
  if (receive.totalReceives >= MIN_ITEM_SAMPLE && (receive.roundWinRate ?? 0) >= 0.52) {
    strengths.push({
      id: 'str_receive_round',
      title: '接发球轮破发能力强',
      summary: `接发球轮得分率达到 ${formatPct(receive.roundWinRate)}，能够在对手发球轮主动破局。`,
      evidence: `接发球轮 ${receive.roundWinCount}/${receive.totalReceives} 分获胜，接发占优/直接得分率 ${formatPct(receive.advantageRate)}`,
      sampleSize: receive.totalReceives,
      severity: 'positive',
    });
  }
  for (const tech of stroke.techniques) {
    if (
      tech.attempts >= MIN_ITEM_SAMPLE &&
      (tech.executionSuccessRate ?? 0) >= 0.7 &&
      (tech.finalPointWinRate ?? 0) >= 0.6
    ) {
      strengths.push({
        id: `str_tech_${tech.technique}`,
        title: `核心得分技术：${tech.technique}`,
        summary: `「${tech.technique}」兼具高命中与高转化，击球成功率 ${formatPct(tech.executionSuccessRate)}，使用后的最终得分率达 ${formatPct(tech.finalPointWinRate)}。`,
        evidence: `样本 n=${tech.attempts}，上台 ${tech.successCount} 次，直接得分 ${tech.directWinCount} 次（${formatPct(tech.directWinRate)}），最终赢分 ${tech.finalPointWinCount} 次`,
        sampleSize: tech.attempts,
        severity: 'positive',
      });
    }
  }
  if (strengths.length === 0) {
    strengths.push({
      id: 'str_insufficient',
      title: hasSufficientData ? '暂未出现显著高分单项优势' : '优势识别样本不足',
      summary: hasSufficientData
        ? '当前各项技术表现较为接近，尚无单技术同时满足「样本 ≥ 3、成功率 ≥ 70% 且最终得分率 ≥ 60%」的突出优势指标。'
        : `当前有效逐分记录仅 ${points.length} 条，各单项技术样本不足（需单技术 ≥ ${MIN_ITEM_SAMPLE} 次）。`,
      evidence: `总逐分样本 n=${points.length}，有效击球明细 n=${stroke.totalStrokeRecords}`,
      sampleSize: points.length,
      severity: 'insufficient',
    });
  }

  // 2. 主要失分原因
  const lossCauses: ReportFinding[] = [];
  const lostPoints = points.filter((p) => p.winner === 'opponent');
  if (lostPoints.length >= MIN_ITEM_SAMPLE) {
    const activeErrs = lostPoints.filter((p) => p.pointOutcomeType === 'active_error').length;
    const passiveLosses = lostPoints.filter((p) => p.pointOutcomeType === 'passive_loss').length;
    const activeErrShare = safeRate(activeErrs, lostPoints.length);
    const passiveShare = safeRate(passiveLosses, lostPoints.length);

    if ((activeErrShare ?? 0) >= 0.55) {
      lossCauses.push({
        id: 'loss_active_err',
        title: '失分结构以「主动失误」为主',
        summary: `在 ${lostPoints.length} 个失分中，有 ${activeErrs} 分（${formatPct(activeErrShare)}）来自主动失误，说明控制无谓失误是短期涨分最快路径。`,
        evidence: `${POINT_OUTCOME_LABELS.active_error} ${activeErrs} 分 vs ${POINT_OUTCOME_LABELS.passive_loss} ${passiveLosses} 分（总失分 n=${lostPoints.length}）`,
        sampleSize: lostPoints.length,
        severity: 'warning',
      });
    } else if ((passiveShare ?? 0) >= 0.5) {
      lossCauses.push({
        id: 'loss_passive',
        title: '失分结构以「被动受压」为主',
        summary: `被动失分占比 ${formatPct(passiveShare)}，说明对手率先上手或我方发接发质量偏软导致陷入防守。`,
        evidence: `${POINT_OUTCOME_LABELS.passive_loss} ${passiveLosses} 分 vs ${POINT_OUTCOME_LABELS.active_error} ${activeErrs} 分（总失分 n=${lostPoints.length}）`,
        sampleSize: lostPoints.length,
        severity: 'warning',
      });
    }

    // Group losses by keySide
    const sideLossMap = new Map<string, number>();
    for (const p of lostPoints) {
      if (!p.keySide) continue;
      sideLossMap.set(p.keySide, (sideLossMap.get(p.keySide) ?? 0) + 1);
    }
    const topLossSide = Array.from(sideLossMap.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topLossSide && topLossSide[1] >= MIN_ITEM_SAMPLE) {
      const label = KEY_SIDE_LABELS[topLossSide[0] as keyof typeof KEY_SIDE_LABELS] ?? topLossSide[0];
      lossCauses.push({
        id: `loss_side_${topLossSide[0]}`,
        title: `高频失分环节：${label}`,
        summary: `归因到「${label}」的失分最多，占全部失分的 ${formatPct(safeRate(topLossSide[1], lostPoints.length))}。`,
        evidence: `${label}环节失分 ${topLossSide[1]} / ${lostPoints.length} 分`,
        sampleSize: topLossSide[1],
        severity: 'warning',
      });
    }

    // High-error techniques
    const weakTech = stroke.techniques
      .filter((t) => t.attempts >= MIN_ITEM_SAMPLE && (t.activeErrorRate ?? 0) >= 0.35)
      .sort((a, b) => (b.activeErrorRate ?? 0) - (a.activeErrorRate ?? 0))[0];
    if (weakTech) {
      lossCauses.push({
        id: `loss_tech_${weakTech.technique}`,
        title: `高失误率技术：${weakTech.technique}`,
        summary: `「${weakTech.technique}」主动失误率达 ${formatPct(weakTech.activeErrorRate)}，击球成功率仅 ${formatPct(weakTech.executionSuccessRate)}。`,
        evidence: `样本 n=${weakTech.attempts}，失误 ${weakTech.activeErrorCount} 次，最终得分率 ${formatPct(weakTech.finalPointWinRate)}`,
        sampleSize: weakTech.attempts,
        severity: 'warning',
      });
    }
  } else {
    lossCauses.push({
      id: 'loss_insufficient',
      title: '失分样本不足',
      summary: `当前仅记录 ${lostPoints.length} 个失分，尚不足以归纳稳定失分模式（建议至少记录 ${MIN_ITEM_SAMPLE} 个以上失分）。`,
      evidence: `失分样本 n=${lostPoints.length}`,
      sampleSize: lostPoints.length,
      severity: 'insufficient',
    });
  }

  // 3. 发球与接发球表现
  const serveReceiveAssessment: ReportFinding[] = [];
  if (serve.totalServes >= MIN_ITEM_SAMPLE) {
    const halfLongZone = serve.placementGrid.filter((z) => z.depth === 'half_long');
    const halfLongTotal = halfLongZone.reduce((s, z) => s + z.count, 0);
    const halfLongWins = halfLongZone.reduce((s, z) => s + z.roundWinCount, 0);
    const halfLongRate = safeRate(halfLongWins, halfLongTotal);

    const faultWarning = (serve.faultRate ?? 0) >= 0.1;
    serveReceiveAssessment.push({
      id: 'sr_serve',
      title: faultWarning ? '发球轮需降低直接失误率' : '发球轮整体表现',
      summary: `发球轮得分率 ${formatPct(serve.roundWinRate)}，直接得分率 ${formatPct(serve.directWinRate)}，发球失误率 ${formatPct(serve.faultRate)}。${
        halfLongTotal >= MIN_ITEM_SAMPLE && (halfLongRate ?? 1) < 0.45
          ? `其中半出台发球得分率仅 ${formatPct(halfLongRate)}（${halfLongWins}/${halfLongTotal}），易被对手抢攻。`
          : ''
      }`,
      evidence: `发球总样本 n=${serve.totalServes}，第三板衔接样本 n=${serve.thirdBallAttempts}（成功率 ${formatPct(serve.thirdBallSuccessRate)}）`,
      sampleSize: serve.totalServes,
      severity: faultWarning || (serve.roundWinRate ?? 0) < 0.48 ? 'warning' : 'positive',
    });
  } else {
    serveReceiveAssessment.push({
      id: 'sr_serve_insuff',
      title: '发球轮数据不足',
      summary: `仅记录 ${serve.totalServes} 个发球分，需至少 ${MIN_ITEM_SAMPLE} 分进行评估。`,
      evidence: `发球样本 n=${serve.totalServes}`,
      sampleSize: serve.totalServes,
      severity: 'insufficient',
    });
  }

  if (receive.totalReceives >= MIN_ITEM_SAMPLE) {
    const worstSpin = receive.byIncomingSpin
      .filter((s) => s.count >= MIN_ITEM_SAMPLE)
      .sort((a, b) => (a.roundWinRate ?? 1) - (b.roundWinRate ?? 1))[0];
    serveReceiveAssessment.push({
      id: 'sr_receive',
      title: (receive.errorRate ?? 0) >= 0.25 ? '接发球吃发球/失误偏高' : '接发球轮整体表现',
      summary: `接发轮得分率 ${formatPct(receive.roundWinRate)}，接发失误率 ${formatPct(receive.errorRate)}，占优率 ${formatPct(receive.advantageRate)}。${
        worstSpin && (worstSpin.roundWinRate ?? 1) < 0.45
          ? `接「${worstSpin.label}」时得分率偏低（${formatPct(worstSpin.roundWinRate)}，n=${worstSpin.count}）。`
          : ''
      }`,
      evidence: `接发球总样本 n=${receive.totalReceives}，直接得分 ${receive.directWinCount} 次，失误 ${receive.errorCount} 次`,
      sampleSize: receive.totalReceives,
      severity: (receive.errorRate ?? 0) >= 0.25 || (receive.roundWinRate ?? 0) < 0.42 ? 'warning' : 'positive',
    });
  } else {
    serveReceiveAssessment.push({
      id: 'sr_receive_insuff',
      title: '接发球轮数据不足',
      summary: `仅记录 ${receive.totalReceives} 个接发分，需至少 ${MIN_ITEM_SAMPLE} 分进行评估。`,
      evidence: `接发样本 n=${receive.totalReceives}`,
      sampleSize: receive.totalReceives,
      severity: 'insufficient',
    });
  }

  // 4. 正反手技术均衡程度
  const fhN = stroke.forehand.strokeAttempts;
  const bhN = stroke.backhand.strokeAttempts;
  let balanceAssessment: ReportFinding;
  if (fhN >= MIN_ITEM_SAMPLE && bhN >= MIN_ITEM_SAMPLE) {
    const totalSide = fhN + bhN;
    const fhShare = fhN / totalSide;
    const fhWin = stroke.forehand.finalPointWinRate ?? 0;
    const bhWin = stroke.backhand.finalPointWinRate ?? 0;
    const gap = Math.abs(fhWin - bhWin);
    const stronger = fhWin >= bhWin ? '正手' : '反手';
    const weaker = fhWin >= bhWin ? '反手' : '正手';

    balanceAssessment = {
      id: 'balance_fh_bh',
      title:
        gap >= 0.18
          ? `正反手效能存在明显落差（${stronger}强于${weaker}）`
          : '正反手技术整体较均衡',
      summary: `正手使用占比 ${formatPct(fhShare)}（成功率 ${formatPct(stroke.forehand.executionSuccessRate)}，最终得分率 ${formatPct(stroke.forehand.finalPointWinRate)}），反手使用占比 ${formatPct(1 - fhShare)}（成功率 ${formatPct(stroke.backhand.executionSuccessRate)}，最终得分率 ${formatPct(stroke.backhand.finalPointWinRate)}）。${
        gap >= 0.18 ? `两面最终得分率相差 ${(gap * 100).toFixed(1)} 个百分点，建议重点补强${weaker}衔接稳定性。` : '两面得分效能差距在合理范围内。'
      }`,
      evidence: `正手击球样本 n=${fhN}，反手击球样本 n=${bhN}`,
      sampleSize: totalSide,
      severity: gap >= 0.18 ? 'warning' : 'positive',
    };
  } else {
    balanceAssessment = {
      id: 'balance_insufficient',
      title: '正反手对比样本不足',
      summary: `当前正手有效击球明细 ${fhN} 次、反手 ${bhN} 次，任一侧样本低于 ${MIN_ITEM_SAMPLE} 次时暂不做均衡度定性评价。`,
      evidence: `正手 n=${fhN}，反手 n=${bhN}`,
      sampleSize: fhN + bhN,
      severity: 'insufficient',
    };
  }

  // 5. 常用且有效的技术组合
  const effectiveCombos: ReportFinding[] = [];
  const topServeCombos = serve.spinPlacementCombos
    .filter((c) => c.count >= MIN_ITEM_SAMPLE && (c.roundWinRate ?? 0) >= 0.55)
    .sort((a, b) => (b.roundWinRate ?? 0) - (a.roundWinRate ?? 0))
    .slice(0, 3);

  for (const combo of topServeCombos) {
    effectiveCombos.push({
      id: `combo_serve_${combo.key}`,
      title: `高效发球套路：${combo.label}`,
      summary: `该发球旋转与落点组合得分率达 ${formatPct(combo.roundWinRate)}，可作为关键分核心战术。`,
      evidence: `样本 n=${combo.count}，回合胜 ${combo.roundWinCount} 分，发球直接得分 ${combo.directWinCount} 分（${formatPct(combo.directWinRate)}）`,
      sampleSize: combo.count,
      severity: 'positive',
    });
  }

  // ServeType + 3rd ball combo
  const serveThirdMap = new Map<string, { total: number; wins: number; success: number }>();
  for (const p of points) {
    if (p.server === 'self' && p.serveType && p.thirdBallTechnique) {
      const key = `${p.serveType} + 第三板${p.thirdBallTechnique}`;
      const cur = serveThirdMap.get(key) ?? { total: 0, wins: 0, success: 0 };
      cur.total++;
      if (p.winner === 'self') cur.wins++;
      if (p.thirdBallOutcome !== 'error') cur.success++;
      serveThirdMap.set(key, cur);
    }
  }
  const topServeThird = Array.from(serveThirdMap.entries())
    .filter(([, v]) => v.total >= MIN_ITEM_SAMPLE && v.wins / v.total >= 0.55)
    .sort((a, b) => b[1].wins / b[1].total - a[1].wins / a[1].total)
    .slice(0, 2);

  for (const [label, stat] of topServeThird) {
    effectiveCombos.push({
      id: `combo_3rd_${label}`,
      title: `发抢组合：${label}`,
      summary: `该前三板衔接组合最终得分率 ${formatPct(stat.wins / stat.total)}，第三板执行成功率 ${formatPct(stat.success / stat.total)}。`,
      evidence: `样本 n=${stat.total}，赢分 ${stat.wins} 次，上台 ${stat.success} 次`,
      sampleSize: stat.total,
      severity: 'positive',
    });
  }

  if (effectiveCombos.length === 0) {
    effectiveCombos.push({
      id: 'combo_insufficient',
      title: '高频有效组合样本尚少',
      summary: `暂无同时满足「出现 ≥ ${MIN_ITEM_SAMPLE} 次且得分率 ≥ 55%」的固定战术组合，建议使用详细记录模式继续沉淀发球落点与第三板数据。`,
      evidence: `当前详细逐分 n=${points.filter((p) => p.recordMode === 'detailed').length}`,
      sampleSize: points.length,
      severity: 'insufficient',
    });
  }

  // 6. 阶段性进步或退步情况
  let trendAssessment: ReportFinding;
  if (trend.length >= 2) {
    const mid = Math.floor(trend.length / 2);
    const earlier = trend.slice(0, mid);
    const recent = trend.slice(mid);
    const earlyWinRate = earlier.filter((m) => m.result === 'win').length / earlier.length;
    const recentWinRate = recent.filter((m) => m.result === 'win').length / recent.length;

    const earlyPtsMatches = earlier.filter((m) => m.pointWinRate !== null);
    const recentPtsMatches = recent.filter((m) => m.pointWinRate !== null);
    const earlyPtAvg =
      earlyPtsMatches.length > 0
        ? earlyPtsMatches.reduce((s, m) => s + (m.pointWinRate ?? 0), 0) / earlyPtsMatches.length
        : null;
    const recentPtAvg =
      recentPtsMatches.length > 0
        ? recentPtsMatches.reduce((s, m) => s + (m.pointWinRate ?? 0), 0) / recentPtsMatches.length
        : null;

    const diff = recentWinRate - earlyWinRate;
    const trendLabel =
      diff >= 0.15 ? '近期状态呈上升趋势' : diff <= -0.15 ? '近期胜率出现阶段性回落' : '近期表现整体稳定';

    trendAssessment = {
      id: 'trend_stage',
      title: trendLabel,
      summary: `按时间序列对比：前半阶段（${earlier.length} 场）胜率 ${formatPct(earlyWinRate)}，近期阶段（${recent.length} 场）胜率 ${formatPct(recentWinRate)}${
        earlyPtAvg !== null && recentPtAvg !== null
          ? `；场均小分得分率由 ${formatPct(earlyPtAvg)} 变化至 ${formatPct(recentPtAvg)}。`
          : '。'
      }`,
      evidence: `覆盖 ${trend[0].date} 至 ${trend[trend.length - 1].date}，共 ${trend.length} 场比赛`,
      sampleSize: trend.length,
      severity: diff >= 0.15 ? 'positive' : diff <= -0.15 ? 'warning' : 'neutral',
    };
  } else {
    trendAssessment = {
      id: 'trend_insufficient',
      title: '历史趋势样本不足',
      summary: `当前仅有 ${trend.length} 场比赛记录，至少需要 2 场不同时间的比赛才能分析阶段性进步或退步。`,
      evidence: `比赛场次 n=${trend.length}`,
      sampleSize: trend.length,
      severity: 'insufficient',
    };
  }

  // 7. 针对性训练建议（严格绑定到前面识别的数据依据）
  const recommendations: TrainingRecommendation[] = [];

  const halfLongPts = points.filter(
    (p) => p.server === 'self' && p.servePlacement?.depth === 'half_long',
  );
  const halfLongWinRate = safeRate(
    halfLongPts.filter((p) => p.winner === 'self').length,
    halfLongPts.length,
  );
  if (
    (serve.faultRate !== null && serve.faultRate >= 0.08) ||
    (halfLongPts.length >= MIN_ITEM_SAMPLE && (halfLongWinRate ?? 1) < 0.5)
  ) {
    recommendations.push({
      id: 'rec_serve_placement',
      title: '强化发球短/长落点清晰度，减少半出台',
      targetIssue: '半出台发球易遭抢攻或发球失误偏高',
      drillPlan: '使用「随机发球落点训练」进行 3 组 × 30 球训练，严格区分台内两跳短球与底线急长球，目标上台且落点准确度 ≥ 80%。',
      suggestedDrillType: 'serve_placement_random',
      evidence: `半出台得分率 ${formatPct(halfLongWinRate)}（n=${halfLongPts.length}），总体发球失误率 ${formatPct(serve.faultRate)}（n=${serve.totalServes}）`,
      sampleSize: Math.max(halfLongPts.length, serve.totalServes),
    });
  }

  if (receive.totalReceives >= MIN_ITEM_SAMPLE && ((receive.errorRate ?? 0) >= 0.2 || (receive.roundWinRate ?? 1) < 0.48)) {
    recommendations.push({
      id: 'rec_receive_spin',
      title: '提升接发球旋转判断与摆短/拧拉控制',
      targetIssue: '接发球失误偏多或接发轮胜率偏低',
      drillPlan: '结合「同动作旋转变化训练」与搭档多球发接发：先以稳定摆短/劈长降低吃发球，再针对弱转短球练习拧拉或挑打抢占先手。',
      suggestedDrillType: 'same_motion_spin_change',
      evidence: `接发轮得分率 ${formatPct(receive.roundWinRate)}，接发失误率 ${formatPct(receive.errorRate)}（n=${receive.totalReceives}）`,
      sampleSize: receive.totalReceives,
    });
  }

  if (
    stroke.forehand.strokeAttempts >= MIN_ITEM_SAMPLE &&
    stroke.backhand.strokeAttempts >= MIN_ITEM_SAMPLE &&
    (stroke.backhand.finalPointWinRate ?? 1) + 0.15 < (stroke.forehand.finalPointWinRate ?? 0)
  ) {
    recommendations.push({
      id: 'rec_backhand_upgrade',
      title: '补强反手相持稳定性与正反手转换',
      targetIssue: '反手得分效能明显弱于正手',
      drillPlan: '使用「正反手定点/随机落点训练」进行反手两点 + 中路追身转换练习，每组 40 球记录上台率，重点保证击球点在身前上升期。',
      suggestedDrillType: 'fh_bh_placement',
      evidence: `反手最终得分率 ${formatPct(stroke.backhand.finalPointWinRate)}（n=${stroke.backhand.strokeAttempts}） vs 正手 ${formatPct(stroke.forehand.finalPointWinRate)}（n=${stroke.forehand.strokeAttempts}）`,
      sampleSize: stroke.backhand.strokeAttempts,
    });
  }

  if (
    serve.thirdBallAttempts >= MIN_ITEM_SAMPLE &&
    (serve.thirdBallSuccessRate ?? 1) < 0.72
  ) {
    recommendations.push({
      id: 'rec_third_ball',
      title: '专项打磨发球后第三板还原与抢攻衔接',
      targetIssue: '发球后第三板进攻成功率偏低',
      drillPlan: '使用「第三板衔接抢攻训练」：发短球后迅速小碎步还原，分别针对对手摆短/劈长练习拉下旋与正手前冲，先求 75% 以上上台率再加质量。',
      suggestedDrillType: 'third_ball_transition',
      evidence: `第三板成功率 ${formatPct(serve.thirdBallSuccessRate)}，最终得分率 ${formatPct(serve.thirdBallFinalWinRate)}（n=${serve.thirdBallAttempts}）`,
      sampleSize: serve.thirdBallAttempts,
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      id: 'rec_baseline',
      title: hasSufficientData ? '保持发抢优势并拓展旋转变化' : '积累基础训练与比赛样本',
      targetIssue: hasSufficientData ? '当前无明显短板，进入进阶提质阶段' : '数据样本较少',
      drillPlan: hasSufficientData
        ? '建议每周安排 1 次「同动作旋转变化训练」与 1 次「正反手随机落点训练」，巩固现有得分率并提升关键分抗压能力。'
        : '建议先完成 2 场以上比赛的逐分记录（可使用快速模式），并在专项训练页记录 2-3 次基础发球/正反手成功率，系统将自动生成精准短板训练方案。',
      suggestedDrillType: hasSufficientData ? 'same_motion_spin_change' : 'serve_spin_random',
      evidence: `当前比赛 ${overview.totalMatches} 场，逐分 ${overview.totalPoints} 分`,
      sampleSize: overview.totalPoints,
    });
  }

  return {
    generatedAt,
    totalMatches: matches.length,
    totalPoints: points.length,
    hasSufficientData,
    sampleNotice,
    strengths,
    lossCauses,
    serveReceiveAssessment,
    balanceAssessment,
    effectiveCombos,
    trendAssessment,
    recommendations,
  };
}
