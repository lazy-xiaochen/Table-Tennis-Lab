import type { ExportBundle } from '../types/domain';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  bundle?: ExportBundle;
}

const VALID_WINNERS = new Set(['self', 'opponent']);
const VALID_SERVERS = new Set(['self', 'opponent']);
const VALID_OUTCOMES = new Set(['active_win', 'active_error', 'passive_loss', 'opponent_error']);
const VALID_HANDEDNESS = new Set(['right', 'left']);
const VALID_GRIPS = new Set(['shakehand', 'penhold_rpb', 'penhold_traditional']);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function validateImportBundle(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['文件内容不是有效的 JSON 对象'], warnings };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.appName !== 'PingPong Lab') {
    errors.push('文件缺少有效标识（appName 必须为 "PingPong Lab"）');
  }

  if (obj.schemaVersion !== 1) {
    errors.push(`不支持的数据结构版本：${String(obj.schemaVersion ?? '未知')}（当前支持版本 1）`);
  }

  if (!obj.profile || typeof obj.profile !== 'object') {
    errors.push('缺少个人技术档案（profile）数据');
  } else {
    const p = obj.profile as Record<string, unknown>;
    if (!VALID_HANDEDNESS.has(String(p.handedness))) {
      errors.push('个人档案中的持拍手（handedness）不合法');
    }
    if (!VALID_GRIPS.has(String(p.grip))) {
      errors.push('个人档案中的握拍方式（grip）不合法');
    }
  }

  if (!Array.isArray(obj.matches)) {
    errors.push('缺少比赛记录列表（matches 必须为数组）');
  }
  if (!Array.isArray(obj.points)) {
    errors.push('缺少逐分记录列表（points 必须为数组）');
  }
  if (!Array.isArray(obj.trainings)) {
    errors.push('缺少专项训练列表（trainings 必须为数组）');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const matches = obj.matches as Record<string, unknown>[];
  const points = obj.points as Record<string, unknown>[];
  const trainings = obj.trainings as Record<string, unknown>[];

  const matchIds = new Set<string>();
  let dupMatchCount = 0;

  matches.forEach((m, idx) => {
    if (!m || typeof m !== 'object') {
      errors.push(`第 ${idx + 1} 条比赛记录格式无效`);
      return;
    }
    if (typeof m.id !== 'string' || !m.id.trim()) {
      errors.push(`第 ${idx + 1} 条比赛记录缺少 id`);
    } else if (matchIds.has(m.id)) {
      dupMatchCount++;
    } else {
      matchIds.add(m.id);
    }
    if (typeof m.date !== 'string' || !DATE_REGEX.test(m.date)) {
      errors.push(`第 ${idx + 1} 条比赛记录日期格式无效（应为 YYYY-MM-DD）`);
    }
    if (typeof m.opponent !== 'string' || !m.opponent.trim()) {
      errors.push(`第 ${idx + 1} 条比赛记录缺少对手名称`);
    }
    if (!Array.isArray(m.games)) {
      errors.push(`第 ${idx + 1} 条比赛记录的逐局比分（games）必须为数组`);
    }
  });

  if (dupMatchCount > 0) {
    warnings.push(`检测到 ${dupMatchCount} 条重复比赛 ID，导入时将自动去重保留最后一条`);
  }

  const pointIds = new Set<string>();
  let orphanPointCount = 0;
  let dupPointCount = 0;

  points.forEach((pt, idx) => {
    if (!pt || typeof pt !== 'object') {
      errors.push(`第 ${idx + 1} 条逐分记录格式无效`);
      return;
    }
    if (typeof pt.id !== 'string' || !pt.id.trim()) {
      errors.push(`第 ${idx + 1} 条逐分记录缺少 id`);
    } else if (pointIds.has(pt.id)) {
      dupPointCount++;
    } else {
      pointIds.add(pt.id);
    }
    if (typeof pt.matchId !== 'string' || !pt.matchId.trim()) {
      errors.push(`第 ${idx + 1} 条逐分记录缺少关联比赛 matchId`);
    } else if (!matchIds.has(pt.matchId)) {
      orphanPointCount++;
    }
    if (!VALID_SERVERS.has(String(pt.server))) {
      errors.push(`第 ${idx + 1} 条逐分记录发球方（server）不合法`);
    }
    if (!VALID_WINNERS.has(String(pt.winner))) {
      errors.push(`第 ${idx + 1} 条逐分记录得分方（winner）不合法`);
    }
    if (!VALID_OUTCOMES.has(String(pt.pointOutcomeType))) {
      errors.push(`第 ${idx + 1} 条逐分记录得失分类型（pointOutcomeType）不合法`);
    }
  });

  if (dupPointCount > 0) {
    warnings.push(`检测到 ${dupPointCount} 条重复逐分 ID，导入时将自动去重`);
  }
  if (orphanPointCount > 0) {
    warnings.push(`检测到 ${orphanPointCount} 条孤立逐分记录（无对应比赛 ID），将在导入时忽略`);
  }

  trainings.forEach((t, idx) => {
    if (!t || typeof t !== 'object') {
      errors.push(`第 ${idx + 1} 条训练记录格式无效`);
      return;
    }
    if (typeof t.id !== 'string' || !t.id.trim()) {
      errors.push(`第 ${idx + 1} 条训练记录缺少 id`);
    }
    if (typeof t.date !== 'string' || !DATE_REGEX.test(t.date)) {
      errors.push(`第 ${idx + 1} 条训练记录日期格式无效`);
    }
    const attempts = Number(t.totalAttempts);
    const success = Number(t.successCount);
    if (!Number.isFinite(attempts) || attempts < 0) {
      errors.push(`第 ${idx + 1} 条训练记录总次数无效`);
    }
    if (!Number.isFinite(success) || success < 0 || success > attempts) {
      warnings.push(`第 ${idx + 1} 条训练记录成功次数超出总次数范围，导入时将自动修正`);
    }
  });

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  return {
    valid: true,
    errors: [],
    warnings,
    bundle: obj as unknown as ExportBundle,
  };
}
