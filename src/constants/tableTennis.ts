import type {
  DrillType,
  GripType,
  KeySide,
  MatchFormat,
  MatchType,
  PlayerProfile,
  PointOutcomeType,
  RallyStage,
  ReceiveEffect,
  SpinStrength,
  SpinType,
  TableDepth,
  TableSide,
  TechniqueSide,
} from '../types/domain';

export const GRIP_LABELS: Record<GripType, string> = {
  shakehand: '横板',
  penhold_rpb: '直板横打',
  penhold_traditional: '传统直板推挡',
};

export const PLAY_STYLE_PRESETS = [
  '弧圈结合快攻',
  '快攻结合弧圈',
  '近台快攻',
  '传统直板左推右攻',
  '直板横打两面弧圈',
  '削球防守反击',
  '颗粒长胶/生胶控制',
  '全面控制反击',
];

export const MATCH_TYPE_LABELS: Record<MatchType, string> = {
  official: '正式比赛',
  club_league: '俱乐部积分赛',
  practice_match: '队内对抗赛',
};

export const MATCH_FORMAT_LABELS: Record<MatchFormat, string> = {
  bo3: '三局两胜',
  bo5: '五局三胜',
  bo7: '七局四胜',
  single: '单局赛',
};

export const SPIN_LABELS: Record<SpinType, string> = {
  topspin: '上旋',
  backspin: '下旋',
  sidespin_top: '侧上旋',
  sidespin_back: '侧下旋',
  sidespin: '纯侧旋',
  no_spin: '不转',
};

export const SPIN_STRENGTH_LABELS: Record<SpinStrength, string> = {
  weak: '弱转',
  medium: '中转',
  strong: '强转',
};

export const TABLE_SIDE_LABELS: Record<TableSide, string> = {
  forehand: '正手位',
  middle: '中路',
  backhand: '反手位',
};

export const TABLE_DEPTH_LABELS: Record<TableDepth, string> = {
  short: '短球（台内）',
  half_long: '半出台',
  long: '长球（底线）',
};

export const TABLE_DEPTH_SHORT_LABELS: Record<TableDepth, string> = {
  short: '短球',
  half_long: '半出台',
  long: '长球',
};

export const DEFAULT_SERVE_TYPES = [
  '正手发球',
  '反手发球',
  '勾手发球',
  '逆旋转发球',
  '下蹲发球',
  '正手急长奔球',
  '正手转不转发球',
];

export const DEFAULT_RECEIVE_TECHNIQUES = [
  '摆短',
  '劈长',
  '挑打',
  '拧拉',
  '搓球',
  '推挡',
  '直接抢拉',
  '反手快拨',
  '控制回摆',
];

export interface BuiltInStrokeTechnique {
  name: string;
  side: TechniqueSide;
  category: 'attack' | 'control' | 'defense';
  grips?: GripType[];
}

export const DEFAULT_STROKE_TECHNIQUES: BuiltInStrokeTechnique[] = [
  { name: '正手弧圈', side: 'forehand', category: 'attack' },
  { name: '侧拐弧圈', side: 'forehand', category: 'attack' },
  { name: '正手快攻', side: 'forehand', category: 'attack' },
  { name: '正手拉下旋', side: 'forehand', category: 'attack' },
  { name: '正手挑打', side: 'forehand', category: 'attack' },
  { name: '反手快撕', side: 'backhand', category: 'attack' },
  { name: '直板横打', side: 'backhand', category: 'attack', grips: ['penhold_rpb'] },
  { name: '反手弧圈', side: 'backhand', category: 'attack' },
  { name: '反手弹击', side: 'backhand', category: 'attack' },
  { name: '反手拧拉', side: 'backhand', category: 'attack' },
  { name: '推挡', side: 'backhand', category: 'control', grips: ['penhold_traditional', 'penhold_rpb'] },
  { name: '反手快拨', side: 'backhand', category: 'control' },
  { name: '防守反击', side: 'neutral', category: 'defense' },
  { name: '削球控制', side: 'neutral', category: 'defense' },
  { name: '中远台相持', side: 'neutral', category: 'control' },
];

export const RECEIVE_EFFECT_LABELS: Record<ReceiveEffect, string> = {
  direct_win: '接发直接得分',
  advantage: '接发占优/抢先手',
  neutral: '平稳过渡/均势',
  passive: '冒高/陷入被动',
  error: '接发失误',
};

