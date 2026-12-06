import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Info,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { filterDataset } from '../analytics/engine';
import { generateTechnicalReport, type ReportFinding } from '../analytics/report';
import { DRILL_TYPE_LABELS, GRIP_LABELS } from '../constants/tableTennis';
import { Card, EmptyState, SectionHeader } from '../components/UiPrimitives';

function FindingCard({ item }: { item: ReportFinding }) {
  const badgeStyle =
    item.severity === 'positive'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
      : item.severity === 'warning'
        ? 'bg-orange-50 text-[#C14927] border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/60'
        : item.severity === 'insufficient'
          ? 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
          : 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60';

  const Icon =
    item.severity === 'positive'
      ? CheckCircle2
      : item.severity === 'warning'
        ? AlertTriangle
        : Info;

  return (
    <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-[#1F3150] bg-slate-50/60 dark:bg-slate-900/40 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
          <Icon className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300" />
          <span>{item.title}</span>
        </div>
        <span className={`px-2 py-0.5 rounded text-[11px] font-medium border tabular-nums ${badgeStyle}`}>
          样本 n={item.sampleSize}
        </span>
      </div>
      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        {item.summary}
      </p>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-[#0E1729] px-2.5 py-1.5 rounded border border-slate-200/80 dark:border-slate-800 tabular-nums">
        数据依据：{item.evidence}
      </div>
    </div>
  );
}

export function ReportPage() {
  const {
    profile,
    settings,
    allMatches,
    allPoints,
    activeMatches,
    navigate,
    loadDemoData,
    showToast,
  } = useApp();

  const [opponentFilter, setOpponentFilter] = useState('');

  const opponents = useMemo(
    () => Array.from(new Set(activeMatches.map((m) => m.opponent))).sort(),
    [activeMatches],
  );

  const { matches, points } = useMemo(
    () =>
      filterDataset(allMatches, allPoints, {
        opponent: opponentFilter || undefined,
        includeDemo: settings.showDemoData,
      }),
    [allMatches, allPoints, opponentFilter, settings.showDemoData],
  );

  const report = useMemo(
    () => generateTechnicalReport(matches, points, profile),
    [matches, points, profile],
  );

  const copyMarkdownReport = async () => {
    const lines = [
      `# 球析（PingPong Lab）个人技术分析报告`,
      `- 球友：${profile.name}（${profile.handedness === 'right' ? '右手' : '左手'} · ${GRIP_LABELS[profile.grip]} · ${profile.playStyle}）`,
      `- 统计范围：${opponentFilter ? `对阵 ${opponentFilter}` : '全部比赛'}（共 ${report.totalMatches} 场，${report.totalPoints} 条逐分记录）`,
      `- 生成时间：${new Date(report.generatedAt).toLocaleString('zh-CN')}`,
      '',
      '## 一、当前技术优势',
      ...report.strengths.map((s) => `- **${s.title}**（n=${s.sampleSize}）：${s.summary} [${s.evidence}]`),
      '',
      '## 二、主要失分原因',
      ...report.lossCauses.map((s) => `- **${s.title}**（n=${s.sampleSize}）：${s.summary} [${s.evidence}]`),
      '',
      '## 三、发球与接发球表现',
      ...report.serveReceiveAssessment.map((s) => `- **${s.title}**（n=${s.sampleSize}）：${s.summary} [${s.evidence}]`),
      '',
      '## 四、正反手技术均衡程度',
      `- **${report.balanceAssessment.title}**（n=${report.balanceAssessment.sampleSize}）：${report.balanceAssessment.summary} [${report.balanceAssessment.evidence}]`,
      '',
      '## 五、常用且有效的技术组合',
      ...report.effectiveCombos.map((s) => `- **${s.title}**（n=${s.sampleSize}）：${s.summary} [${s.evidence}]`),
      '',
      '## 六、阶段性进步或退步情况',
      `- **${report.trendAssessment.title}**（n=${report.trendAssessment.sampleSize}）：${report.trendAssessment.summary} [${report.trendAssessment.evidence}]`,
      '',
      '## 七、针对性训练建议',
      ...report.recommendations.map((r) => `- **${r.title}**：${r.drillPlan}（依据：${r.evidence}）`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('已复制 Markdown 格式技术分析报告到剪贴板', 'success');
    } catch {
      showToast('剪贴板写入受限，请手动选择复制', 'warning');
    }
  };

  if (activeMatches.length === 0) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">个人技术分析报告</h1>
        <EmptyState
          title="尚无足够数据生成技术报告"
          description="系统采用透明、可解释的本地统计规则生成报告，绝不虚构结论。请先录入比赛及逐分记录，或载入独立演示数据体验报告效果。"
          primaryLabel="记录第一场比赛"
          onPrimary={() => navigate('matches')}
          secondaryLabel="载入演示数据体验"
          onSecondary={() => void loadDemoData()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            个人技术分析报告
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {profile.name} · {GRIP_LABELS[profile.grip]} · 基于 {report.totalMatches} 场比赛与{' '}
            {report.totalPoints} 条逐分记录自动生成（纯本地规则统计，零外部 AI 依赖）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={opponentFilter}
            onChange={(e) => setOpponentFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
          >
            <option value="">全部对手综合报告</option>
            {opponents.map((opp) => (
              <option key={opp} value={opp}>
                专项报告：vs {opp}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void copyMarkdownReport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            复制 Markdown 报告
          </button>
        </div>
      </div>

      {/* Insufficient Sample Warning Banner */}
      {report.sampleNotice && (
        <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-5 h-5 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" />
          <div>
            <div className="font-bold">样本不足提示</div>
            <p className="mt-0.5 leading-relaxed">{report.sampleNotice}</p>
          </div>
        </div>
      )}

      {/* 1 & 2: Strengths & Loss Causes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <SectionHeader
            title="一、当前技术优势"
            subtitle="判定规则：单技术样本 ≥ 3、成功率 ≥ 70% 且最终得分率 ≥ 60%；或发球轮 ≥ 58%、接发轮 ≥ 52%"
          />
          {report.strengths.map((item) => (
            <FindingCard key={item.id} item={item} />
          ))}
        </Card>

        <Card className="p-5 space-y-3">
          <SectionHeader
            title="二、主要失分原因"
            subtitle="基于失分结构（主动失误 vs 被动失分）、高频失分部位与高失误率单项技术定位"
          />
          {report.lossCauses.map((item) => (
            <FindingCard key={item.id} item={item} />
          ))}
        </Card>
      </div>

      {/* 3 & 4: Serve/Receive & FH/BH Balance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <SectionHeader
            title="三、发球与接发球表现"
            subtitle="分别检验发球轮控球、半出台风险及接发轮吃发球情况"
          />
          {report.serveReceiveAssessment.map((item) => (
            <FindingCard key={item.id} item={item} />
          ))}
        </Card>

        <Card className="p-5 space-y-3">
          <SectionHeader
            title="四、正反手技术均衡程度"
            subtitle="对比正手与反手体系的使用占比、上台成功率与最终得分效能落差"
          />
          <FindingCard item={report.balanceAssessment} />
        </Card>
      </div>

      {/* 5 & 6: Effective Combinations & Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-5 space-y-3">
          <SectionHeader
            title="五、常用且有效的技术组合"
            subtitle="筛选样本 ≥ 3 且最终得分率 ≥ 55% 的发球旋转落点套路及发球抢攻组合"
          />
          <div className="space-y-3">
            {report.effectiveCombos.map((item) => (
              <FindingCard key={item.id} item={item} />
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5 space-y-3">
          <SectionHeader
            title="六、阶段性进步或退步情况"
            subtitle="按时间轴对比前半阶段与近期阶段胜率及小分得分率"
          />
          <FindingCard item={report.trendAssessment} />
        </Card>
      </div>

      {/* 7: Actionable Training Recommendations */}
      <Card className="p-5 space-y-3">
        <SectionHeader
          title="七、具有针对性的训练建议"
          subtitle="每条建议均直接绑定到本报告识别的数据薄弱环节，可一键跳转至专项训练工具执行"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {report.recommendations.map((rec) => (
            <div
              key={rec.id}
              className="p-4 rounded-lg border border-[#DCE3EC] dark:border-[#1F3150] bg-white dark:bg-[#0E1729] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{rec.title}</span>
                </div>
                <div className="text-xs font-medium text-[#D95D39]">
                  针对问题：{rec.targetIssue}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {rec.drillPlan}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  数据依据：{rec.evidence}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">
                  推荐模块：{DRILL_TYPE_LABELS[rec.suggestedDrillType]}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('training', { drillType: rec.suggestedDrillType })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
                >
                  去专项训练
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
