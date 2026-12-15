import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  FlaskConical,
  Play,
  RotateCcw,
  Terminal,
  Upload,
  Video,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TelemetryAnalysisBundle, TelemetryRallyClip } from '../types/telemetry';
import type { PointOutcomeType, PointRecord, SpinType } from '../types/domain';
import { validateTelemetryBundle } from '../db/telemetryValidation';
import { buildDemoTelemetryBundle } from '../data/demoTelemetry';
import {
  POINT_OUTCOME_LABELS,
  RALLY_STAGE_LABELS,
  SPIN_LABELS,
  TABLE_DEPTH_SHORT_LABELS,
  TABLE_SIDE_LABELS,
} from '../constants/tableTennis';
import { generateId } from '../db/database';
import { Card, KpiCard, SectionHeader } from '../components/UiPrimitives';
import { TelemetryCourt } from '../components/TelemetryCourt';
import { EChartBox } from '../components/EChartBox';

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

interface ClipReviewDraft {
  server: 'self' | 'opponent';
  outcome: PointOutcomeType;
  spin: SpinType | '';
}

export function TelemetryPage() {
  const { isDark, activeMatches, allPoints, savePoint, saveMatch, showToast } = useApp();

  const [bundle, setBundle] = useState<TelemetryAnalysisBundle | null>(null);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Local video playback (never uploaded; browser URL.createObjectURL only)
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFilename, setVideoFilename] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [skipDeadTime, setSkipDeadTime] = useState<boolean>(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [targetMatchId, setTargetMatchId] = useState<string>('');
  const [drafts, setDrafts] = useState<Record<string, ClipReviewDraft>>({});
  const [committedClips, setCommittedClips] = useState<Set<string>>(new Set());

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    if (!targetMatchId && activeMatches.length > 0) {
      setTargetMatchId(activeMatches[0].id);
    }
  }, [activeMatches, targetMatchId]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, videoUrl]);

  const activeRally: TelemetryRallyClip | null = useMemo(() => {
    if (!bundle || bundle.rallies.length === 0) return null;
    return bundle.rallies.find((r) => r.clipId === activeClipId) ?? bundle.rallies[0];
  }, [bundle, activeClipId]);

  const allBounces = useMemo(
    () => (bundle ? bundle.rallies.flatMap((r) => r.bounces) : []),
    [bundle],
  );

  const handleLoadJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateTelemetryBundle(parsed);
      setValidationErrors(res.errors);
      setValidationWarnings(res.warnings);
      if (res.valid && res.bundle) {
        setBundle(res.bundle);
        setActiveClipId(res.bundle.rallies[0]?.clipId ?? null);
        setCommittedClips(new Set());
        showToast(
          `已载入遥测分析：共 ${res.bundle.summary.rallyCount} 个有效回合（切除 ${(res.bundle.summary.deadTimeRatio * 100).toFixed(1)}% 死球）`,
          'success',
        );
      } else {
        showToast('遥测 JSON 校验未通过，请查看错误详情', 'error');
      }
    } catch {
      setValidationErrors(['无法解析 JSON 文件，请确认它是由 analyzer/ 导出的标准 UTF-8 JSON']);
      setValidationWarnings([]);
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl(nextUrl);
    setVideoFilename(file.name);
    showToast(`已挂载本地视频「${file.name}」（纯本地播放，不上传任何云端）`, 'success');
    e.target.value = '';
  };

  const handleLoadDemoTelemetry = () => {
    const demo = buildDemoTelemetryBundle();
    setBundle(demo);
    setValidationErrors([]);
    setValidationWarnings([
      '当前展示为独立示例 CV 遥测数据（含 1 个低置信度复核样例），导入你的本地 Python 分析 JSON 后将自动替换。',
    ]);
    setActiveClipId(demo.rallies[0]?.clipId ?? null);
    setCommittedClips(new Set());
    showToast('已载入示例 CV 视频遥测数据包', 'info');
  };

  const seekToTime = (sec: number, clipId?: string) => {
    if (clipId) setActiveClipId(clipId);
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = Math.max(0, sec);
    void vid.play().catch(() => {});
  };

  // Auto-skip dead time during local video playback
  const handleVideoTimeUpdate = () => {
    if (!skipDeadTime || !bundle || !videoRef.current || bundle.rallies.length === 0) return;
    const t = videoRef.current.currentTime;
    const inside = bundle.rallies.find((r) => t >= r.startSec - 0.15 && t <= r.endSec + 0.15);
    if (inside) {
      if (inside.clipId !== activeClipId) setActiveClipId(inside.clipId);
      return;
    }
    const nextRally = bundle.rallies.find((r) => r.startSec > t);
    if (nextRally && nextRally.startSec - t > 0.6) {
      videoRef.current.currentTime = nextRally.startSec;
      setActiveClipId(nextRally.clipId);
    }
  };

  const getDraft = (clipId: string): ClipReviewDraft =>
    drafts[clipId] ?? { server: 'self', outcome: 'active_win', spin: '' };

  const updateDraft = (clipId: string, partial: Partial<ClipReviewDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [clipId]: { ...getDraft(clipId), ...partial },
    }));
  };

  const handleCommitRally = async (rally: TelemetryRallyClip) => {
    let matchId = targetMatchId;
    if (!matchId) {
      // Create a clean match container automatically if user has none yet
      const now = new Date().toISOString();
      const created = await saveMatch({
        id: generateId('match'),
        date: now.slice(0, 10),
        opponent: `视频复盘 (${bundle?.video.filename ?? '本地视频'})`,
        matchType: 'practice_match',
        format: 'bo5',
        games: [{ gameNumber: 1, selfScore: 0, opponentScore: 0 }],
        selfGamesWon: 0,
        opponentGamesWon: 0,
        result: 'win',
        notes: '由视频遥测人工复核创建',
        isDemo: Boolean(bundle?.isDemo),
        createdAt: now,
        updatedAt: now,
      });
      matchId = created.id;
      setTargetMatchId(created.id);
    }

    const draft = getDraft(rally.clipId);
    const existingCount = allPoints.filter((p) => p.matchId === matchId && p.gameNumber === 1).length;
    const winner =
      draft.outcome === 'active_win' || draft.outcome === 'opponent_error' ? 'self' : 'opponent';

    const point: PointRecord = {
      id: generateId('pt'),
      matchId,
      gameNumber: 1,
      pointIndex: existingCount + 1,
      recordMode: 'detailed',
      server: draft.server,
      serveSpin: draft.spin || undefined,
      servePlacement: rally.suggestedFields.servePlacement,
      rallyStage: rally.suggestedFields.rallyStage,
      winner,
      pointOutcomeType: draft.outcome,
      keySide:
        rally.poseMetrics.dominantSide === 'forehand' ||
        rally.poseMetrics.dominantSide === 'backhand'
          ? rally.poseMetrics.dominantSide
          : undefined,
      reason: `CV遥测复核 [${formatSec(rally.startSec)}-${formatSec(rally.endSec)}]`,
      isDemo: Boolean(bundle?.isDemo),
      createdAt: new Date().toISOString(),
      telemetryRef: {
        clipId: rally.clipId,
        videoTimestampSec: rally.startSec,
      },
    };

    await savePoint(point);
    setCommittedClips((prev) => new Set(prev).add(rally.clipId));
    showToast(`回合 #${rally.index} 已通过人工复核并写入逐分数据库`, 'success');
  };

  const cadenceChartOption: EChartsOption = useMemo(() => {
    const rallies = bundle?.rallies ?? [];
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 46, right: 16, top: 34, bottom: 52 },
      xAxis: {
        type: 'category',
        data: rallies.map((r) => `回合#${r.index}`),
        axisLabel: { fontSize: 10.5, interval: 0 },
      },
      yAxis: {
        type: 'value',
        name: '秒 (s)',
        nameTextStyle: {
          color: isDark ? '#94A3B8' : '#475569',
          fontSize: 11,
          padding: [0, 0, 4, 0],
        },
        axisLabel: { formatter: '{value}s' },
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
      },
      series: [
        {
          name: '平均击球间隔 (节奏)',
          type: 'bar',
          barMaxWidth: 22,
          data: rallies.map((r) =>
            r.poseMetrics.avgSwingIntervalSec !== null
              ? Number(r.poseMetrics.avgSwingIntervalSec.toFixed(2))
              : 0,
          ),
          itemStyle: { color: isDark ? '#38BDF8' : '#0F2A4A' },
        },
        {
          name: '击球后还原耗时',
          type: 'bar',
          barMaxWidth: 22,
          data: rallies.map((r) =>
            r.poseMetrics.avgRecoveryTimeSec !== null
              ? Number(r.poseMetrics.avgRecoveryTimeSec.toFixed(2))
              : 0,
          ),
          itemStyle: { color: '#10B981' },
        },
      ],
    };
  }, [bundle, isDark]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            视频遥测与 CV 复核工作台
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            对接本地 Python (`analyzer/`) 视觉插件：自动切除死球、球台透视落点投影、挥拍还原节拍分析与人工复核入库
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            导入遥测 JSON
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5" />
            挂载本地视频（不上传）
          </button>
          <button
            type="button"
            onClick={handleLoadDemoTelemetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border border-emerald-600/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            载入示例 CV 遥测
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleLoadJson(e)}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={handleSelectVideo}
            className="hidden"
          />
        </div>
      </div>

      {/* Validation Errors / Warnings */}
      {validationErrors.length > 0 && (
        <div className="p-3.5 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-800 text-xs text-orange-900 dark:text-orange-200 space-y-1">
          <div className="font-bold">遥测文件校验失败：</div>
          <ul className="list-disc pl-4">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {validationWarnings.length > 0 && (
        <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
          <div className="space-y-0.5">
            {validationWarnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State with Local Python CLI Guide */}
      {!bundle ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#0F2A4A]/10 dark:bg-sky-500/15 text-[#0F2A4A] dark:text-sky-300 flex items-center justify-center">
                <Video className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  本地 Python CV/ML + 纯前端联动工作流
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  视频始终留在你的电脑硬盘，零云端服务器费用，识别结果附带置信度并由人工复核后入库
                </p>
              </div>
            </div>

            <ol className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 space-y-2 list-decimal pl-5 leading-relaxed">
              <li>
                在本机安装轻量分析工具包 <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">analyzer/</code>（支持 OpenCV、SciPy、MediaPipe Pose / YOLO-Pose）。
              </li>
              <li>
                对固定机位录像执行一次球台四角标定与自动分析，生成标准遥测文件 <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">telemetry.json</code>（自动切除捡球/擦汗死球时间）。
              </li>
              <li>
                在此页面导入 <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">telemetry.json</code> 并挂载本地原视频，即可点击球台落点秒跳对应视频瞬间，一键复核写入正式逐分库。
              </li>
            </ol>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleLoadDemoTelemetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
              >
                <FlaskConical className="w-4 h-4" />
                载入示例 CV 遥测立即体验
              </button>
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium border border-slate-300 dark:border-slate-600 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                导入本机分析 JSON
              </button>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-3 bg-slate-950 text-slate-100 border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
              <Terminal className="w-4 h-4" />
              本地 Python CLI 命令参考
            </div>
            <pre className="text-[11px] leading-relaxed overflow-x-auto text-slate-200 font-mono whitespace-pre-wrap">
{`# 1. 安装本地分析插件
cd analyzer
pip install -e .

# 2. 标定球台四角 (每机位仅需一次)
python -m pingpong_analyzer calibrate \\
  --video match.mp4 --output corners.json

# 3. 自动切分回合 + 落点 + 挥拍还原分析
python -m pingpong_analyzer analyze \\
  --video match.mp4 \\
  --corners corners.json \\
  --output telemetry.json`}
            </pre>
          </Card>
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <KpiCard
              label="自动切除死球比例"
              value={`${(bundle.summary.deadTimeRatio * 100).toFixed(1)}%`}
              subtext={`切除 ${bundle.summary.deadTimeRemovedSec.toFixed(1)}s / 总长 ${bundle.summary.totalVideoDurationSec.toFixed(1)}s`}
              accent="emerald"
            />
            <KpiCard
              label="有效回合数"
              value={`${bundle.summary.rallyCount} 回合`}
              subtext={`均长 ${bundle.summary.avgRallyDurationSec.toFixed(1)}s · 净时长 ${bundle.summary.activePlayDurationSec.toFixed(1)}s`}
              accent="navy"
            />
            <KpiCard
              label="球台落点检测"
              value={`${bundle.summary.detectedBounceCount} 次`}
              subtext={`透视重投影误差 ${bundle.calibration.reprojectionErrorMm.toFixed(2)} mm`}
            />
            <KpiCard
              label="平均击球节拍"
              value={
                bundle.summary.avgSwingIntervalSec !== null
                  ? `${bundle.summary.avgSwingIntervalSec.toFixed(2)} s`
                  : '—'
              }
              subtext="相邻挥拍峰值平均间隔"
            />
            <KpiCard
              label="平均还原耗时"
              value={
                bundle.summary.avgRecoveryTimeSec !== null
                  ? `${bundle.summary.avgRecoveryTimeSec.toFixed(2)} s`
                  : '—'
              }
              subtext="击球峰值到重心还原"
              accent="coral"
            />
          </div>

          {/* Video Player + Precision Millimeter ITTF Court */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 p-5 space-y-3.5">
              <SectionHeader
                title={`本地视频联动播放器 · ${videoFilename ?? bundle.video.filename}`}
                subtitle={`${bundle.video.width}×${bundle.video.height} · ${bundle.video.fps} fps${bundle.isDemo ? ' · 当前为示例遥测包' : ''}`}
                action={
                  <div className="flex items-center gap-1.5 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none mr-1">
                      <input
                        type="checkbox"
                        checked={skipDeadTime}
                        onChange={(e) => setSkipDeadTime(e.target.checked)}
                      />
                      自动跳过死球
                    </label>
                    {[0.5, 1].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                          playbackRate === rate
                            ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] dark:bg-sky-500 dark:text-slate-950'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                }
              />

              {videoUrl ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  onTimeUpdate={handleVideoTimeUpdate}
                  className="w-full rounded-md bg-black aspect-video"
                />
              ) : (
                <div className="w-full aspect-video rounded-md bg-slate-950 border border-slate-800 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <Film className="w-8 h-8 text-slate-500" />
                  <div className="text-sm font-semibold text-slate-200">
                    尚未挂载本地视频文件（{bundle.video.filename}）
                  </div>
                  <p className="text-xs text-slate-400 max-w-md">
                    遥测时间轴、球台落点与动作节拍已就绪。挂载对应的本地 MP4 视频后，点击下方任意回合或右侧落点即可秒跳该球瞬间（纯本地播放，不上传）。
                  </p>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
                  >
                    选择本地视频文件
                  </button>
                </div>
              )}

              {/* Active Rally Quick Transport */}
              {activeRally && (
                <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 tabular-nums">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      当前选中：回合 #{activeRally.index}（{formatSec(activeRally.startSec)} –{' '}
                      {formatSec(activeRally.endSec)}，约 {activeRally.estimatedHitCount} 板）
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      置信度 {Math.round(activeRally.confidence * 100)}% · 姿态后端{' '}
                      {activeRally.poseMetrics.backend} · 挥拍主导：
                      {activeRally.poseMetrics.dominantSide === 'forehand'
                        ? '正手'
                        : activeRally.poseMetrics.dominantSide === 'backhand'
                          ? '反手'
                          : activeRally.poseMetrics.dominantSide === 'mixed'
                            ? '正反手结合'
                            : '未知'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => seekToTime(activeRally.startSec, activeRally.clipId)}
                    disabled={!videoUrl}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    重播本回合
                  </button>
                </div>
              )}
            </Card>

            {/* Right: Precision Millimeter ITTF Court */}
            <Card className="lg:col-span-5 p-5 flex flex-col justify-between">
              <SectionHeader
                title="球台毫米级落点投影"
                subtitle="基于单应性矩阵将视频像素映射到 1525×2740 mm 真实球台"
              />
              <TelemetryCourt
                bounces={allBounces}
                activeRallyBounces={activeRally?.bounces ?? []}
                tableWidthMm={bundle.calibration.tableWidthMm}
                tableLengthMm={bundle.calibration.tableLengthMm}
                onBounceClick={(b) => seekToTime(Math.max(0, b.timestampSec - 0.5))}
              />
            </Card>
          </div>

          {/* Pose Cadence & Recovery Speed Chart */}
          <Card className="p-5">
            <SectionHeader
              title="各回合挥拍节奏与还原速度分析"
              subtitle="基于 MediaPipe Pose / YOLO-Pose（或 CPU 光流降级）提取相邻击球间隔与击球后重心还原耗时"
            />
            <EChartBox option={cadenceChartOption} height={240} />
          </Card>

          {/* Human-in-the-Loop Confidence Review & Commit to Match Points */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  逐回合置信度复核与一键入库
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  机器仅负责切分、落点估计与节拍提取；胜负归因与旋转由人工一键确认后才写入正式 IndexedDB 逐分统计
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">写入目标比赛：</span>
                <select
                  value={targetMatchId}
                  onChange={(e) => setTargetMatchId(e.target.value)}
                  className="px-2.5 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                >
                  {activeMatches.length === 0 ? (
                    <option value="">自动新建视频复盘比赛</option>
                  ) : (
                    activeMatches.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.date} vs {m.opponent}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {bundle.rallies.map((rally) => {
                const draft = getDraft(rally.clipId);
                const isSelected = activeRally?.clipId === rally.clipId;
                const isLowConf = rally.confidence < 0.7;
                const isCommitted = committedClips.has(rally.clipId);

                return (
                  <div
                    key={rally.clipId}
                    onClick={() => setActiveClipId(rally.clipId)}
                    className={`py-3.5 px-3 -mx-3 rounded-md transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/70 dark:bg-sky-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            回合 #{rally.index}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {formatSec(rally.startSec)} – {formatSec(rally.endSec)} ({rally.durationSec.toFixed(1)}s)
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold tabular-nums ${
                              isLowConf
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                                : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            {isLowConf ? '低置信度需复核 ' : '置信度 '}
                            {Math.round(rally.confidence * 100)}%
                          </span>
                          {rally.suggestedFields.rallyStage && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {RALLY_STAGE_LABELS[rally.suggestedFields.rallyStage]}
                            </span>
                          )}
                          {rally.suggestedFields.servePlacement && (
                            <span className="text-sky-700 dark:text-sky-300 font-medium">
                              推测发球落点：
                              {TABLE_SIDE_LABELS[rally.suggestedFields.servePlacement.side]}
                              {TABLE_DEPTH_SHORT_LABELS[rally.suggestedFields.servePlacement.depth]}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                          检测落点 {rally.bounces.length} 个 · 击球间隔{' '}
                          {rally.poseMetrics.avgSwingIntervalSec !== null
                            ? `${rally.poseMetrics.avgSwingIntervalSec.toFixed(2)}s`
                            : '—'}{' '}
                          · 还原耗时{' '}
                          {rally.poseMetrics.avgRecoveryTimeSec !== null
                            ? `${rally.poseMetrics.avgRecoveryTimeSec.toFixed(2)}s`
                            : '—'}
                        </div>
                      </div>

                      {/* Inline Human Review Controls */}
                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {videoUrl && (
                          <button
                            type="button"
                            onClick={() => seekToTime(rally.startSec, rally.clipId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            定位
                          </button>
                        )}
                        <select
                          value={draft.server}
                          onChange={(e) =>
                            updateDraft(rally.clipId, {
                              server: e.target.value as 'self' | 'opponent',
                            })
                          }
                          aria-label={`回合 ${rally.index} 发球方`}
                          className="px-2 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                        >
                          <option value="self">我发</option>
                          <option value="opponent">对发</option>
                        </select>
                        <select
                          value={draft.spin}
                          onChange={(e) =>
                            updateDraft(rally.clipId, { spin: e.target.value as SpinType | '' })
                          }
                          aria-label={`回合 ${rally.index} 发球旋转`}
                          className="px-2 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                        >
                          <option value="">旋转(可选)</option>
                          {(Object.keys(SPIN_LABELS) as SpinType[]).map((sp) => (
                            <option key={sp} value={sp}>
                              {SPIN_LABELS[sp]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={draft.outcome}
                          onChange={(e) =>
                            updateDraft(rally.clipId, {
                              outcome: e.target.value as PointOutcomeType,
                            })
                          }
                          aria-label={`回合 ${rally.index} 胜负归因`}
                          className="px-2 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                        >
                          {(Object.keys(POINT_OUTCOME_LABELS) as PointOutcomeType[]).map((ot) => (
                            <option key={ot} value={ot}>
                              {POINT_OUTCOME_LABELS[ot]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleCommitRally(rally)}
                          disabled={isCommitted}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded font-semibold cursor-pointer ${
                            isCommitted
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-default'
                              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isCommitted ? '已入库' : '确认入库'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
