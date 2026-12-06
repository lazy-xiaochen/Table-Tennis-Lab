import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { Filter, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { MatchType } from '../types/domain';
import {
  computeReceiveAnalytics,
  computeServeAnalytics,
  computeStrokeAndRallyAnalytics,
  filterDataset,
  formatPct,
  type PlacementZoneStat,
} from '../analytics/engine';
import { MATCH_TYPE_LABELS } from '../constants/tableTennis';
import { Card, EmptyState, KpiCard, SectionHeader } from '../components/UiPrimitives';
import { EChartBox } from '../components/EChartBox';
import { TableCourt } from '../components/TableCourt';

type AnalysisTab = 'serve' | 'receive' | 'rally';

export function AnalysisPage() {
  const {
    profile,
    settings,
    isDark,
    allMatches,
    allPoints,
    activeMatches,
    navigate,
    loadDemoData,
  } = useApp();

  const primaryBarColor = isDark ? '#38BDF8' : '#0F2A4A';

  const [tab, setTab] = useState<AnalysisTab>('serve');
  const [opponentFilter, setOpponentFilter] = useState('');
  const [matchTypeFilter, setMatchTypeFilter] = useState<MatchType | 'all'>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'key_points' | 'early_games' | 'late_games'>('all');
  const [heatmapMetric, setHeatmapMetric] = useState<'count' | 'roundWinRate' | 'directWinRate'>('roundWinRate');
  const [selectedZone, setSelectedZone] = useState<PlacementZoneStat | null>(null);

  const opponents = useMemo(
    () => Array.from(new Set(activeMatches.map((m) => m.opponent))).sort(),
    [activeMatches],
  );

  const { points } = useMemo(
    () =>
      filterDataset(allMatches, allPoints, {
        opponent: opponentFilter || undefined,
        matchType: matchTypeFilter,
        phaseFilter,
        includeDemo: settings.showDemoData,
      }),
    [allMatches, allPoints, opponentFilter, matchTypeFilter, phaseFilter, settings.showDemoData],
  );

  const serve = useMemo(() => computeServeAnalytics(points), [points]);
  const receive = useMemo(() => computeReceiveAnalytics(points), [points]);
  const stroke = useMemo(() => computeStrokeAndRallyAnalytics(points, profile), [points, profile]);

  // Serve Charts
  const serveTypeOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 16, top: 18, bottom: 64 },
      xAxis: {
        type: 'category',
        data: serve.byServeType.map((s) => `${s.serveType}\n(n=${s.count})`),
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
          name: '发球轮得分率',
          type: 'bar',
          barMaxWidth: 20,
          data: serve.byServeType.map((s) => Number(((s.roundWinRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: primaryBarColor },
        },
        {
          name: '第三板成功率',
          type: 'bar',
          barMaxWidth: 20,
          data: serve.byServeType.map((s) =>
            Number(((s.thirdBallSuccessRate ?? 0) * 100).toFixed(1)),
          ),
          itemStyle: { color: '#10B981' },
        },
        {
          name: '直接得分率',
          type: 'bar',
          barMaxWidth: 20,
          data: serve.byServeType.map((s) => Number(((s.directWinRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#D95D39' },
        },
      ],
    }),
    [serve.byServeType, primaryBarColor],
  );

  // Receive Charts
  const receiveTechOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 16, top: 18, bottom: 64 },
      xAxis: {
        type: 'category',
        data: receive.byTechnique.map((r) => `${r.technique}\n(n=${r.count})`),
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
          name: '接发成功率',
          type: 'bar',
          barMaxWidth: 18,
          data: receive.byTechnique.map((r) =>
            Number(((r.executionSuccessRate ?? 0) * 100).toFixed(1)),
          ),
          itemStyle: { color: primaryBarColor },
        },
        {
          name: '最终回合得分率',
          type: 'bar',
          barMaxWidth: 18,
          data: receive.byTechnique.map((r) =>
            Number(((r.finalPointWinRate ?? 0) * 100).toFixed(1)),
          ),
          itemStyle: { color: '#10B981' },
        },
        {
          name: '接发失误率',
          type: 'bar',
          barMaxWidth: 18,
          data: receive.byTechnique.map((r) => Number(((r.errorRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#D95D39' },
        },
      ],
    }),
    [receive.byTechnique, primaryBarColor],
  );

  // FH vs BH & Phase Charts
  const fhBhOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 16, top: 18, bottom: 52 },
      xAxis: {
        type: 'category',
        data: ['击球成功率', '直接得分率', '主动失误率', '最终得分率'],
        axisLabel: { fontSize: 10.5, interval: 0 },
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
          name: `正手 (n=${stroke.forehand.strokeAttempts})`,
          type: 'bar',
          barMaxWidth: 26,
          data: [
            Number(((stroke.forehand.executionSuccessRate ?? 0) * 100).toFixed(1)),
            Number(((stroke.forehand.directWinRate ?? 0) * 100).toFixed(1)),
            Number(((stroke.forehand.activeErrorRate ?? 0) * 100).toFixed(1)),
            Number(((stroke.forehand.finalPointWinRate ?? 0) * 100).toFixed(1)),
          ],
          itemStyle: { color: primaryBarColor },
        },
        {
          name: `反手 (n=${stroke.backhand.strokeAttempts})`,
          type: 'bar',
          barMaxWidth: 26,
          data: [
            Number(((stroke.backhand.executionSuccessRate ?? 0) * 100).toFixed(1)),
            Number(((stroke.backhand.directWinRate ?? 0) * 100).toFixed(1)),
            Number(((stroke.backhand.activeErrorRate ?? 0) * 100).toFixed(1)),
            Number(((stroke.backhand.finalPointWinRate ?? 0) * 100).toFixed(1)),
          ],
          itemStyle: { color: '#10B981' },
        },
      ],
    }),
    [stroke.forehand, stroke.backhand, primaryBarColor],
  );

  const phaseOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 16, top: 18, bottom: 64 },
      xAxis: {
        type: 'category',
        data: stroke.byPhase.map((p) => `${p.label.split('（')[0]}\n(n=${p.count})`),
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
          name: '阶段得分率',
          type: 'bar',
          barMaxWidth: 24,
          data: stroke.byPhase.map((p) => Number(((p.winRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#10B981' },
        },
        {
          name: '主动得分率',
          type: 'bar',
          barMaxWidth: 24,
          data: stroke.byPhase.map((p) => Number(((p.activeWinRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: primaryBarColor },
        },
        {
          name: '主动失误率',
          type: 'bar',
          barMaxWidth: 24,
          data: stroke.byPhase.map((p) => Number(((p.activeErrorRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: '#D95D39' },
        },
      ],
    }),
    [stroke.byPhase, primaryBarColor],
  );

  const rallyStageOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 42, right: 16, top: 22, bottom: 44 },
      xAxis: {
        type: 'category',
        data: stroke.byRallyStage.map((r) => `${r.label.split('（')[0]}\n(n=${r.count})`),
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
          name: '回合得分率',
          type: 'bar',
          barMaxWidth: 32,
          data: stroke.byRallyStage.map((r) => Number(((r.winRate ?? 0) * 100).toFixed(1))),
          itemStyle: { color: primaryBarColor },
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
    [stroke.byRallyStage, primaryBarColor, isDark],
  );

  const selectedZoneCombos = useMemo(() => {
    if (!selectedZone) return [];
    return serve.spinPlacementCombos.filter(
      (c) => c.side === selectedZone.side && c.depth === selectedZone.depth,
    );
  }, [selectedZone, serve.spinPlacementCombos]);

  if (activeMatches.length === 0) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">技术专项分析</h1>
        <EmptyState
          title="尚无可供分析的逐分技术数据"
          description="请先在「比赛记录」中录入真实比赛与逐分数据，或载入独立演示数据体验发球、接发球及正反手相持多维分析。"
          primaryLabel="前往录入比赛"
          onPrimary={() => navigate('matches')}
          secondaryLabel="载入演示数据"
          onSecondary={() => void loadDemoData()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            专项技术分析
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            覆盖发球、接发球、正反手及相持阶段，所有指标明确展示分母口径与样本数
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#DCE3EC] dark:border-[#1F3150] bg-white dark:bg-[#0E1729] p-1">
          {(
            [
              { id: 'serve', label: '发球专项' },
              { id: 'receive', label: '接发球专项' },
              { id: 'rally', label: '正反手与相持' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
          <Filter className="w-3.5 h-3.5" />
          分析范围（当前 {points.length} 分）
        </span>
        <select
          value={opponentFilter}
          onChange={(e) => setOpponentFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
        >
          <option value="">全部对手</option>
          {opponents.map((o) => (
            <option key={o} value={o}>
              {o}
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
          <option value="all">全部局次</option>
          <option value="early_games">前 2 局</option>
          <option value="late_games">第 3 局及以后</option>
          <option value="key_points">仅关键分</option>
        </select>
      </Card>

      {/* TAB 1: SERVE ANALYSIS */}
      {tab === 'serve' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <KpiCard label="我方发球总样本" value={`${serve.totalServes} 分`} accent="navy" />
            <KpiCard
              label="发球轮得分率"
              value={formatPct(serve.roundWinRate)}
              subtext={`${serve.roundWinCount} / ${serve.totalServes}`}
              accent="emerald"
            />
            <KpiCard
              label="发球直接得分率"
              value={formatPct(serve.directWinRate)}
              subtext={`直得 ${serve.directWinCount} 分`}
            />
            <KpiCard
              label="发球失误率"
              value={formatPct(serve.faultRate)}
              subtext={`发球失误 ${serve.faultCount} 分`}
              accent="coral"
            />
            <KpiCard
              label="第三板进攻成功率"
              value={formatPct(serve.thirdBallSuccessRate)}
              subtext={`样本 n=${serve.thirdBallAttempts} · 最终得分 ${formatPct(serve.thirdBallFinalWinRate)}`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5 p-5">
              <SectionHeader
                title="发球落点分布与效果热力图"
                subtitle="点击球台战术分区查看该区旋转组合效果"
                action={
                  <select
                    value={heatmapMetric}
                    onChange={(e) =>
                      setHeatmapMetric(e.target.value as 'count' | 'roundWinRate' | 'directWinRate')
                    }
                    className="px-2 py-1 text-xs rounded border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                  >
                    <option value="roundWinRate">按发球轮得分率</option>
                    <option value="count">按使用频次</option>
                    <option value="directWinRate">按直接得分率</option>
                  </select>
                }
              />
              <TableCourt
                mode="heatmap"
                heatmapData={serve.placementGrid}
                heatmapMetric={heatmapMetric}
                onZoneClick={setSelectedZone}
                selectedZoneKey={selectedZone ? `${selectedZone.side}_${selectedZone.depth}` : null}
              />
              {selectedZone && (
                <div className="mt-3 p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    选中分区：{selectedZone.label}（共 {selectedZone.count} 次，得分率{' '}
                    {formatPct(selectedZone.roundWinRate)}）
                  </div>
                  {selectedZoneCombos.length > 0 ? (
                    selectedZoneCombos.map((c) => (
                      <div key={c.key} className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>{c.label}</span>
                        <span>
                          n={c.count} · 胜率 {formatPct(c.roundWinRate)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-500">该落点暂无旋转明细记录</div>
                  )}
                </div>
              )}
            </Card>

            <div className="lg:col-span-7 space-y-5">
              <Card className="p-5">
                <SectionHeader
                  title="各类发球方式效能对比"
                  subtitle="涵盖正手、反手、勾手、逆旋转、下蹲及自定义发球"
                />
                {serve.byServeType.length === 0 ? (
                  <div className="h-[220px] flex items-center justify-center text-sm text-slate-500">
                    暂无发球方式明细记录
                  </div>
                ) : (
                  <EChartBox option={serveTypeOption} height={235} />
                )}
              </Card>

              <Card className="p-5">
                <SectionHeader
                  title="旋转 × 落点组合实战效果"
                  subtitle="识别最容易得分与最易失分的旋转落点搭配"
                />
                {serve.spinPlacementCombos.length === 0 ? (
                  <div className="py-6 text-center text-sm text-slate-500">
                    同时记录发球旋转与落点后即可自动汇总组合效果
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                          <th className="py-2 pr-2">旋转 × 落点组合</th>
                          <th className="py-2 px-2">样本(n)</th>
                          <th className="py-2 px-2">发球直接得分率</th>
                          <th className="py-2 px-2">发球轮得分率</th>
                          <th className="py-2 pl-2">失误率</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                        {serve.spinPlacementCombos.slice(0, 12).map((c) => (
                          <tr key={c.key}>
                            <td className="py-2 pr-2 font-medium text-slate-900 dark:text-slate-100">
                              {c.label}
                            </td>
                            <td className="py-2 px-2">{c.count}</td>
                            <td className="py-2 px-2">{formatPct(c.directWinRate)}</td>
                            <td className="py-2 px-2 font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatPct(c.roundWinRate)}
                            </td>
                            <td className="py-2 pl-2 text-[#D95D39]">{formatPct(c.faultRate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RECEIVE ANALYSIS */}
      {tab === 'receive' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <KpiCard label="接发球总样本" value={`${receive.totalReceives} 分`} accent="navy" />
            <KpiCard
              label="接发球轮得分率"
              value={formatPct(receive.roundWinRate)}
              subtext={`${receive.roundWinCount} / ${receive.totalReceives}`}
              accent="emerald"
            />
            <KpiCard
              label="接发占优/先手率"
              value={formatPct(receive.advantageRate)}
              subtext={`占优含直得 ${receive.advantageCount} 次`}
            />
            <KpiCard
              label="接发直接得分率"
              value={formatPct(receive.directWinRate)}
              subtext={`直接得分 ${receive.directWinCount} 次`}
            />
            <KpiCard
              label="接发球失误率"
              value={formatPct(receive.errorRate)}
              subtext={`直接吃发球/失误 ${receive.errorCount} 次`}
              accent="coral"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 p-5">
              <SectionHeader
                title="各接发球技术实战表现对比"
                subtitle="明确区分接发上台成功率、最终回合得分率与失误率"
              />
              {receive.byTechnique.length === 0 ? (
                <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
                  暂无接发球技术明细记录
                </div>
              ) : (
                <EChartBox option={receiveTechOption} height={260} />
              )}
            </Card>

            <Card className="lg:col-span-5 p-5">
              <SectionHeader
                title="面对不同对手发球旋转的表现"
                subtitle="定位容易吃发球的旋转类型"
              />
              {receive.byIncomingSpin.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  在对手发球轮记录对手旋转后将自动展示
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                        <th className="py-2 pr-2">对手来球旋转</th>
                        <th className="py-2 px-2">样本(n)</th>
                        <th className="py-2 px-2">接发失误率</th>
                        <th className="py-2 pl-2">接发轮得分率</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                      {receive.byIncomingSpin.map((sp) => (
                        <tr key={sp.spin}>
                          <td className="py-2.5 pr-2 font-semibold">{sp.label}</td>
                          <td className="py-2.5 px-2">{sp.count}</td>
                          <td className="py-2.5 px-2 text-[#D95D39] font-medium">
                            {formatPct(sp.errorRate)}
                          </td>
                          <td className="py-2.5 pl-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                            {formatPct(sp.roundWinRate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-5">
            <SectionHeader
              title="来球旋转/落点 × 接发球技术关联表"
              subtitle="评估不同来球条件下选择摆短、劈长、拧拉、挑打等技术的实际得分率"
            />
            {receive.relations.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500">
                记录对手发球特征与我方接发技术后自动生成关联表
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                      <th className="py-2 pr-2">来球特征 → 接发方式</th>
                      <th className="py-2 px-2">使用次数</th>
                      <th className="py-2 px-2">接发失误率</th>
                      <th className="py-2 pl-2">使用后最终得分率</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {receive.relations.slice(0, 15).map((rel) => (
                      <tr key={rel.key}>
                        <td className="py-2.5 pr-2 font-medium text-slate-900 dark:text-slate-100">
                          {rel.label}
                        </td>
                        <td className="py-2.5 px-2">{rel.count}</td>
                        <td className="py-2.5 px-2 text-[#D95D39]">{formatPct(rel.errorRate)}</td>
                        <td className="py-2.5 pl-2 font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatPct(rel.finalPointWinRate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: FOREHAND/BACKHAND & RALLY ANALYSIS */}
      {tab === 'rally' && (
        <div className="space-y-5">
          {/* Transparent Statistical口径 Notice */}
          <div className="p-3.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
            <Info className="w-4 h-4 shrink-0 text-[#0F2A4A] dark:text-sky-400 mt-0.5" />
            <div className="leading-relaxed">
              <strong>统计口径声明（严格区分，互不混淆）：</strong>
              「技术成功率」= (使用次数 − 主动失误次数) / 使用次数（衡量上台率）；
              「直接得分率」= 该板直接终结得分次数 / 使用次数（衡量杀伤力）；
              「使用后最终得分率」= 使用了该技术且最终赢得该分的次数 / 使用次数（衡量战术转化效能）。
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-6 p-5">
              <SectionHeader
                title="正手 vs 反手核心效能对比"
                subtitle={`正手归因胜负 ${stroke.forehand.attributedWins}胜/${stroke.forehand.attributedLosses}负 · 反手归因胜负 ${stroke.backhand.attributedWins}胜/${stroke.backhand.attributedLosses}负`}
              />
              <EChartBox option={fhBhOption} height={250} />
            </Card>

            <Card className="lg:col-span-6 p-5">
              <SectionHeader
                title="发球抢攻 vs 接发球抢攻 vs 相持阶段表现"
                subtitle="对比前三板抢攻与多板相持的得分率与主动失误率差异"
              />
              <EChartBox option={phaseOption} height={250} />
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5 p-5">
              <SectionHeader
                title="不同相持回合阶段表现"
                subtitle="观察 1-2 板、3-4 板、5-6 板及 7 板以上回合的得分率"
              />
              <EChartBox option={rallyStageOption} height={240} />
            </Card>

            <Card className="lg:col-span-7 p-5">
              <SectionHeader
                title="各项单项技术完整明细表"
                subtitle={`总计有效击球记录 ${stroke.totalStrokeRecords} 板（涵盖横板、直板横打、推挡及自定义技术）`}
              />
              {stroke.techniques.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  暂无第三板、第四板或相持单项技术明细记录
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                        <th className="py-2 pr-2">技术名称</th>
                        <th className="py-2 px-1.5">体系</th>
                        <th className="py-2 px-1.5">使用(n)</th>
                        <th className="py-2 px-1.5">技术成功率</th>
                        <th className="py-2 px-1.5">直接得分率</th>
                        <th className="py-2 px-1.5">主动失误率</th>
                        <th className="py-2 pl-1.5">最终得分率</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                      {stroke.techniques.map((t) => (
                        <tr key={t.technique}>
                          <td className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-slate-100">
                            {t.technique}
                          </td>
                          <td className="py-2.5 px-1.5 text-slate-500">
                            {t.side === 'forehand' ? '正手' : t.side === 'backhand' ? '反手' : '综合'}
                          </td>
                          <td className="py-2.5 px-1.5">{t.attempts}</td>
                          <td className="py-2.5 px-1.5 font-medium">
                            {formatPct(t.executionSuccessRate)}
                          </td>
                          <td className="py-2.5 px-1.5">{formatPct(t.directWinRate)}</td>
                          <td className="py-2.5 px-1.5 text-[#D95D39]">
                            {formatPct(t.activeErrorRate)}
                          </td>
                          <td className="py-2.5 pl-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatPct(t.finalPointWinRate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
