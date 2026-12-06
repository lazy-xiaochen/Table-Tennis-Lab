import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  DrillType,
  Placement,
  SpinStrength,
  SpinType,
  TableDepth,
  TableSide,
  TrainingSession,
} from '../types/domain';
import {
  DRILL_TYPE_LABELS,
  getAllServeTypes,
  getAllStrokeTechniques,
  SPIN_LABELS,
  SPIN_STRENGTH_LABELS,
  TABLE_DEPTH_SHORT_LABELS,
  TABLE_SIDE_LABELS,
} from '../constants/tableTennis';
import { computeTrainingSummary, formatPct } from '../analytics/engine';
import { generateId } from '../db/database';
import { Card, ConfirmDialog, KpiCard, SectionHeader } from '../components/UiPrimitives';
import { TableCourt } from '../components/TableCourt';
import { EChartBox } from '../components/EChartBox';
import type { EChartsOption } from 'echarts';

interface DrillCue {
  headline: string;
  detail: string;
  placement?: Placement;
  spin?: SpinType;
}

const ALL_SPINS: SpinType[] = [
  'backspin',
  'no_spin',
  'sidespin_back',
  'sidespin_top',
  'topspin',
  'sidespin',
];
const ALL_SIDES: TableSide[] = ['forehand', 'middle', 'backhand'];
const ALL_DEPTHS: TableDepth[] = ['short', 'half_long', 'long'];
const STRENGTHS: SpinStrength[] = ['weak', 'medium', 'strong'];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function TrainingPage() {
  const {
    profile,
    activeTrainings,
    settings,
    trainingPreselect,
    saveTraining,
    deleteTraining,
    showToast,
  } = useApp();

  const [drillType, setDrillType] = useState<DrillType>(
    trainingPreselect ?? 'serve_spin_random',
  );
  const [sameMotionServe, setSameMotionServe] = useState('勾手发球');
  const [sameMotionPair, setSameMotionPair] = useState<'down_no' | 'side_up_down'>('side_up_down');
  const [fhBhMode, setFhBhMode] = useState<'fixed_fh' | 'two_point' | 'random_three'>('random_three');
  const [targetTech, setTargetTech] = useState('正手弧圈');

  // Active cue & live counter
  const [cue, setCue] = useState<DrillCue | null>(null);
  const [autoIntervalSec, setAutoIntervalSec] = useState<number>(0); // 0 = manual
  const [autoRunning, setAutoRunning] = useState(false);

  const [attempts, setAttempts] = useState(0);
  const [successes, setSuccesses] = useState(0);
  const [historyStack, setHistoryStack] = useState<boolean[]>([]);
  const [durationMin, setDurationMin] = useState(20);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  // Manual quick-log drawer
  const [showManualLog, setShowManualLog] = useState(false);
  const [manualDate, setManualDate] = useState(new Date().toISOString().slice(0, 10));
  const [manualTitle, setManualTitle] = useState('');
  const [manualAttempts, setManualAttempts] = useState(50);
  const [manualSuccess, setManualSuccess] = useState(38);
  const [manualDuration, setManualDuration] = useState(25);
  const [manualNotes, setManualNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<TrainingSession | null>(null);

  useEffect(() => {
    if (trainingPreselect) {
      setDrillType(trainingPreselect);
    }
  }, [trainingPreselect]);

  const serveTypes = useMemo(() => getAllServeTypes(profile), [profile]);
  const strokeTechs = useMemo(() => getAllStrokeTechniques(profile), [profile]);

  const generateCue = useCallback((): DrillCue => {
    if (drillType === 'serve_spin_random') {
      const spin = pickRandom(ALL_SPINS);
      const strength = pickRandom(STRENGTHS);
      const srv = pickRandom(serveTypes.slice(0, 5));
      return {
        headline: `${SPIN_STRENGTH_LABELS[strength]}${SPIN_LABELS[spin]}`,
        detail: `建议动作：${srv} · 保持抛球高度与引拍节奏一致`,
        spin,
      };
    }
    if (drillType === 'serve_placement_random') {
      const side = pickRandom(ALL_SIDES);
      const depth = pickRandom(ALL_DEPTHS);
      return {
        headline: `${TABLE_SIDE_LABELS[side]} · ${TABLE_DEPTH_SHORT_LABELS[depth]}`,
        detail:
          depth === 'short'
            ? '要求：第二跳落在对方台内，严禁半出台'
            : depth === 'long'
              ? '要求：第一跳靠近己方端线，第二跳压对手底线'
              : '要求：第二跳落于端线附近制造对手犹豫',
        placement: { side, depth },
      };
    }
    if (drillType === 'same_motion_spin_change') {
      const pair: SpinType[] =
        sameMotionPair === 'down_no' ? ['backspin', 'no_spin'] : ['sidespin_back', 'sidespin_top'];
      const spin = pickRandom(pair);
      const placement: Placement = { side: pickRandom(ALL_SIDES), depth: pickRandom(['short', 'long']) };
      return {
        headline: `${sameMotionServe} → ${SPIN_LABELS[spin]}`,
        detail: `保持完全一致的引拍与挥拍轨迹，落点目标：${TABLE_SIDE_LABELS[placement.side]}${TABLE_DEPTH_SHORT_LABELS[placement.depth]}`,
        spin,
        placement,
      };
    }
    if (drillType === 'fh_bh_placement') {
      if (fhBhMode === 'fixed_fh') {
        return {
          headline: '正手定点连续攻/拉',
          detail: '目标落点：斜线正手大角，强调重心还原与摩擦稳定性',
          placement: { side: 'forehand', depth: 'long' },
        };
      }
      if (fhBhMode === 'two_point') {
        const side: TableSide = pickRandom(['forehand', 'backhand']);
        return {
          headline: side === 'forehand' ? '侧身/正手位击球' : '反手位衔接击球',
          detail: '两点摆速转换训练：先动脚后挥拍，保持击球点在身前',
          placement: { side, depth: 'long' },
        };
      }
      const side = pickRandom(ALL_SIDES);
      const sideText =
        side === 'forehand' ? '正手大角' : side === 'middle' ? '中路追身' : '反手底线';
      return {
        headline: `随机落点 → ${sideText}`,
        detail: `使用「${targetTech}」完成高质量回球，注意中路追身时的让位与引拍`,
        placement: { side, depth: 'long' },
      };
    }
    if (drillType === 'third_ball_transition') {
      const srvSide = pickRandom(ALL_SIDES);
      const srvDepth = pickRandom(['short', 'long'] as TableDepth[]);
      const oppReply = pickRandom(['对手摆短正手位', '对手劈长反手底线', '对手搓中路偏长']);
      const thirdTech = pickRandom(['正手弧圈抢冲', '正手拉下旋高吊', '反手快撕上手', '正手挑打']);
      return {
        headline: `发${TABLE_SIDE_LABELS[srvSide]}${TABLE_DEPTH_SHORT_LABELS[srvDepth]} → ${thirdTech}`,
        detail: `想定回球：${oppReply} · 发球后立即小碎步还原，衔接第三板`,
        placement: { side: srvSide, depth: srvDepth },
      };
    }
    return {
      headline: `自定义专项：${targetTech}`,
      detail: '按设定节奏完成动作并记录每次命中情况',
    };
  }, [drillType, sameMotionServe, sameMotionPair, fhBhMode, targetTech, serveTypes]);

  useEffect(() => {
    setCue(generateCue());
  }, [generateCue]);

  useEffect(() => {
    if (!autoRunning || autoIntervalSec <= 0) return;
    const id = window.setInterval(() => {
      setCue(generateCue());
    }, autoIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRunning, autoIntervalSec, generateCue]);

  const recordTrial = (isSuccess: boolean) => {
    setAttempts((a) => a + 1);
    if (isSuccess) setSuccesses((s) => s + 1);
    setHistoryStack((prev) => [...prev, isSuccess]);
    setCue(generateCue());
  };

  const undoTrial = () => {
    if (historyStack.length === 0) return;
    const last = historyStack[historyStack.length - 1];
    setHistoryStack((prev) => prev.slice(0, -1));
    setAttempts((a) => Math.max(0, a - 1));
    if (last) setSuccesses((s) => Math.max(0, s - 1));
  };

  const handleSaveDrillSession = async () => {
    if (attempts <= 0) {
      showToast('请先记录至少 1 次训练尝试后再保存', 'warning');
      return;
    }
    const title = sessionTitle.trim() || `${DRILL_TYPE_LABELS[drillType]}（${targetTech}）`;
    const session: TrainingSession = {
      id: generateId('train'),
      date: new Date().toISOString().slice(0, 10),
      drillType,
      title,
      targetTechnique: targetTech || undefined,
      serveType: drillType === 'same_motion_spin_change' ? sameMotionServe : undefined,
      serveSpin: cue?.spin,
      placement: cue?.placement,
      totalAttempts: attempts,
      successCount: successes,
      successRate: successes / attempts,
      durationMinutes: durationMin,
      notes: sessionNotes.trim(),
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    await saveTraining(session);
    setAttempts(0);
    setSuccesses(0);
    setHistoryStack([]);
    setSessionTitle('');
    setSessionNotes('');
    setAutoRunning(false);
    showToast(`已保存专项训练「${title}」（成功率 ${formatPct(session.successRate)}）`, 'success');
  };

  const handleSaveManual = async () => {
    if (manualAttempts <= 0) {
      showToast('训练总次数必须大于 0', 'error');
      return;
    }
    const clampedSuccess = Math.min(manualAttempts, Math.max(0, manualSuccess));
    const session: TrainingSession = {
      id: generateId('train'),
      date: manualDate,
      drillType,
      title: manualTitle.trim() || DRILL_TYPE_LABELS[drillType],
      targetTechnique: targetTech || undefined,
      totalAttempts: manualAttempts,
      successCount: clampedSuccess,
      successRate: clampedSuccess / manualAttempts,
      durationMinutes: manualDuration,
      notes: manualNotes.trim(),
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    await saveTraining(session);
    setShowManualLog(false);
    setManualTitle('');
    setManualNotes('');
    showToast('已补录专项训练记录', 'success');
  };

  const summary = useMemo(
    () => computeTrainingSummary(activeTrainings, settings.showDemoData),
    [activeTrainings, settings.showDemoData],
  );

  const trendOption: EChartsOption = useMemo(() => {
    const chrono = [...activeTrainings].sort((a, b) => a.date.localeCompare(b.date));
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 42, right: 20, top: 20, bottom: 32 },
      xAxis: {
        type: 'category',
        data: chrono.map((t) => t.date.slice(5)),
        axisLine: { lineStyle: { color: '#94A3B8' } },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { formatter: '{value}%' },
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
      },
      series: [
        {
          name: '训练成功率',
          type: 'line',
          smooth: false,
          symbolSize: 7,
          data: chrono.map((t) => Number((t.successRate * 100).toFixed(1))),
          lineStyle: { width: 2.5, color: '#0D7A5F' },
          itemStyle: { color: '#0D7A5F' },
          areaStyle: { color: 'rgba(13, 122, 95, 0.10)' },
        },
      ],
    };
  }, [activeTrainings]);

  const liveRate = attempts > 0 ? successes / attempts : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            专项训练辅助
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            随机旋转/落点发球指令、同动作变化、正反手摆速与第三板衔接训练（数据自动归入训练统计，与正式比赛严格隔离）
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowManualLog(!showManualLog)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          离线补录训练
        </button>
      </div>

      {/* Drill Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DRILL_TYPE_LABELS) as DrillType[]).map((dt) => (
          <button
            key={dt}
            type="button"
            onClick={() => {
              setDrillType(dt);
              setAutoRunning(false);
            }}
            className={`px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
              drillType === dt
                ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500'
                : 'bg-white dark:bg-[#111B2E] border-[#DCE3EC] dark:border-[#1F3150] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {DRILL_TYPE_LABELS[dt]}
          </button>
        ))}
      </div>

      {/* Optional Manual Log Form */}
      {showManualLog && (
        <Card className="p-4 space-y-3 border-2 border-emerald-600/25">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            离线训练补录（{DRILL_TYPE_LABELS[drillType]}）
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="px-3 py-1.5 text-sm rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="训练内容标题"
              className="sm:col-span-2 px-3 py-1.5 text-sm rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <div className="flex items-center gap-1.5 text-xs">
              <span>总次</span>
              <input
                type="number"
                min={1}
                value={manualAttempts}
                onChange={(e) => setManualAttempts(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-16 px-2 py-1.5 text-sm rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
              <span>成功</span>
              <input
                type="number"
                min={0}
                max={manualAttempts}
                value={manualSuccess}
                onChange={(e) => setManualSuccess(Math.max(0, parseInt(e.target.value || '0', 10)))}
                className="w-16 px-2 py-1.5 text-sm rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span>时长(分)</span>
              <input
                type="number"
                min={1}
                value={manualDuration}
                onChange={(e) => setManualDuration(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-16 px-2 py-1.5 text-sm rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="训练体会或改进点（选填）"
              className="flex-1 px-3 py-1.5 text-sm rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <button
              type="button"
              onClick={() => void handleSaveManual()}
              className="px-4 py-1.5 rounded text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
            >
              保存补录
            </button>
          </div>
        </Card>
      )}

      {/* Interactive Drill Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Live Cue Generator & Controls */}
        <Card className="lg:col-span-7 p-5 space-y-4">
          <SectionHeader
            title={DRILL_TYPE_LABELS[drillType]}
            subtitle="实时生成随机或结构化训练指令，点击下方大按钮同步计数"
          />

          {/* Drill-specific options */}
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-md bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-xs">
            {drillType === 'same_motion_spin_change' && (
              <>
                <label className="flex items-center gap-1.5">
                  <span className="text-slate-500">锁定发球动作:</span>
                  <select
                    value={sameMotionServe}
                    onChange={(e) => setSameMotionServe(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220]"
                  >
                    {serveTypes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="text-slate-500">旋转对比组:</span>
                  <select
                    value={sameMotionPair}
                    onChange={(e) =>
                      setSameMotionPair(e.target.value as 'down_no' | 'side_up_down')
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220]"
                  >
                    <option value="side_up_down">侧上旋 vs 侧下旋</option>
                    <option value="down_no">强下旋 vs 不转</option>
                  </select>
                </label>
              </>
            )}

            {drillType === 'fh_bh_placement' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'fixed_fh', label: '正手定点' },
                    { id: 'two_point', label: '正反手两点摆速' },
                    { id: 'random_three', label: '三线随机不定点' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFhBhMode(m.id)}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      fhBhMode === m.id
                        ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">关联技术:</span>
              <select
                value={targetTech}
                onChange={(e) => setTargetTech(e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220]"
              >
                {strokeTechs.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
                {serveTypes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 ml-auto">
              <span className="text-slate-500">自动切换:</span>
              <select
                value={autoIntervalSec}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setAutoIntervalSec(val);
                  if (val === 0) setAutoRunning(false);
                }}
                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220]"
              >
                <option value={0}>手动切换</option>
                <option value={4}>每 4 秒</option>
                <option value={6}>每 6 秒</option>
                <option value={10}>每 10 秒</option>
              </select>
              {autoIntervalSec > 0 && (
                <button
                  type="button"
                  onClick={() => setAutoRunning(!autoRunning)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950 font-medium cursor-pointer"
                >
                  {autoRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {autoRunning ? '暂停' : '开始'}
                </button>
              )}
            </label>
          </div>

          {/* Active Cue Display Board */}
          <div className="p-5 rounded-lg bg-[#0F2A4A] dark:bg-[#0B1528] text-white border border-slate-700/80 text-center space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-sky-300 font-semibold">
              当前训练指令
            </div>
            <div className="text-2xl sm:text-3xl font-bold tracking-tight">
              {cue?.headline ?? '点击生成指令'}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto">
              {cue?.detail}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setCue(generateCue())}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-medium bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                仅换一条指令
              </button>
            </div>
          </div>

          {/* Big Tactile Counter Controls */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => recordTrial(true)}
              className="py-4 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" />
              成功 +1
            </button>
            <button
              type="button"
              onClick={() => recordTrial(false)}
              className="py-4 px-4 rounded-lg bg-[#D95D39] hover:bg-[#BE4A28] text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <XCircle className="w-5 h-5" />
              失误 +1
            </button>
          </div>

          {/* Live Counters & Save */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500">当前总次数</div>
              <div className="text-xl font-bold tabular-nums mt-0.5">{attempts}</div>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500">成功次数</div>
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {successes}
              </div>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500">实时成功率</div>
              <div className="text-xl font-bold tabular-nums mt-0.5">{formatPct(liveRate)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <input
              type="text"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="训练标题（留空自动生成）"
              className="sm:col-span-2 px-3 py-2 text-xs rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 shrink-0">时长(分)</span>
              <input
                type="number"
                min={1}
                value={durationMin}
                onChange={(e) => setDurationMin(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-full px-2.5 py-2 text-xs rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="训练小结（选填）"
              className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={undoTrial}
                disabled={historyStack.length === 0}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                撤销一球
              </button>
              <button
                type="button"
                onClick={() => void handleSaveDrillSession()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                保存训练记录
              </button>
            </div>
          </div>
        </Card>

        {/* Right: Target Placement Visual on Authentic Table Court */}
        <Card className="lg:col-span-5 p-5 flex flex-col justify-between">
          <SectionHeader
            title="目标落点示意图"
            subtitle="高亮显示当前指令的目标落点战术分区（支持点击手动指定目标）"
          />
          <TableCourt
            mode="selector"
            selected={cue?.placement ?? null}
            onSelect={(pl) =>
              setCue((prev) => ({
                headline: `${TABLE_SIDE_LABELS[pl.side]} · ${TABLE_DEPTH_SHORT_LABELS[pl.depth]}`,
                detail: prev?.detail ?? '已手动锁定目标落点区域',
                placement: pl,
                spin: prev?.spin,
              }))
            }
          />
        </Card>
      </div>

      {/* Training Historical Statistics (Separated from Matches) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard label="累计专项训练" value={`${summary.totalSessions} 次`} accent="navy" />
        <KpiCard
          label="累计多球/击球次数"
          value={`${summary.totalAttempts} 球`}
          subtext={`成功 ${summary.totalSuccesses} 球`}
        />
        <KpiCard
          label="历史训练总成功率"
          value={formatPct(summary.overallSuccessRate)}
          accent="emerald"
        />
        <KpiCard
          label="累计训练时长"
          value={`${summary.totalDurationMinutes} 分钟`}
          subtext="独立于比赛数据统计"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 p-5">
          <SectionHeader title="专项训练成功率趋势" subtitle="按时间追踪各次专项训练命中率变化" />
          {activeTrainings.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
              完成并保存第一次专项训练后将自动绘制趋势图
            </div>
          ) : (
            <EChartBox option={trendOption} height={240} />
          )}
        </Card>

        <Card className="lg:col-span-7 p-5">
          <SectionHeader title="历史训练记录" subtitle={`共 ${activeTrainings.length} 条记录`} />
          {activeTrainings.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              暂无专项训练记录，可在上方使用指令工具直接计数并保存。
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[300px] overflow-y-auto">
              {activeTrainings.map((t) => (
                <div
                  key={t.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {t.title}
                      </span>
                      {t.isDemo && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                          演示
                        </span>
                      )}
                      <span className="text-slate-500">{t.date}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {DRILL_TYPE_LABELS[t.drillType]}
                      {t.durationMinutes ? ` · ${t.durationMinutes}分钟` : ''}
                      {t.notes ? ` · ${t.notes}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <div className="text-right">
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatPct(t.successRate)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t.successCount}/{t.totalAttempts}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(t)}
                      aria-label="删除训练记录"
                      className="p-1.5 text-slate-400 hover:text-[#D95D39] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="确认删除该训练记录？"
        message={`将删除「${deleteTarget?.title ?? ''}」（删除后可即时撤销）。`}
        onConfirm={() => {
          if (deleteTarget) void deleteTraining(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
