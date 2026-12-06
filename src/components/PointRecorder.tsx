import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KeySide,
  MatchRecord,
  Placement,
  PointOutcomeType,
  PointRecord,
  RallyStage,
  RallyStrokeEntry,
  ReceiveEffect,
  SpinStrength,
  SpinType,
  StrokeOutcome,
} from '../types/domain';
import { useApp } from '../context/AppContext';
import {
  getAllReceiveTechniques,
  getAllServeTypes,
  getAllStrokeTechniques,
  inferTechniqueSide,
  KEY_SIDE_LABELS,
  POINT_OUTCOME_LABELS,
  QUICK_REASON_PRESETS,
  RALLY_STAGE_LABELS,
  RECEIVE_EFFECT_LABELS,
  SPIN_LABELS,
  SPIN_STRENGTH_LABELS,
  TABLE_DEPTH_SHORT_LABELS,
  TABLE_SIDE_LABELS,
} from '../constants/tableTennis';
import { generateId } from '../db/database';
import { Card } from './UiPrimitives';
import { TableCourt } from './TableCourt';

interface PointRecorderProps {
  match: MatchRecord;
  onBack: () => void;
}

export function PointRecorder({ match, onBack }: PointRecorderProps) {
  const { profile, settings, allPoints, savePoint, deletePoint, showToast } = useApp();

  const matchPoints = useMemo(
    () =>
      allPoints
        .filter((p) => p.matchId === match.id)
        .sort((a, b) =>
          a.gameNumber !== b.gameNumber
            ? a.gameNumber - b.gameNumber
            : a.pointIndex - b.pointIndex,
        ),
    [allPoints, match.id],
  );

  const gameNumbers = useMemo(() => {
    const maxFromMatch = Math.max(1, match.games.length);
    const maxFromPoints = matchPoints.reduce((m, p) => Math.max(m, p.gameNumber), 1);
    const total = Math.max(maxFromMatch, maxFromPoints);
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [match.games.length, matchPoints]);

  const [activeGame, setActiveGame] = useState<number>(1);
  const [mode, setMode] = useState<'quick' | 'detailed'>(settings.defaultRecordMode);
  const [editingPointId, setEditingPointId] = useState<string | null>(null);

  const gamePoints = useMemo(
    () => matchPoints.filter((p) => p.gameNumber === activeGame),
    [matchPoints, activeGame],
  );

  const liveSelfScore = gamePoints.filter((p) => p.winner === 'self').length;
  const liveOppScore = gamePoints.filter((p) => p.winner === 'opponent').length;

  // Infer next server per standard 2-serve rotation (1-serve at deuce 10:10+)
  const inferNextServer = (): 'self' | 'opponent' => {
    if (gamePoints.length === 0) return 'self';
    const firstServer = gamePoints[0].server;
    const totalPts = gamePoints.length;
    if (liveSelfScore >= 10 && liveOppScore >= 10) {
      return totalPts % 2 === 0 ? firstServer : firstServer === 'self' ? 'opponent' : 'self';
    }
    const block = Math.floor(totalPts / 2) % 2;
    return block === 0 ? firstServer : firstServer === 'self' ? 'opponent' : 'self';
  };

  // Form State (all technical fields optional!)
  const [server, setServer] = useState<'self' | 'opponent'>('self');
  const [serveType, setServeType] = useState<string>('');
  const [serveSpin, setServeSpin] = useState<SpinType | ''>('');
  const [serveSpinStrength, setServeSpinStrength] = useState<SpinStrength | ''>('');
  const [servePlacement, setServePlacement] = useState<Placement | null>(null);
  const [serveFault, setServeFault] = useState(false);
  const [serveDirectWin, setServeDirectWin] = useState(false);

  const [receiveTechnique, setReceiveTechnique] = useState('');
  const [receiveEffect, setReceiveEffect] = useState<ReceiveEffect | ''>('');

  const [thirdBallTechnique, setThirdBallTechnique] = useState('');
  const [thirdBallOutcome, setThirdBallOutcome] = useState<StrokeOutcome | ''>('');
  const [fourthBallTechnique, setFourthBallTechnique] = useState('');
  const [fourthBallOutcome, setFourthBallOutcome] = useState<StrokeOutcome | ''>('');

  const [rallyStage, setRallyStage] = useState<RallyStage | ''>('');
  const [rallyTechniques, setRallyTechniques] = useState<RallyStrokeEntry[]>([]);
  const [pendingRallyTech, setPendingRallyTech] = useState('');
  const [pendingRallyOutcome, setPendingRallyOutcome] = useState<StrokeOutcome>('in_play');

  const [winner, setWinner] = useState<'self' | 'opponent'>('self');
  const [pointOutcomeType, setPointOutcomeType] = useState<PointOutcomeType>('active_win');
  const [keySide, setKeySide] = useState<KeySide | ''>('');
  const [reason, setReason] = useState('');
  const [isKeyPoint, setIsKeyPoint] = useState(false);

  const serveTypes = useMemo(() => getAllServeTypes(profile), [profile]);
  const receiveTechs = useMemo(() => getAllReceiveTechniques(profile), [profile]);
  const strokeTechs = useMemo(() => getAllStrokeTechniques(profile), [profile]);

  const resetForm = (nextServer?: 'self' | 'opponent') => {
    setEditingPointId(null);
    setServer(nextServer ?? inferNextServer());
    setServeType('');
    setServeSpin('');
    setServeSpinStrength('');
    setServePlacement(null);
    setServeFault(false);
    setServeDirectWin(false);
    setReceiveTechnique('');
    setReceiveEffect('');
    setThirdBallTechnique('');
    setThirdBallOutcome('');
    setFourthBallTechnique('');
    setFourthBallOutcome('');
    setRallyStage('');
    setRallyTechniques([]);
    setPendingRallyTech('');
    setKeySide('');
    setReason('');
    setIsKeyPoint(liveSelfScore >= 9 && liveOppScore >= 9);
  };

  const loadPointIntoForm = (pt: PointRecord) => {
    setEditingPointId(pt.id);
    setMode('detailed');
    setActiveGame(pt.gameNumber);
    setServer(pt.server);
    setServeType(pt.serveType ?? '');
    setServeSpin(pt.serveSpin ?? '');
    setServeSpinStrength(pt.serveSpinStrength ?? '');
    setServePlacement(pt.servePlacement ?? null);
    setServeFault(Boolean(pt.serveFault));
    setServeDirectWin(Boolean(pt.serveDirectWin));
    setReceiveTechnique(pt.receiveTechnique ?? '');
    setReceiveEffect(pt.receiveEffect ?? '');
    setThirdBallTechnique(pt.thirdBallTechnique ?? '');
    setThirdBallOutcome(pt.thirdBallOutcome ?? '');
    setFourthBallTechnique(pt.fourthBallTechnique ?? '');
    setFourthBallOutcome(pt.fourthBallOutcome ?? '');
    setRallyStage(pt.rallyStage ?? '');
    setRallyTechniques(pt.rallyTechniques ?? []);
    setWinner(pt.winner);
    setPointOutcomeType(pt.pointOutcomeType);
    setKeySide(pt.keySide ?? '');
    setReason(pt.reason ?? '');
    setIsKeyPoint(Boolean(pt.isKeyPoint));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const buildPointPayload = (
    overrideWinner?: 'self' | 'opponent',
    overrideOutcome?: PointOutcomeType,
  ): PointRecord => {
    const finalWinner = overrideWinner ?? winner;
    const finalOutcome = overrideOutcome ?? pointOutcomeType;
    const existing = editingPointId ? matchPoints.find((p) => p.id === editingPointId) : null;
    const nextIdx = existing
      ? existing.pointIndex
      : gamePoints.reduce((m, p) => Math.max(m, p.pointIndex), 0) + 1;

    return {
      id: existing ? existing.id : generateId('pt'),
      matchId: match.id,
      gameNumber: activeGame,
      pointIndex: nextIdx,
      scoreBefore: existing?.scoreBefore ?? { self: liveSelfScore, opponent: liveOppScore },
      recordMode: mode,
      server,
      serveType: serveType || undefined,
      serveSpin: serveSpin || undefined,
      serveSpinStrength: serveSpinStrength || undefined,
      servePlacement: servePlacement ?? undefined,
      serveFault: serveFault || undefined,
      serveDirectWin: serveDirectWin || undefined,
      receiveTechnique: receiveTechnique || undefined,
      receiveEffect: receiveEffect || undefined,
      thirdBallTechnique: thirdBallTechnique || undefined,
      thirdBallOutcome: thirdBallTechnique ? (thirdBallOutcome || 'in_play') : undefined,
      fourthBallTechnique: fourthBallTechnique || undefined,
      fourthBallOutcome: fourthBallTechnique ? (fourthBallOutcome || 'in_play') : undefined,
      rallyStage: rallyStage || undefined,
      rallyTechniques: rallyTechniques.length > 0 ? rallyTechniques : undefined,
      winner: finalWinner,
      pointOutcomeType: finalOutcome,
      keySide: keySide || undefined,
      reason: reason.trim() || undefined,
      isKeyPoint: isKeyPoint || (liveSelfScore >= 9 && liveOppScore >= 9),
      isDemo: match.isDemo,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
  };

  const handleQuickRecord = async (
    quickWinner: 'self' | 'opponent',
    quickOutcome: PointOutcomeType,
  ) => {
    const payload = buildPointPayload(quickWinner, quickOutcome);
    await savePoint(payload);
    // Compute next server after adding this point
    const newCount = gamePoints.length + 1;
    const firstServer = gamePoints.length > 0 ? gamePoints[0].server : server;
    const newSelf = liveSelfScore + (quickWinner === 'self' ? 1 : 0);
    const newOpp = liveOppScore + (quickWinner === 'opponent' ? 1 : 0);
    const nextSrv =
      newSelf >= 10 && newOpp >= 10
        ? newCount % 2 === 0
          ? firstServer
          : firstServer === 'self'
            ? 'opponent'
            : 'self'
        : Math.floor(newCount / 2) % 2 === 0
          ? firstServer
          : firstServer === 'self'
            ? 'opponent'
            : 'self';

    resetForm(nextSrv);
    showToast(
      `已记第 ${activeGame} 局第 ${payload.pointIndex} 分（${POINT_OUTCOME_LABELS[quickOutcome]}）`,
      'success',
    );
  };

  const handleDetailedSubmit = async () => {
    const payload = buildPointPayload();
    await savePoint(payload);
    const wasEdit = Boolean(editingPointId);
    resetForm();
    showToast(
      wasEdit
        ? `已更新第 ${payload.gameNumber} 局第 ${payload.pointIndex} 分记录`
        : `已保存第 ${payload.gameNumber} 局第 ${payload.pointIndex} 分详细记录`,
      'success',
    );
  };

  const handleUndoLast = async () => {
    const last = gamePoints[gamePoints.length - 1];
    if (!last) return;
    await deletePoint(last.id);
  };

  const addRallyEntry = () => {
    if (!pendingRallyTech) return;
    setRallyTechniques([
      ...rallyTechniques,
      {
        technique: pendingRallyTech,
        side: inferTechniqueSide(pendingRallyTech, profile),
        outcome: pendingRallyOutcome,
      },
    ]);
    setPendingRallyTech('');
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            返回比赛列表
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>vs {match.opponent}</span>
              <span className="text-sm font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 tabular-nums">
                {match.selfGamesWon}:{match.opponentGamesWon}
              </span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {match.date} · 已记录逐分 {matchPoints.length} 分（不强制填写所有字段，支持随时编辑补充）
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick / Detailed Mode Switch */}
          <div className="inline-flex rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0E1729] p-0.5">
            <button
              type="button"
              onClick={() => setMode('quick')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                mode === 'quick'
                  ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              快速记录
            </button>
            <button
              type="button"
              onClick={() => setMode('detailed')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                mode === 'detailed'
                  ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              详细记录
            </button>
          </div>

          {gamePoints.length > 0 && (
            <button
              type="button"
              onClick={() => void handleUndoLast()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              撤销上一分
            </button>
          )}
        </div>
      </div>

      {/* Game Tabs & Live Recorded Score */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {gameNumbers.map((gn) => {
            const gScore = match.games.find((g) => g.gameNumber === gn);
            const gCount = matchPoints.filter((p) => p.gameNumber === gn).length;
            return (
              <button
                key={gn}
                type="button"
                onClick={() => {
                  setActiveGame(gn);
                  setEditingPointId(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeGame === gn
                    ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                第 {gn} 局
                {gScore ? ` (${gScore.selfScore}-${gScore.opponentScore})` : ''}
                <span className="ml-1 opacity-75">[{gCount}分]</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setActiveGame(gameNumbers.length + 1)}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-dashed border-slate-300 dark:border-slate-600 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            + 新局
          </button>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          本局已录小分：
          <span className="font-bold text-emerald-700 dark:text-emerald-400 text-sm mx-1">
            {liveSelfScore}
          </span>
          :
          <span className="font-bold text-[#D95D39] dark:text-orange-400 text-sm mx-1">
            {liveOppScore}
          </span>
        </div>
      </Card>

      {/* Recorder Panel */}
      <Card className="p-4 sm:p-5 space-y-5">
        {editingPointId && (
          <div className="flex items-center justify-between px-3 py-2 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200">
            <span>正在编辑/补充已有逐分记录，保存后将实时更新全部图表与报告</span>
            <button
              type="button"
              onClick={() => resetForm()}
              className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              取消编辑
            </button>
          </div>
        )}

        {/* Server Selection (Always Visible & Large Touch Target) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              当前发球方
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['self', 'opponent'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setServer(s)}
                  className={`px-4 py-2 rounded-md text-sm font-semibold border transition-colors cursor-pointer ${
                    server === s
                      ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500'
                      : 'border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {s === 'self' ? '我方发球' : '对手发球'}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isKeyPoint}
              onChange={(e) => setIsKeyPoint(e.target.checked)}
              className="rounded border-slate-300"
            />
            <Star className="w-3.5 h-3.5 text-amber-500" />
            标记为关键分
          </label>
        </div>

        {/* QUICK MODE */}
        {mode === 'quick' && !editingPointId ? (
          <div className="space-y-4">
            {/* Optional Quick Tags */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-md bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  可选：主要技术归因（点击切换，可不选）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(KEY_SIDE_LABELS) as KeySide[]).map((ks) => (
                    <button
                      key={ks}
                      type="button"
                      onClick={() => setKeySide(keySide === ks ? '' : ks)}
                      className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                        keySide === ks
                          ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {KEY_SIDE_LABELS[ks]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  可选：回合阶段 & 简短备注
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(Object.keys(RALLY_STAGE_LABELS) as RallyStage[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRallyStage(rallyStage === st ? '' : st)}
                      className={`px-2.5 py-1 rounded text-xs transition-colors cursor-pointer ${
                        rallyStage === st
                          ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {RALLY_STAGE_LABELS[st].split('（')[0]}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="可选备注，如：正手拉冲斜线 / 吃侧下旋下网"
                  className="w-full px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220]"
                />
              </div>
            </div>

            {/* 4 Large One-Tap Action Buttons */}
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                一键记录本分结果（大按钮适配手机单手操作）
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleQuickRecord('self', 'active_win')}
                  className="py-4 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex flex-col items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>主动得分</span>
                  <span className="text-[11px] font-normal opacity-90">我方 +1</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickRecord('self', 'opponent_error')}
                  className="py-4 px-3 rounded-lg bg-[#1B4965] hover:bg-[#14374D] text-white font-semibold text-sm flex flex-col items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>对手失误</span>
                  <span className="text-[11px] font-normal opacity-90">我方 +1</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickRecord('opponent', 'active_error')}
                  className="py-4 px-3 rounded-lg bg-[#D95D39] hover:bg-[#BE4A28] text-white font-semibold text-sm flex flex-col items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>主动失误</span>
                  <span className="text-[11px] font-normal opacity-90">对手 +1</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickRecord('opponent', 'passive_loss')}
                  className="py-4 px-3 rounded-lg bg-slate-700 hover:bg-slate-800 text-white font-semibold text-sm flex flex-col items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>被动失分</span>
                  <span className="text-[11px] font-normal opacity-90">对手 +1</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* DETAILED MODE */
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Serve + Interactive Court Placement */}
              <div className="lg:col-span-5 space-y-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  1. 发球信息（{server === 'self' ? '我方发球' : '对手来球'} · 可选）
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">发球方式</label>
                    <select
                      value={serveType}
                      onChange={(e) => setServeType(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                    >
                      <option value="">不填</option>
                      {serveTypes.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">旋转类型</label>
                    <select
                      value={serveSpin}
                      onChange={(e) => setServeSpin(e.target.value as SpinType | '')}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                    >
                      <option value="">不填</option>
                      {(Object.keys(SPIN_LABELS) as SpinType[]).map((sp) => (
                        <option key={sp} value={sp}>
                          {SPIN_LABELS[sp]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(['weak', 'medium', 'strong'] as SpinStrength[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setServeSpinStrength(serveSpinStrength === st ? '' : st)}
                        className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                          serveSpinStrength === st
                            ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {SPIN_STRENGTH_LABELS[st]}
                      </button>
                    ))}
                  </div>
                  {server === 'self' && (
                    <div className="flex items-center gap-3 text-xs">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={serveFault}
                          onChange={(e) => {
                            setServeFault(e.target.checked);
                            if (e.target.checked) {
                              setServeDirectWin(false);
                              setWinner('opponent');
                              setPointOutcomeType('active_error');
                              setKeySide('serve');
                              setRallyStage('serve_receive');
                            }
                          }}
                        />
                        发球失误
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={serveDirectWin}
                          onChange={(e) => {
                            setServeDirectWin(e.target.checked);
                            if (e.target.checked) {
                              setServeFault(false);
                              setWinner('self');
                              setPointOutcomeType('active_win');
                              setKeySide('serve');
                              setRallyStage('serve_receive');
                            }
                          }}
                        />
                        直接得分
                      </label>
                    </div>
                  )}
                </div>

                {/* Interactive Authentic Table Court Placement Picker */}
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span>
                      发球落点：
                      {servePlacement
                        ? `${TABLE_SIDE_LABELS[servePlacement.side]} · ${TABLE_DEPTH_SHORT_LABELS[servePlacement.depth]}`
                        : '点击球台区域选择（可选）'}
                    </span>
                    {servePlacement && (
                      <button
                        type="button"
                        onClick={() => setServePlacement(null)}
                        className="text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        清除落点
                      </button>
                    )}
                  </div>
                  <TableCourt
                    mode="selector"
                    selected={servePlacement}
                    onSelect={setServePlacement}
                    compact
                  />
                </div>
              </div>

              {/* Right Column: Receive, 3rd/4th Ball, Rally, Outcome */}
              <div className="lg:col-span-7 space-y-4">
                {/* Receive & 3rd/4th Ball */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-3">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    2. 接发球与前三四板衔接（均可选）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        {server === 'opponent' ? '我方接发球方式' : '对手接发球方式（选填）'}
                      </label>
                      <select
                        value={receiveTechnique}
                        onChange={(e) => setReceiveTechnique(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                      >
                        <option value="">不填</option>
                        {receiveTechs.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">接发球效果</label>
                      <select
                        value={receiveEffect}
                        onChange={(e) => setReceiveEffect(e.target.value as ReceiveEffect | '')}
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                      >
                        <option value="">不填</option>
                        {(Object.keys(RECEIVE_EFFECT_LABELS) as ReceiveEffect[]).map((ef) => (
                          <option key={ef} value={ef}>
                            {RECEIVE_EFFECT_LABELS[ef]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Third Ball (Self Serve) or Fourth Ball (Opp Serve) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        第三板技术（发球抢攻）
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={thirdBallTechnique}
                          onChange={(e) => {
                            setThirdBallTechnique(e.target.value);
                            if (e.target.value && !thirdBallOutcome) setThirdBallOutcome('in_play');
                          }}
                          className="flex-1 px-2 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                        >
                          <option value="">不填</option>
                          {strokeTechs.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                        {thirdBallTechnique && (
                          <select
                            value={thirdBallOutcome}
                            onChange={(e) => setThirdBallOutcome(e.target.value as StrokeOutcome)}
                            className="w-24 px-2 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                          >
                            <option value="direct_win">直接得分</option>
                            <option value="in_play">成功衔接</option>
                            <option value="error">失误</option>
                          </select>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        第四板技术（接发抢攻/防反）
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={fourthBallTechnique}
                          onChange={(e) => {
                            setFourthBallTechnique(e.target.value);
                            if (e.target.value && !fourthBallOutcome) setFourthBallOutcome('in_play');
                          }}
                          className="flex-1 px-2 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                        >
                          <option value="">不填</option>
                          {strokeTechs.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                        {fourthBallTechnique && (
                          <select
                            value={fourthBallOutcome}
                            onChange={(e) => setFourthBallOutcome(e.target.value as StrokeOutcome)}
                            className="w-24 px-2 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                          >
                            <option value="direct_win">直接得分</option>
                            <option value="in_play">成功衔接</option>
                            <option value="error">失误</option>
                          </select>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Rally Stage & Main Techniques */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-3">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    3. 回合阶段与相持主要技术（可选）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(RALLY_STAGE_LABELS) as RallyStage[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setRallyStage(rallyStage === st ? '' : st)}
                        className={`px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer ${
                          rallyStage === st
                            ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {RALLY_STAGE_LABELS[st]}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <select
                      value={pendingRallyTech}
                      onChange={(e) => setPendingRallyTech(e.target.value)}
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                    >
                      <option value="">选择相持使用的技术...</option>
                      {strokeTechs.map((t) => (
                        <option key={t.name} value={t.name}>
                          {t.name}（{t.side === 'forehand' ? '正手' : t.side === 'backhand' ? '反手' : '综合'}）
                        </option>
                      ))}
                    </select>
                    <select
                      value={pendingRallyOutcome}
                      onChange={(e) => setPendingRallyOutcome(e.target.value as StrokeOutcome)}
                      className="w-28 px-2 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                    >
                      <option value="in_play">成功上台</option>
                      <option value="direct_win">直接得分</option>
                      <option value="error">主动失误</option>
                    </select>
                    <button
                      type="button"
                      onClick={addRallyEntry}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium bg-slate-900 text-white dark:bg-slate-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加板次
                    </button>
                  </div>

                  {rallyTechniques.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rallyTechniques.map((rt, idx) => (
                        <span
                          key={`${rt.technique}_${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        >
                          <span className="font-medium">{rt.technique}</span>
                          <span className="text-[11px] text-slate-500">
                            {rt.outcome === 'direct_win'
                              ? '直接得分'
                              : rt.outcome === 'error'
                                ? '失误'
                                : '上台'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRallyTechniques(rallyTechniques.filter((_, i) => i !== idx))
                            }
                            className="text-slate-400 hover:text-[#D95D39] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Result & Attribution */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-3">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    4. 得失分结果与原因归类
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { type: 'active_win', win: 'self', label: '主动得分（我方+1）' },
                        { type: 'opponent_error', win: 'self', label: '对手失误（我方+1）' },
                        { type: 'active_error', win: 'opponent', label: '主动失误（对手+1）' },
                        { type: 'passive_loss', win: 'opponent', label: '被动失分（对手+1）' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => {
                          setWinner(opt.win);
                          setPointOutcomeType(opt.type);
                        }}
                        className={`py-2 px-2 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          pointOutcomeType === opt.type
                            ? opt.win === 'self'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-[#D95D39] text-white border-[#D95D39]'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 mr-1">归因部位：</span>
                    {(Object.keys(KEY_SIDE_LABELS) as KeySide[]).map((ks) => (
                      <button
                        key={ks}
                        type="button"
                        onClick={() => setKeySide(keySide === ks ? '' : ks)}
                        className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                          keySide === ks
                            ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {KEY_SIDE_LABELS[ks]}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="具体得失分原因说明（可选）"
                      className="w-full px-3 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                    />
                    <div className="flex flex-wrap gap-1">
                      {QUICK_REASON_PRESETS[pointOutcomeType].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setReason(preset)}
                          className="px-2 py-0.5 rounded text-[11px] bg-slate-200/70 dark:bg-slate-700/70 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    {editingPointId && (
                      <button
                        type="button"
                        onClick={() => resetForm()}
                        className="px-4 py-2 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-600 cursor-pointer"
                      >
                        取消
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDetailedSubmit()}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md text-sm font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      {editingPointId ? '保存修改' : '记录这一分'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Recorded Points Timeline for Current Game */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            第 {activeGame} 局逐分明细（共 {gamePoints.length} 分）
          </h3>
          <span className="text-xs text-slate-500">点击编辑可随时补充发球落点/第三板详情</span>
        </div>

        {gamePoints.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
            本局暂无逐分记录，请在上方使用「快速记录」或「详细记录」开始录入。
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {[...gamePoints].reverse().map((pt) => (
              <div
                key={pt.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-slate-500 w-9 shrink-0">
                    #{pt.pointIndex}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      pt.winner === 'self'
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-orange-50 text-[#C14927] dark:bg-orange-950/60 dark:text-orange-300'
                    }`}
                  >
                    {POINT_OUTCOME_LABELS[pt.pointOutcomeType]}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {pt.server === 'self' ? '我发' : '对发'}
                  </span>
                  {pt.serveType && (
                    <span className="text-slate-600 dark:text-slate-300">
                      {pt.serveType}
                      {pt.serveSpin ? `·${SPIN_LABELS[pt.serveSpin]}` : ''}
                      {pt.servePlacement
                        ? `(${TABLE_SIDE_LABELS[pt.servePlacement.side]}${TABLE_DEPTH_SHORT_LABELS[pt.servePlacement.depth]})`
                        : ''}
                    </span>
                  )}
                  {pt.receiveTechnique && (
                    <span className="text-slate-600 dark:text-slate-300">
                      接:{pt.receiveTechnique}
                    </span>
                  )}
                  {pt.thirdBallTechnique && (
                    <span className="text-sky-700 dark:text-sky-300">
                      3板:{pt.thirdBallTechnique}
                    </span>
                  )}
                  {pt.fourthBallTechnique && (
                    <span className="text-sky-700 dark:text-sky-300">
                      4板:{pt.fourthBallTechnique}
                    </span>
                  )}
                  {pt.reason && (
                    <span className="text-slate-500 dark:text-slate-400 truncate max-w-xs">
                      — {pt.reason}
                    </span>
                  )}
                  {pt.isKeyPoint && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-semibold">
                      关键分
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadPointIntoForm(pt)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    编辑/补充
                  </button>
                  <button
                    type="button"
                    onClick={() => void deletePoint(pt.id)}
                    aria-label="删除逐分记录"
                    className="p-1.5 rounded text-slate-400 hover:text-[#D95D39] cursor-pointer"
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
  );
}
