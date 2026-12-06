import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { repository } from '../db/database';
import {
  downloadBundleJson,
  matchesToCsv,
  pointsToCsv,
  trainingsToCsv,
  triggerFileDownload,
} from '../db/exportUtils';
import { validateImportBundle, type ValidationResult } from '../db/validation';
import { Card, ConfirmDialog, SectionHeader } from '../components/UiPrimitives';

export function SettingsPage() {
  const {
    settings,
    allMatches,
    allPoints,
    allTrainings,
    hasDemoRecordsInDb,
    updateSettings,
    loadDemoData,
    clearDemoData,
    clearAllUserData,
    importBundle,
    showToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingValidation, setPendingValidation] = useState<ValidationResult | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const realMatchCount = allMatches.filter((m) => !m.isDemo).length;
  const demoMatchCount = allMatches.filter((m) => m.isDemo).length;
  const realPointCount = allPoints.filter((p) => !p.isDemo).length;
  const realTrainingCount = allTrainings.filter((t) => !t.isDemo).length;

  const handleExportJson = async () => {
    const bundle = await repository.exportBundle();
    downloadBundleJson(bundle);
    showToast('已导出完整 JSON 备份文件', 'success');
  };

  const handleExportCsv = (kind: 'matches' | 'points' | 'trainings') => {
    const dateTag = new Date().toISOString().slice(0, 10);
    if (kind === 'matches') {
      triggerFileDownload(
        matchesToCsv(allMatches),
        `pingpong-lab-matches-${dateTag}.csv`,
        'text/csv;charset=utf-8',
      );
      showToast('已导出比赛记录 CSV（UTF-8 BOM，兼容 Excel）', 'success');
    } else if (kind === 'points') {
      triggerFileDownload(
        pointsToCsv(allPoints, allMatches),
        `pingpong-lab-points-${dateTag}.csv`,
        'text/csv;charset=utf-8',
      );
      showToast('已导出逐分明细 CSV', 'success');
    } else {
      triggerFileDownload(
        trainingsToCsv(allTrainings),
        `pingpong-lab-trainings-${dateTag}.csv`,
        'text/csv;charset=utf-8',
      );
      showToast('已导出专项训练 CSV', 'success');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = validateImportBundle(parsed);
      setPendingValidation(res);
    } catch {
      setPendingValidation({
        valid: false,
        errors: ['无法解析所选文件，请确认它是有效的 UTF-8 JSON 备份文件'],
        warnings: [],
      });
    } finally {
      e.target.value = '';
    }
  };

  const executeImport = async (mode: 'replace' | 'merge') => {
    if (!pendingValidation?.valid || !pendingValidation.bundle) return;
    const stats = await importBundle(pendingValidation.bundle, mode);
    setPendingValidation(null);
    showToast(
      `导入成功（${mode === 'replace' ? '覆盖' : '合并'}）：比赛 ${stats.matchesImported} 场、逐分 ${stats.pointsImported} 条、训练 ${stats.trainingsImported} 次`,
      'success',
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          数据管理与系统设置
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          所有数据均存储于浏览器本地 IndexedDB，无需账号或服务器，支持随时完整备份与迁移
        </p>
      </div>

      {/* Local Storage Persistence Notice */}
      <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-800/70 flex items-start gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-200">
        <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold">本地存储安全提醒</div>
          <p className="leading-relaxed">
            本系统采用纯前端 IndexedDB 离线存储，正常刷新页面或关闭浏览器数据均会持久保留。但请注意：
            <strong>
              清理浏览器站点数据、卸载浏览器、使用无痕模式或设备空间严重不足时，浏览器可能会清除本地数据库。
            </strong>
            建议每月或在重要比赛复盘后点击下方「导出完整 JSON 备份」妥善保存至本地或网盘。
          </p>
        </div>
      </div>

      {/* Current DB Storage Summary */}
      <Card className="p-5">
        <SectionHeader title="当前本地数据库概览" subtitle="真实数据与演示数据独立统计" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-slate-500">真实比赛记录</div>
            <div className="text-lg font-bold mt-0.5">{realMatchCount} 场</div>
          </div>
          <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-slate-500">真实逐分记录</div>
            <div className="text-lg font-bold mt-0.5">{realPointCount} 分</div>
          </div>
          <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-slate-500">真实专项训练</div>
            <div className="text-lg font-bold mt-0.5">{realTrainingCount} 次</div>
          </div>
          <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-slate-500">独立演示样本</div>
            <div className="text-lg font-bold mt-0.5">{demoMatchCount} 场</div>
          </div>
        </div>
      </Card>

      {/* Preferences */}
      <Card className="p-5 space-y-4">
        <SectionHeader title="界面与录入偏好" subtitle="自定义主题外观与默认逐分录入方式" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              主题模式
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: '浅色' },
                  { id: 'dark', label: '深色' },
                  { id: 'system', label: '跟随系统' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void updateSettings({ theme: opt.id })}
                  className={`py-2 rounded-md text-xs font-semibold border cursor-pointer ${
                    settings.theme === opt.id
                      ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500'
                      : 'border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              逐分录入默认模式
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'quick', label: '快速记录（推荐场边）' },
                  { id: 'detailed', label: '详细记录（推荐复盘）' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void updateSettings({ defaultRecordMode: opt.id })}
                  className={`py-2 px-2 rounded-md text-xs font-semibold border cursor-pointer ${
                    settings.defaultRecordMode === opt.id
                      ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500'
                      : 'border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* JSON Backup & Restore + CSV Export */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-4">
          <SectionHeader
            title="JSON 完整备份与恢复"
            subtitle="导入前自动执行格式校验、版本检查及重复 ID 去重"
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              导出完整 JSON 备份
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              选择 JSON 文件恢复
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </div>

          {pendingValidation && (
            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2.5 text-xs">
              {pendingValidation.valid && pendingValidation.bundle ? (
                <>
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">
                    校验通过！文件包含：比赛 {pendingValidation.bundle.matches.length} 场、逐分{' '}
                    {pendingValidation.bundle.points.length} 条、训练{' '}
                    {pendingValidation.bundle.trainings.length} 次
                  </div>
                  {pendingValidation.warnings.length > 0 && (
                    <ul className="list-disc pl-4 text-amber-700 dark:text-amber-300 space-y-0.5">
                      {pendingValidation.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void executeImport('merge')}
                      className="px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      合并导入（保留现有记录）
                    </button>
                    <button
                      type="button"
                      onClick={() => void executeImport('replace')}
                      className="px-3 py-1.5 rounded bg-[#D95D39] text-white font-semibold hover:bg-[#BE4A28] cursor-pointer"
                    >
                      覆盖恢复（替换现有数据）
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingValidation(null)}
                      className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 cursor-pointer"
                    >
                      取消
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="font-bold text-[#D95D39]">导入校验失败：</div>
                  <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-0.5">
                    {pendingValidation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setPendingValidation(null)}
                    className="px-3 py-1 rounded border border-slate-300 dark:border-slate-600 cursor-pointer"
                  >
                    关闭提示
                  </button>
                </>
              )}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-4">
          <SectionHeader
            title="CSV 表格数据导出"
            subtitle="带 UTF-8 BOM 编码，可直接用 Excel / WPS / Python pandas 打开分析"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleExportCsv('matches')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              比赛列表 CSV
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv('points')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              逐分明细 CSV
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv('trainings')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              专项训练 CSV
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            扩展提示：逐分明细 JSON/CSV 已预留 `telemetryRef` 扩展字段，方便后续对接 Python / OpenCV / 机器学习球路分析脚本。
          </p>
        </Card>
      </div>

      {/* Demo Data & Danger Zone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <SectionHeader
            title="独立演示数据管理"
            subtitle="演示数据严格标记 isDemo=true，绝不混充真实用户数据"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            {!hasDemoRecordsInDb ? (
              <button
                type="button"
                onClick={() => void loadDemoData()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
              >
                <FlaskConical className="w-4 h-4" />
                载入 5 场完整演示数据
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void updateSettings({ showDemoData: !settings.showDemoData })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border border-[#DCE3EC] dark:border-[#243757] cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  {settings.showDemoData ? '在视图中隐藏演示数据' : '在视图中显示演示数据'}
                </button>
                <button
                  type="button"
                  onClick={() => void clearDemoData()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  彻底清除演示数据
                </button>
              </>
            )}
          </div>
        </Card>

        <Card className="p-5 space-y-3 border-orange-200 dark:border-orange-900/60">
          <SectionHeader
            title="危险操作：清空本地业务数据"
            subtitle="清除全部比赛、逐分及专项训练记录（保留个人技术档案），操作前建议先导出 JSON"
          />
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#D95D39] hover:bg-[#BE4A28] text-white cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            清空全部比赛与训练记录
          </button>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmClearAll}
        title="确认清空全部比赛、逐分与训练数据？"
        message="此操作不可直接撤销，建议先点击「导出完整 JSON 备份」后再执行清空。"
        confirmLabel="确认全部清空"
        onConfirm={() => {
          setConfirmClearAll(false);
          void clearAllUserData();
        }}
        onCancel={() => setConfirmClearAll(false)}
      />
    </div>
  );
}