export const RALLY_STAGE_LABELS: Record<RallyStage, string> = {
  serve_receive: '发接发（1-2板）',
  third_fourth: '前三四板（3-4板）',
  short_rally: '中短相持（5-6板）',
  long_rally: '长相持（7板+）',
};

export const POINT_OUTCOME_LABELS: Record<PointOutcomeType, string> = {
  active_win: '主动得分',
  active_error: '主动失误',
  passive_loss: '被动失分',
  opponent_error: '对手失误',
};

export const KEY_SIDE_LABELS: Record<KeySide, string> = {
  forehand: '正手',
  backhand: '反手',
  serve: '发球',
  receive: '接发球',
  footwork: '步法/站位',
};

export const QUICK_REASON_PRESETS: Record<PointOutcomeType, string[]> = {
  active_win: [
    '发球直接得分',
    '发球抢攻得分',
    '接发拧拉/挑打得分',
    '正手弧圈冲穿',
    '反手快撕/弹击得分',
    '落点调动空档',
    '防守反击制胜',
  ],
  active_error: [
    '发球下网/出界',
    '接发判断旋转失误',
    '抢拉下旋下网',
    '正手拉球出界',
    '反手相持失误',
    '步法不到位失误',
    '机会球打丢',
  ],
  passive_loss: [
    '发球冒高被抢攻',
    '接发偏长被对手抢冲',
    '中路追身顶住失分',
    '正手大角度空档被打穿',
    '相持变线不及被压制',
  ],
  opponent_error: [
    '对手吃发球失误',
    '对手抢攻出界/下网',
    '对手接发摆短下网',
    '对手相持变线失误',
  ],
};

export const DRILL_TYPE_LABELS: Record<DrillType, string> = {
  serve_spin_random: '随机发球旋转训练',
  serve_placement_random: '随机发球落点训练',
  same_motion_spin_change: '同动作旋转变化训练',
  fh_bh_placement: '正反手定点/随机落点训练',
  third_ball_transition: '第三板衔接抢攻训练',
  custom: '自定义专项训练',
};

export function createDefaultProfile(): PlayerProfile {
  return {
    id: 'default',
    name: '未命名球友',
    handedness: 'right',
    grip: 'shakehand',
    playStyle: '弧圈结合快攻',
    equipment: {
      blade: '',
      forehandRubber: '',
      backhandRubber: '',
    },
    commonTechniques: ['正手弧圈', '反手快撕', '摆短', '拧拉'],
    strengths: ['正手抢攻', '发球落点控制'],
    customServeTypes: [],
    customReceiveTechniques: [],
    customStrokeTechniques: [],
    notes: '',
    updatedAt: new Date().toISOString(),
  };
}

export function getAllServeTypes(profile: PlayerProfile): string[] {
  return Array.from(new Set([...DEFAULT_SERVE_TYPES, ...profile.customServeTypes]));
}

export function getAllReceiveTechniques(profile: PlayerProfile): string[] {
  return Array.from(
    new Set([...DEFAULT_RECEIVE_TECHNIQUES, ...profile.customReceiveTechniques]),
  );
}

export function getAllStrokeTechniques(
  profile: PlayerProfile,
): { name: string; side: TechniqueSide; category: string }[] {
  const map = new Map<string, { name: string; side: TechniqueSide; category: string }>();
  for (const item of DEFAULT_STROKE_TECHNIQUES) {
    map.set(item.name, { name: item.name, side: item.side, category: item.category });
  }
  for (const custom of profile.customStrokeTechniques) {
    map.set(custom.name, {
      name: custom.name,
      side: custom.side,
      category: custom.category,
    });
  }
  return Array.from(map.values());
}

export function inferTechniqueSide(
  techniqueName: string | undefined,
  profile?: PlayerProfile,
): TechniqueSide {
  if (!techniqueName) return 'neutral';
  if (profile) {
    const custom = profile.customStrokeTechniques.find((t) => t.name === techniqueName);
    if (custom) return custom.side;
  }
  const builtIn = DEFAULT_STROKE_TECHNIQUES.find((t) => t.name === techniqueName);
  if (builtIn) return builtIn.side;

  if (techniqueName.includes('正手') || techniqueName.includes('侧拐')) return 'forehand';
  if (
    techniqueName.includes('反手') ||
    techniqueName.includes('横打') ||
    techniqueName.includes('推挡') ||
    techniqueName.includes('拧拉')
  ) {
    return 'backhand';
  }
  return 'neutral';
}
