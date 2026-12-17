import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/formatters';

interface KpiCardProps {
  title: string;
  value: string | number;
  unit?: string;
  subtitle: string;
  icon: LucideIcon;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}

export function KpiCard({ title, value, unit, subtitle, icon: Icon, tone = 'default' }: KpiCardProps) {
  const iconTone = {
    default: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    success: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    warning: 'text-amber-600 dark:text-amber-400 bg-amber-500/10',
    danger: 'text-rose-600 dark:text-rose-400 bg-rose-500/10',
  }[tone];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{title}</p>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums font-display">
              {value}
            </span>
            {unit && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                {unit}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
        </div>
        <div className={cn('p-2.5 rounded-lg shrink-0', iconTone)}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}
