import type { Handedness, Placement, RallyStage } from './domain';

export interface TelemetryVideoInfo {
  /** 仅保存文件名（basename），不包含本机绝对路径，保护隐私 */
  filename: string;
  fps: number;
  width: number;
  height: number;
  durationSec: number;
}

export interface TelemetryCalibration {
  tableWidthMm: number; // 1525.0
  tableLengthMm: number; // 2740.0
  /** 球台四角图像像素坐标：[左上, 右上, 右下, 左下] */
  imageCornersPx: [number, number][];
  /** 3x3 透视单应性矩阵（图像像素 -> 球台毫米坐标） */
  homographyMatrix: number[][];
  reprojectionErrorMm: number;
  serverSide: 'near' | 'far';
  opponentHandedness: Handedness;
}

export interface TelemetryBounce {
  timestampSec: number;
  /** ITTF 球台宽度方向坐标 (0..1525 mm，自左向右) */
  tableXMm: number;
  /** ITTF 球台长度方向坐标 (0..2740 mm，0 为远端对手端线，1370 为球网，2740 为近端我方端线) */
  tableYMm: number;
  half: 'opponent' | 'self';
  placement: Placement;
  confidence: number; // 0..1
}

export interface TelemetrySwingEvent {
  timestampSec: number;
  side: 'forehand' | 'backhand' | 'neutral';
  recoveryTimeSec: number | null;
  peakSpeedNorm: number;
  confidence: number; // 0..1
}

export interface TelemetryPoseMetrics {
  backend: 'mediapipe_pose' | 'yolo_pose' | 'optical_flow_fallback';
  dominantSide: 'forehand' | 'backhand' | 'mixed' | 'unknown';
  avgSwingIntervalSec: number | null;
  avgRecoveryTimeSec: number | null;
  peakWristSpeedNorm: number | null;
  swingEvents: TelemetrySwingEvent[];
}

export interface TelemetryRallyClip {
  clipId: string;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  confidence: number; // 0..1
  estimatedHitCount: number;
  bounces: TelemetryBounce[];
  poseMetrics: TelemetryPoseMetrics;
  suggestedFields: {
    rallyStage?: RallyStage;
    servePlacement?: Placement;
  };
}

export interface TelemetrySummary {
  totalVideoDurationSec: number;
  activePlayDurationSec: number;
  deadTimeRemovedSec: number;
  deadTimeRatio: number; // 0..1
  rallyCount: number;
  avgRallyDurationSec: number;
  detectedBounceCount: number;
  avgSwingIntervalSec: number | null;
  avgRecoveryTimeSec: number | null;
}

export interface TelemetryAnalysisBundle {
  schemaVersion: 1;
  appName: 'PingPong Lab Telemetry';
  analyzerVersion: string;
  generatedAt: string;
  isDemo?: boolean;
  video: TelemetryVideoInfo;
  calibration: TelemetryCalibration;
  rallies: TelemetryRallyClip[];
  summary: TelemetrySummary;
}
