export type Handedness = 'right' | 'left';

export type GripType = 'shakehand' | 'penhold_rpb' | 'penhold_traditional';

export type SpinType =
  | 'topspin'
  | 'backspin'
  | 'sidespin_top'
  | 'sidespin_back'
  | 'sidespin'
  | 'no_spin';

export type SpinStrength = 'weak' | 'medium' | 'strong';

export type TableSide = 'forehand' | 'middle' | 'backhand';

export type TableDepth = 'short' | 'half_long' | 'long';

export interface Placement {
  side: TableSide;
  depth: TableDepth;
}

export type TechniqueSide = 'forehand' | 'backhand' | 'neutral';

export interface CustomTechnique {
  id: string;
  name: string;
  side: TechniqueSide;
  category: 'serve' | 'receive' | 'attack' | 'control' | 'defense';
}

export interface PlayerEquipment {
  blade: string;
  forehandRubber: string;
  backhandRubber: string;
}

export interface PlayerProfile {
  id: string;
  name: string;
  handedness: Handedness;
  grip: GripType;
  playStyle: string;
  equipment: PlayerEquipment;
  commonTechniques: string[];
  strengths: string[];
  customServeTypes: string[];
  customReceiveTechniques: string[];
  customStrokeTechniques: CustomTechnique[];
  notes: string;
  updatedAt: string;
}

export type MatchType = 'official' | 'club_league' | 'practice_match';
export type MatchFormat = 'bo3' | 'bo5' | 'bo7' | 'single';

export interface GameScore {
  gameNumber: number;
  selfScore: number;
  opponentScore: number;
}

export interface MatchRecord {
  id: string;
  date: string; // YYYY-MM-DD
  opponent: string;
  opponentStyle?: string;
  matchType: MatchType;
  format: MatchFormat;
  games: GameScore[];
  selfGamesWon: number;
  opponentGamesWon: number;
  result: 'win' | 'loss';
  notes: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ReceiveEffect =
  | 'direct_win'
  | 'advantage'
  | 'neutral'
  | 'passive'
  | 'error';

export type StrokeOutcome = 'direct_win' | 'in_play' | 'error';

export type RallyStage =
  | 'serve_receive'
  | 'third_fourth'
  | 'short_rally'
  | 'long_rally';

export type PointOutcomeType =
  | 'active_win'
  | 'active_error'
  | 'passive_loss'
  | 'opponent_error';

export type KeySide = 'forehand' | 'backhand' | 'serve' | 'receive' | 'footwork';

export interface RallyStrokeEntry {
  technique: string;
  side?: TechniqueSide;
  outcome: StrokeOutcome;
}

export interface PointRecord {
  id: string;
  matchId: string;
  gameNumber: number;
  pointIndex: number;
  scoreBefore?: { self: number; opponent: number };
  recordMode: 'quick' | 'detailed';
  server: 'self' | 'opponent';

  // 发球维度（可选）
  serveType?: string;
  serveSpin?: SpinType;
  serveSpinStrength?: SpinStrength;
  servePlacement?: Placement;
  serveFault?: boolean;
  serveDirectWin?: boolean;

  // 接发球维度（可选）
  receiveTechnique?: string;
  receiveEffect?: ReceiveEffect;

  // 第三板、第四板技术（可选）
  thirdBallTechnique?: string;
  thirdBallOutcome?: StrokeOutcome;
  fourthBallTechnique?: string;
  fourthBallOutcome?: StrokeOutcome;

  // 相持阶段（可选）
  rallyStage?: RallyStage;
  rallyTechniques?: RallyStrokeEntry[];

  // 胜负归因
  winner: 'self' | 'opponent';
  pointOutcomeType: PointOutcomeType;
  keySide?: KeySide;
  reason?: string;
  isKeyPoint?: boolean;
  isDemo?: boolean;
  createdAt: string;

  /** 预留给后续视频/OpenCV 球路追踪的关联字段 */
  telemetryRef?: {
    videoTimestampSec?: number;
    clipId?: string;
  };
}

export type DrillType =
  | 'serve_spin_random'
  | 'serve_placement_random'
  | 'same_motion_spin_change'
  | 'fh_bh_placement'
  | 'third_ball_transition'
  | 'custom';

export interface TrainingSession {
  id: string;
  date: string; // YYYY-MM-DD
  drillType: DrillType;
  title: string;
  targetTechnique?: string;
  serveType?: string;
  serveSpin?: SpinType;
  placement?: Placement;
  totalAttempts: number;
  successCount: number;
  successRate: number; // 0..1
  durationMinutes?: number;
  notes: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface AppSettings {
  id: string;
  theme: 'light' | 'dark' | 'system';
  defaultRecordMode: 'quick' | 'detailed';
  showDemoData: boolean;
}

export interface ExportBundle {
  schemaVersion: 1;
  appName: 'PingPong Lab';
  exportedAt: string;
  profile: PlayerProfile;
  matches: MatchRecord[];
  points: PointRecord[];
  trainings: TrainingSession[];
  settings?: AppSettings;
}

export type PageRoute =
  | 'dashboard'
  | 'matches'
  | 'training'
  | 'analysis'
  | 'report'
  | 'telemetry'
  | 'profile'
  | 'settings';
