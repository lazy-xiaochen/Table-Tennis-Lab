import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { ArrowRight, Filter } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { MatchType } from '../types/domain';
import {
  computeMatchTrend,
  computeOpponentSummaries,
  computeOverview,
  computeRadarDimensions,
  computeReceiveAnalytics,
  computeServeAnalytics,
  computeStrokeAndRallyAnalytics,
  computeTrainingSummary,
  filterDataset,
  formatPct,
  type PlacementZoneStat,
} from '../analytics/engine';
import { MATCH_TYPE_LABELS, POINT_OUTCOME_LABELS } from '../constants/tableTennis';
import { Card, EmptyState, KpiCard, SectionHeader } from '../components/UiPrimitives';
import { EChartBox } from '../components/EChartBox';
import { TableCourt } from '../components/TableCourt';

export function DashboardPage() {
  const {
    profile,
    settings,
    isDark,
    allMatches,
    allPoints,
    activeMatches,
    activeTrainings,
    navigate,
    loadDemoData,
  } = useApp();

  const [opponentFilter, setOpponentFilter] = useState('');
  const [matchTypeFilter, setMatchTypeFilter] = useState<MatchType | 'all'>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'key_points' | 'early_games' | 'late_games'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [heatmapMetric, setHeatmapMetric] = useState<'count' | 'roundWinRate' | 'directWinRate'>('count');
  const [selectedZone, setSelectedZone] = useState<PlacementZoneStat | null>(null);

  const opponents = useMemo(
    () => Array.from(new Set(activeMatches.map((m) => m.opponent))).sort(),
    [activeMatches],
  );

  const { matches, points } = useMemo(
    () =>
      filterDataset(allMatches, allPoints, {
        opponent: opponentFilter || undefined,
        matchType: matchTypeFilter,
        phaseFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        includeDemo: settings.showDemoData,
      }),
    [allMatches, allPoints, opponentFilter, matchTypeFilter, phaseFilter, dateFrom, dateTo, settings.showDemoData],
  );

  const overview = useMemo(() => computeOverview(matches, points), [matches, points]);
  const trend = useMemo(() => computeMatchTrend(matches, points), [matches, points]);
  const serve = useMemo(() => computeServeAnalytics(points), [points]);
  const receive = useMemo(() => computeReceiveAnalytics(points), [points]);
  const stroke = useMemo(() => computeStrokeAndRallyAnalytics(points, profile), [points, profile]);
  const radar = useMemo(() => computeRadarDimensions(serve, receive, stroke), [serve, receive, stroke]);
  const opponentRows = useMemo(() => computeOpponentSummaries(matches, points), [matches, points]);
  const trainingSummary = useMemo(
    () => computeTrainingSummary(activeTrainings, settings.showDemoData),
    [activeTrainings, settings.showDemoData],
  );

  const primaryChartColor = isDark ? '#38BDF8' : '#0F2A4A';

  const trendOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 18, top: 18, bottom: 64 },
      xAxis: {
        type: 'category',
        data: trend.map((t) => `${t.date.slice(5)}\n${t.opponent.slice(0, 4)}`),
        axisLabel: { fontSize: 10, interval: 0, lineHeight: 14 },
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
          name: '累计比赛胜率',
          type: 'line',
          symbolSize: 7,
          data: trend.map((t) => Number((t.cumulativeWinRate * 100).toFixed(1))),
          lineStyle: { width: 2.5, color: primaryChartColor },
          itemStyle: { color: primaryChartColor },
        },
        {
          name: '单场小分得分率',
          type: 'line',
          symbolSize: 6,
          connectNulls: true,
          data: trend.map((t) =>
            t.pointWinRate !== null ? Number((t.pointWinRate * 100).toFixed(1)) : null,
          ),
          lineStyle: { width: 2, color: '#10B981' },
          itemStyle: { color: '#10B981' },
        },
        {
          name: '单场发球轮得分率',
          type: 'line',
          symbolSize: 5,
          connectNulls: true,
          data: trend.map((t) =>
            t.serveRoundWinRate !== null ? Number((t.serveRoundWinRate * 100).toFixed(1)) : null,
          ),
          lineStyle: { width: 1.8, type: 'dashed', color: '#F97316' },
          itemStyle: { color: '#F97316' },
        },
      ],
    }),
    [trend, primaryChartColor],
  );

  const radarOption: EChartsOption = useMemo(
    () => ({
      tooltip: {
        trigger: 'item',
      },
      radar: {
        radius: '64%',
        indicator: radar.map((d) => ({
          name: `${d.label}${d.hasData ? '' : '(无样本)'}`,
          max: 100,
        })),
        splitArea: { areaStyle: { color: ['rgba(148,163,184,0.04)', 'rgba(148,163,184,0.09)'] } },
        axisName: { fontSize: 11 },
      },
      series: [
        {
          name: '技术能力维度',
          type: 'radar',
          data: [
            {
              value: radar.map((d) => d.score),
              name: '当前评分（基于真实样本）',
              lineStyle: { color: '#0D7A5F', width: 2 },
              itemStyle: { color: '#0D7A5F' },
              areaStyle: { color: 'rgba(13, 122, 95, 0.22)' },
            },
          ],
        },
      ],
    }),
    [radar],
  );

  const compareOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 42, right: 16, top: 24, bottom: 42 },
      xAxis: {
        type: 'category',
        data: ['发球轮\n得分率', '接发轮\n得分率', '正手最终\n得分率', '反手最终\n得分率'],
        axisLabel: { fontSize: 10.5, interval: 0, lineHeight: 14 },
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
          name: '得分率',
          type: 'bar',
          barMaxWidth: 34,
          data: [
            {
              value: Number(((overview.serveRoundWinRate ?? 0) * 100).toFixed(1)),
              itemStyle: { color: primaryChartColor },
            },
            {
              value: Number(((overview.receiveRoundWinRate ?? 0) * 100).toFixed(1)),
              itemStyle: { color: '#0284C7' },
            },
            {
              value: Number(
                (
                  ((stroke.forehand.finalPointWinRate ?? stroke.forehand.attributedWinRate ?? 0) *
                    100)
                ).toFixed(1),
              ),
              itemStyle: { color: '#10B981' },
            },
            {
              value: Number(
                (
                  ((stroke.backhand.finalPointWinRate ?? stroke.backhand.attributedWinRate ?? 0) *
                    100)
                ).toFixed(1),
              ),
              itemStyle: { color: '#D95D39' },
            },
          ],
          label: {
            show: true,
            position: 'top',
            formatter: '{c}%',
            fontSize: 11,
            color: isDark ? '#E2E8F0' : '#334155',
          },
        },
      ],
    }),
    [overview, stroke, primaryChartColor, isDark],
  );

  const outcomeOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'item', formatter: '{b}: {c} 分 ({d}%)' },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      series: [
        {
          type: 'pie',
          radius: ['46%', '72%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: [
            {
              value: overview.outcomeBreakdown.active_win.count,
              name: POINT_OUTCOME_LABELS.active_win,
              itemStyle: { color: '#0D7A5F' },
            },
            {
              value: overview.outcomeBreakdown.opponent_error.count,
              name: POINT_OUTCOME_LABELS.opponent_error,
              itemStyle: { color: '#1B4965' },
            },
            {
              value: overview.outcomeBreakdown.active_error.count,
              name: POINT_OUTCOME_LABELS.active_error,
              itemStyle: { color: '#D95D39' },
            },
            {
              value: overview.outcomeBreakdown.passive_loss.count,
              name: POINT_OUTCOME_LABELS.passive_loss,
              itemStyle: { color: '#64748B' },
            },
          ],
        },
      ],
    }),
    [overview],
  );

  const topTechOption: EChartsOption = useMemo(() => {
    const top = stroke.techniques.slice(0, 7);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 16, top: 18, bottom: 64 },
      xAxis: {
        type: 'category',
        data: top.map((t) => `${t.technique}\n(n=${t.attempts})`),
        axisLabel: { fontSize: 10, interval: 0, lineHeight: 14 },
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
          name: '击球成功率',
          type: 'bar',
          barMaxWidth: 18,
          data: top.map((t) => Number(((t.executionSuccessRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#1B4965' },
        },
        {
          name: '使用后最终得分率',
          type: 'bar',
          barMaxWidth: 18,
          data: top.map((t) => Number(((t.finalPointWinRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#0D7A5F' },
        },
        {
          name: '直接得分率',
          type: 'bar',
          barMaxWidth: 18,
          data: top.map((t) => Number(((t.directWinRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#D95D39' },
        },
      ],
    };
  }, [stroke.techniques]);

  if (activeMatches.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            球析仪表盘 · PingPong Lab
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            全部图表与报告均基于你记录的真实比赛和训练数据动态计算，零虚假统计
          </p>
        </div>

        <EmptyState
          title="欢迎使用球析（PingPong Lab）"
          description="当前本地数据库尚无比赛数据。你可以立即记录第一场真实比赛（支持 2 步快速逐分录入），或点击下方载入独立演示数据预览全部图表与技术报告。"
          primaryLabel="记录第一场比赛"
          onPrimary={() => navigate('matches')}
          secondaryLabel="载入独立演示数据体验"
          onSecondary={() => void loadDemoData()}
        />

        {trainingSummary.totalSessions > 0 && (
          <Card className="p-4 flex items-center justify-between">
            <div className="text-sm">
              已有 <strong>{trainingSummary.totalSessions}</strong> 次专项训练记录（累计{' '}
              {trainingSummary.totalAttempts} 球，总成功率{' '}
              {formatPct(trainingSummary.overallSuccessRate)}）
            </div>
            <button
              type="button"
              onClick={() => navigate('training')}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              前往专项训练 →
            </button>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            技术数据仪表盘
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            当前筛选范围：{overview.totalMatches} 场比赛 · {overview.totalPoints} 条逐分记录
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('matches')}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
          >
            + 录入比赛/逐分
          </button>
          <button
            type="button"
            onClick={() => navigate('report')}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            查看技术报告
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Multi-Dimensional Filter Bar */}
      <Card className="p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
        <div className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 mr-1">
          <Filter className="w-3.5 h-3.5" />
          筛选维度
        </div>
        <select
          value={opponentFilter}
          onChange={(e) => setOpponentFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
        >
          <option value="">全部对手</option>
          {opponents.map((opp) => (
            <option key={opp} value={opp}>
              {opp}
            </option>
          ))}
        </select>

        <select
          value={matchTypeFilter}
          onChange={(e) => setMatchTypeFilter(e.target.value as MatchType | 'all')}
          className="px-2.5 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
        >
          <option value="all">全部比赛性质</option>
          {(Object.keys(MATCH_TYPE_LABELS) as MatchType[]).map((mt) => (
            <option key={mt} value={mt}>
              {MATCH_TYPE_LABELS[mt]}
            </option>
          ))}
        </select>

        <select
          value={phaseFilter}
          onChange={(e) =>
            setPhaseFilter(
              e.target.value as 'all' | 'key_points' | 'early_games' | 'late_games',
            )
          }
          className="px-2.5 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
        >
          <option value="all">全部比赛阶段</option>
          <option value="early_games">开局阶段（第 1-2 局）</option>
          <option value="late_games">中后阶段（第 3 局及以后）</option>
          <option value="key_points">仅关键分</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="起始日期"
            className="px-2 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
          />
          <span className="text-slate-400">至</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="结束日期"
            className="px-2 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
          />
        </div>

        {(opponentFilter || matchTypeFilter !== 'all' || phaseFilter !== 'all' || dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => {
              setOpponentFilter('');
              setMatchTypeFilter('all');
              setPhaseFilter('all');
              setDateFrom('');
              setDateTo('');
            }}
            className="ml-auto text-sky-700 dark:text-sky-400 font-medium hover:underline cursor-pointer"
          >
            重置筛选
          </button>
        )}
      </Card>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <KpiCard
          label="比赛胜率"
          value={formatPct(overview.matchWinRate)}
          subtext={`${overview.matchesWon} 胜 ${overview.matchesLost} 负 · 局胜率 ${formatPct(overview.gameWinRate)}`}
          accent="navy"
        />
        <KpiCard
          label="逐分总得分率"
          value={formatPct(overview.pointWinRate)}
          subtext={`${overview.pointsWon} / ${overview.totalPoints} 分`}
        />
        <KpiCard
          label="发球轮得分率"
          value={formatPct(overview.serveRoundWinRate)}
          subtext={`${overview.servePointsWon} / ${overview.servePointsTotal} 分 · 直得 ${formatPct(serve.directWinRate)}`}
          accent="emerald"
        />
        <KpiCard
          label="接发球轮得分率"
          value={formatPct(overview.receiveRoundWinRate)}
          subtext={`${overview.receivePointsWon} / ${overview.receivePointsTotal} 分 · 失误 ${formatPct(receive.errorRate)}`}
          accent="coral"
        />
        <KpiCard
          label="专项训练（独立）"
          value={formatPct(trainingSummary.overallSuccessRate)}
          subtext={`${trainingSummary.totalSessions} 次 · ${trainingSummary.totalAttempts} 球`}
        />
      </div>

      {/* Row 1: Match Win Trend + Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-5">
          <SectionHeader
            title="比赛胜率与历史表现趋势"
            subtitle="按比赛时间排序，追踪累计胜率、单场小分得分率及发球轮走势"
          />
          {trend.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
              当前筛选条件下暂无比赛数据
            </div>
          ) : (
            <EChartBox option={trendOption} height={265} />
          )}
        </Card>

        <Card className="lg:col-span-5 p-5">
          <SectionHeader
            title="技术能力雷达图"
            subtitle="六维指标完全按透明公式计算，无样本维度记为 0 并标注"
          />
          <EChartBox option={radarOption} height={225} />
          <div className="grid grid-cols-3 gap-1.5 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] tabular-nums">
            {radar.map((d) => (
              <div key={d.key} className="flex items-center justify-between px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800/50">
                <span className="text-slate-600 dark:text-slate-300 truncate">{d.label}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 ml-1">
                  {d.hasData ? `${d.score}` : '—'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Row 2: Serve/Receive & FH/BH Compare + Outcome Distribution + Serve Placement Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 p-5">
          <SectionHeader
            title="发接发与正反手核心对比"
            subtitle="发球轮、接发轮及正反手最终得分率对比"
          />
          <EChartBox option={compareOption} height={240} />
        </Card>

        <Card className="lg:col-span-4 p-5">
          <SectionHeader
            title="得失分原因结构分布"
            subtitle={`总计 ${overview.totalPoints} 分的四大归类占比`}
          />
          {overview.totalPoints === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
              暂无逐分记录
            </div>
          ) : (
            <EChartBox option={outcomeOption} height={240} />
          )}
        </Card>

        <Card className="lg:col-span-4 p-5">
          <SectionHeader
            title="发球落点热力图"
            subtitle="点击任一战术分区查看明细"
            action={
              <select
                value={heatmapMetric}
                onChange={(e) =>
                  setHeatmapMetric(e.target.value as 'count' | 'roundWinRate' | 'directWinRate')
                }
                className="px-2 py-1 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              >
                <option value="count">使用频次</option>
                <option value="roundWinRate">发球轮得分率</option>
                <option value="directWinRate">发球直接得分率</option>
              </select>
            }
          />
          <TableCourt
            mode="heatmap"
            heatmapData={serve.placementGrid}
            heatmapMetric={heatmapMetric}
            onZoneClick={setSelectedZone}
            selectedZoneKey={selectedZone ? `${selectedZone.side}_${selectedZone.depth}` : null}
            compact
          />
          {selectedZone && (
            <div className="mt-2 p-2.5 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap justify-between gap-2 tabular-nums">
              <span className="font-semibold">{selectedZone.label}</span>
              <span>
                次数 {selectedZone.count} · 占比 {formatPct(selectedZone.usageRate)} · 得分率{' '}
                {formatPct(selectedZone.roundWinRate)}
              </span>
            </div>
          )}
        </Card>
      </div>

      {/* Row 3: Top Techniques Bar + Opponent Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-5">
          <SectionHeader
            title="主要技术成功率、直接得分率与最终得分率"
            subtitle="严格区分三大统计口径，样本量 n 显示于坐标轴下方"
            action={
              <button
                type="button"
                onClick={() => navigate('analysis')}
                className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                进入深度分析 →
              </button>
            }
          />
          {stroke.techniques.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
              在逐分记录中填写第三板、第四板或相持技术后将自动展示
            </div>
          ) : (
            <EChartBox option={topTechOption} height={250} />
          )}
        </Card>

        <Card className="lg:col-span-5 p-5">
          <SectionHeader
            title="不同对手交手数据对比"
            subtitle="点击对手可直接筛选全盘数据"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th className="py-2 pr-2 font-medium">对手</th>
                  <th className="py-2 px-2 font-medium">胜负</th>
                  <th className="py-2 px-2 font-medium">发球轮</th>
                  <th className="py-2 pl-2 font-medium">接发轮</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {opponentRows.map((row) => (
                  <tr
                    key={row.opponent}
                    onClick={() =>
                      setOpponentFilter(opponentFilter === row.opponent ? '' : row.opponent)
                    }
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      opponentFilter === row.opponent ? 'bg-sky-50/70 dark:bg-sky-950/40' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-slate-100">
                      {row.opponent}
                    </td>
                    <td className="py-2.5 px-2">
                      {row.wins}胜{row.losses}负 ({formatPct(row.winRate, 0)})
                    </td>
                    <td className="py-2.5 px-2 text-emerald-700 dark:text-emerald-400">
                      {formatPct(row.serveRoundWinRate, 0)}
                    </td>
                    <td className="py-2.5 pl-2 text-sky-700 dark:text-sky-400">
                      {formatPct(row.receiveRoundWinRate, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
