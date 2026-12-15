import React from 'react';
import {
  Activity,
  BarChart3,
  ClipboardList,
  Dumbbell,
  FileText,
  FlaskConical,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  User,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PageRoute } from '../types/domain';
import { GRIP_LABELS } from '../constants/tableTennis';

const NAV_ITEMS: { route: PageRoute; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { route: 'dashboard', label: '首页仪表盘', shortLabel: '首页', icon: Activity },
  { route: 'matches', label: '比赛记录', shortLabel: '比赛', icon: ClipboardList },
  { route: 'training', label: '专项训练', shortLabel: '训练', icon: Dumbbell },
  { route: 'analysis', label: '技术分析', shortLabel: '分析', icon: BarChart3 },
  { route: 'report', label: '分析报告', shortLabel: '报告', icon: FileText },
  { route: 'telemetry', label: '视频遥测', shortLabel: '遥测', icon: Video },
  { route: 'profile', label: '个人档案', shortLabel: '档案', icon: User },
  { route: 'settings', label: '数据与设置', shortLabel: '设置', icon: Settings },
];

const MOBILE_PRIMARY_ROUTES: PageRoute[] = [
  'dashboard',
  'matches',
  'training',
  'analysis',
  'report',
];

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    profile,
    isDark,
    settings,
    updateSettings,
    hasDemoRecordsInDb,
    clearDemoData,
    toast,
    dismissToast,
  } = useApp();

  const toggleTheme = () => {
    void updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const currentNav = NAV_ITEMS.find((n) => n.route === route) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white dark:bg-[#0E1729] border-r border-[#DCE3EC] dark:border-[#1F3150] z-30">
        {/* Brand */}
        <div className="px-5 py-4 border-b border-[#DCE3EC] dark:border-[#1F3150] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#0F2A4A] dark:bg-sky-500/20 border border-[#0F2A4A] dark:border-sky-400/40 flex items-center justify-center text-white dark:text-sky-300 font-bold text-sm">
              球析
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                球析 PingPong Lab
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                乒乓球技术数据分析
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F2A4A] text-white dark:bg-sky-500/15 dark:text-sky-300 dark:border dark:border-sky-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Player Card & Theme Toggle */}
        <div className="p-3 border-t border-[#DCE3EC] dark:border-[#1F3150] space-y-2.5">
          <button
            type="button"
            onClick={() => navigate('profile')}
            className="w-full text-left p-2.5 rounded-md bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {profile.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {profile.handedness === 'right' ? '右手' : '左手'} · {GRIP_LABELS[profile.grip]}
            </div>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium border border-[#DCE3EC] dark:border-[#1F3150] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>{isDark ? '深色实验室主题' : '浅色专业主题'}</span>
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-500" />}
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 dark:bg-[#0E1729]/95 backdrop-blur border-b border-[#DCE3EC] dark:border-[#1F3150] px-4 h-13 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-[#0F2A4A] dark:bg-sky-500/20 text-white dark:text-sky-300 flex items-center justify-center text-xs font-bold">
            球析
          </div>
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {currentNav.label}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigate('telemetry')}
            aria-label="视频遥测"
            className={`p-2 rounded-md ${
              route === 'telemetry'
                ? 'bg-[#0F2A4A] text-white dark:bg-sky-500/20 dark:text-sky-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('profile')}
            aria-label="个人档案"
            className={`p-2 rounded-md ${
              route === 'profile'
                ? 'bg-[#0F2A4A] text-white dark:bg-sky-500/20 dark:text-sky-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <User className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-label="数据与设置"
            className={`p-2 rounded-md ${
              route === 'settings'
                ? 'bg-[#0F2A4A] text-white dark:bg-sky-500/20 dark:text-sky-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="切换浅色/深色主题"
            className="p-2 rounded-md text-slate-600 dark:text-slate-300"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-60 pb-20 lg:pb-8 min-w-0">
        {/* Isolated Demo Data Banner */}
        {hasDemoRecordsInDb && settings.showDemoData && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <span>
                <strong>演示数据模式开启：</strong>
                当前统计包含独立演示样本（均标注「演示」），与真实记录独立区分。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void updateSettings({ showDemoData: false })}
                className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50 font-medium cursor-pointer"
              >
                仅看真实数据
              </button>
              <button
                type="button"
                onClick={() => void clearDemoData()}
                className="px-2.5 py-1 rounded bg-amber-700 text-white hover:bg-amber-800 font-medium cursor-pointer"
              >
                清除演示数据
              </button>
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="移动端底部导航"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0E1729]/95 backdrop-blur border-t border-[#DCE3EC] dark:border-[#1F3150] grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
      >
        {MOBILE_PRIMARY_ROUTES.map((r) => {
          const item = NAV_ITEMS.find((n) => n.route === r)!;
          const Icon = item.icon;
          const active = route === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => navigate(r)}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#0F2A4A] dark:text-sky-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification with Undo Support */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50">
          <div className="bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 rounded-lg px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-sm">
            <span className="leading-snug">{toast.text}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.undoAction && (
                <button
                  type="button"
                  onClick={async () => {
                    const fn = toast.undoAction;
                    dismissToast();
                    await fn?.();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  撤销
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                aria-label="关闭提示"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
