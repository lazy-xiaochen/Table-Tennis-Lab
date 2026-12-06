import type {
  ExportBundle,
  MatchRecord,
  PointRecord,
  TrainingSession,
} from '../types/domain';
import {
  DRILL_TYPE_LABELS,
  KEY_SIDE_LABELS,
  MATCH_FORMAT_LABELS,
  MATCH_TYPE_LABELS,
  POINT_OUTCOME_LABELS,
  RALLY_STAGE_LABELS,
  RECEIVE_EFFECT_LABELS,
  SPIN_LABELS,
  SPIN_STRENGTH_LABELS,
  TABLE_DEPTH_SHORT_LABELS,
  TABLE_SIDE_LABELS,
} from '../constants/tableTennis';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  // Add UTF-8 BOM for Microsoft Excel compatibility with Chinese characters
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

export function matchesToCsv(matches: MatchRecord[]): string {
  const headers = [
    '比赛ID',
    '日期',
    '对手',
    '对手打法',
    '比赛性质',
    '赛制',
    '胜负',
    '大比分',
    '逐局比分',
    '备注',
    '是否演示数据',
  ];
  const rows = matches.map((m) => [
    m.id,
    m.date,
    m.opponent,
    m.opponentStyle ?? '',
    MATCH_TYPE_LABELS[m.matchType] ?? m.matchType,
    MATCH_FORMAT_LABELS[m.format] ?? m.format,
    m.result === 'win' ? '胜' : '负',
    `${m.selfGamesWon}:${m.opponentGamesWon}`,
    m.games.map((g) => `${g.selfScore}-${g.opponentScore}`).join(' / '),
    m.notes,
    m.isDemo ? '是' : '否',
  ]);
  return toCsv(headers, rows);
}

export function pointsToCsv(points: PointRecord[], matches: MatchRecord[]): string {
  const matchMap = new Map(matches.map((m) => [m.id, m]));
  const headers = [
    '逐分ID',
    '比赛日期',
    '对手',
    '局数',
    '分序',
    '发球方',
    '发球方式',
    '发球旋转',
    '旋转强弱',
    '发球落点',
    '发球失误',
    '发球直接得分',
    '接发球技术',
    '接发球效果',
    '第三板技术',
    '第三板结果',
    '第四板技术',
    '第四板结果',
    '回合阶段',
    '相持技术',
    '得分方',
    '得失分归类',
    '关键侧向',
    '原因说明',
    '是否演示数据',
  ];
  const rows = points.map((p) => {
    const match = matchMap.get(p.matchId);
    const placementStr = p.servePlacement
      ? `${TABLE_SIDE_LABELS[p.servePlacement.side]}-${TABLE_DEPTH_SHORT_LABELS[p.servePlacement.depth]}`
      : '';
    const rallyTechStr = (p.rallyTechniques ?? [])
      .map((t) => `${t.technique}(${t.outcome})`)
      .join('; ');

    return [
      p.id,
      match?.date ?? '',
      match?.opponent ?? '',
      p.gameNumber,
      p.pointIndex,
      p.server === 'self' ? '我方发球' : '对手发球',
      p.serveType ?? '',
      p.serveSpin ? SPIN_LABELS[p.serveSpin] : '',
      p.serveSpinStrength ? SPIN_STRENGTH_LABELS[p.serveSpinStrength] : '',
      placementStr,
      p.serveFault ? '是' : '否',
      p.serveDirectWin ? '是' : '否',
      p.receiveTechnique ?? '',
      p.receiveEffect ? RECEIVE_EFFECT_LABELS[p.receiveEffect] : '',
      p.thirdBallTechnique ?? '',
      p.thirdBallOutcome ?? '',
      p.fourthBallTechnique ?? '',
      p.fourthBallOutcome ?? '',
      p.rallyStage ? RALLY_STAGE_LABELS[p.rallyStage] : '',
      rallyTechStr,
      p.winner === 'self' ? '我方得分' : '对手得分',
      POINT_OUTCOME_LABELS[p.pointOutcomeType],
      p.keySide ? KEY_SIDE_LABELS[p.keySide] : '',
      p.reason ?? '',
      p.isDemo ? '是' : '否',
    ];
  });
  return toCsv(headers, rows);
}

export function trainingsToCsv(trainings: TrainingSession[]): string {
  const headers = [
    '训练ID',
    '日期',
    '训练项目',
    '标题',
    '目标技术',
    '总次数',
    '成功次数',
    '成功率(%)',
    '时长(分钟)',
    '备注',
    '是否演示数据',
  ];
  const rows = trainings.map((t) => [
    t.id,
    t.date,
    DRILL_TYPE_LABELS[t.drillType] ?? t.drillType,
    t.title,
    t.targetTechnique ?? '',
    t.totalAttempts,
    t.successCount,
    (t.successRate * 100).toFixed(1),
    t.durationMinutes ?? '',
    t.notes,
    t.isDemo ? '是' : '否',
  ]);
  return toCsv(headers, rows);
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadBundleJson(bundle: ExportBundle): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(bundle, null, 2),
    `pingpong-lab-backup-${dateTag}.json`,
    'application/json;charset=utf-8',
  );
}
