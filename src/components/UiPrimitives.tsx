import React from 'react';
import { AlertCircle, Database, Plus } from 'lucide-react';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white dark:bg-[#111B2E] border border-[#DCE3EC] dark:border-[#1F3150] rounded-lg ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  accent = 'default',
}: {
  label: string;
  value: string;
  subtext?: string;
  accent?: 'default' | 'emerald' | 'coral' | 'navy';
}) {
  const accentBorder =
    accent === 'emerald'
      ? 'border-l-emerald-600 dark:border-l-emerald-500'
      : accent === 'coral'
        ? 'border-l-[#D95D39] dark:border-l-orange-500'
        : accent === 'navy'
          ? 'border-l-[#0F2A4A] dark:border-l-sky-400'
          : 'border-l-slate-300 dark:border-l-slate-600';

  return (
    <Card className={`p-4 border-l-[3px] ${accentBorder}`}>
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
        {value}
      </div>
      {subtext && (
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {subtext}
        </div>
      )}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  description: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <Card className="p-8 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800/90 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-3">
        <Database className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md leading-relaxed">
        {description}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
        {primaryLabel && onPrimary && (
          <button
            type="button"
            onClick={onPrimary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium bg-[#0F2A4A] hover:bg-[#163B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {primaryLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    </Card>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '确认删除',
  destructive = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-700 rounded-lg max-w-sm w-full p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-md bg-orange-50 dark:bg-orange-950/40 text-[#D95D39] shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              {message}
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-sm font-medium rounded-md border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3.5 py-2 text-sm font-medium rounded-md text-white cursor-pointer ${
              destructive
                ? 'bg-[#D95D39] hover:bg-[#BF4B2A]'
                : 'bg-[#0F2A4A] hover:bg-[#173B66]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
