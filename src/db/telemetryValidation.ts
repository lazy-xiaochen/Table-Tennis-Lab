import type { TelemetryAnalysisBundle } from '../types/telemetry';

export interface TelemetryValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  bundle?: TelemetryAnalysisBundle;
}

export function validateTelemetryBundle(raw: unknown): TelemetryValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['文件内容不是有效的 JSON 对象'], warnings };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.appName !== 'PingPong Lab Telemetry') {
    errors.push('缺少有效遥测标识（appName 必须为 "PingPong Lab Telemetry"）');
  }
  if (obj.schemaVersion !== 1) {
    errors.push(`不支持的遥测版本：${String(obj.schemaVersion ?? '未知')}（当前支持版本 1）`);
  }

  if (!obj.video || typeof obj.video !== 'object') {
    errors.push('缺少视频元数据（video）');
  } else {
    const v = obj.video as Record<string, unknown>;
    if (typeof v.filename !== 'string' || !v.filename.trim()) {
      errors.push('视频元数据缺少 filename');
    }
    if (!Number.isFinite(Number(v.fps)) || Number(v.fps) <= 0) {
      errors.push('视频帧率（fps）必须为正数');
    }
    if (!Number.isFinite(Number(v.durationSec)) || Number(v.durationSec) < 0) {
      errors.push('视频时长（durationSec）不合法');
    }
  }

  if (!obj.calibration || typeof obj.calibration !== 'object') {
    errors.push('缺少球台透视标定信息（calibration）');
  } else {
    const cal = obj.calibration as Record<string, unknown>;
    if (!Array.isArray(cal.imageCornersPx) || cal.imageCornersPx.length !== 4) {
      errors.push('球台四角标定点（imageCornersPx）必须包含 4 个坐标点');
    }
    if (!Array.isArray(cal.homographyMatrix) || cal.homographyMatrix.length !== 3) {
      errors.push('单应性矩阵（homographyMatrix）必须为 3×3 矩阵');
    }
  }

  if (!Array.isArray(obj.rallies)) {
    errors.push('缺少有效回合列表（rallies 必须为数组）');
  } else {
    let lowConfidenceCount = 0;
    (obj.rallies as Record<string, unknown>[]).forEach((r, idx) => {
      if (!r || typeof r !== 'object') {
        errors.push(`第 ${idx + 1} 条回合格式无效`);
        return;
      }
      if (typeof r.clipId !== 'string' || !r.clipId.trim()) {
        errors.push(`第 ${idx + 1} 条回合缺少 clipId`);
      }
      const start = Number(r.startSec);
      const end = Number(r.endSec);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
        errors.push(`第 ${idx + 1} 条回合起止时间无效`);
      }
      const conf = Number(r.confidence);
      if (Number.isFinite(conf) && conf < 0.7) {
        lowConfidenceCount++;
      }
    });
    if (lowConfidenceCount > 0) {
      warnings.push(
        `包含 ${lowConfidenceCount} 个低置信度（< 70%）自动检测回合，建议在写入正式比赛统计前逐一结合视频复核`,
      );
    }
  }

  if (!obj.summary || typeof obj.summary !== 'object') {
    errors.push('缺少汇总统计字段（summary）');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  return {
    valid: true,
    errors: [],
    warnings,
    bundle: obj as unknown as TelemetryAnalysisBundle,
  };
}
