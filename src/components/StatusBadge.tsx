import { AlertCircle, CheckCircle2, Clock, RotateCcw, ShieldAlert, Wrench } from 'lucide-react';
import { cn } from '../lib/formatters';

interface StatusIndicatorProps {
  variant:
    | 'SUCCESS'
    | 'ACTIVE'
    | 'DONE'
    | 'CONNECTED'
    | 'RESOLVED'
    | 'FAILED'
    | 'CRITICAL'
    | 'ERROR'
    | 'URGENT'
    | 'P1'
    | 'OPEN'
    | 'WARN'
    | 'HIGH'
    | 'P2'
    | 'MAINTENANCE'
    | 'ROLLED_BACK'
    | 'IN_PROGRESS'
    | 'CODE_REVIEW'
    | 'ACKNOWLEDGED'
    | 'BUILDING'
    | 'INFO'
    | 'MEDIUM'
    | 'LOW'
    | 'P3'
    | 'P4'
    | 'TODO'
    | 'ARCHIVED'
    | 'DISCONNECTED'
    | 'SYNCING';
  label: string;
}

export function StatusBadge({ variant, label }: StatusIndicatorProps) {
  let colorClass = 'text-slate-600 dark:text-slate-300';
  let Icon = Clock;

  switch (variant) {
    case 'SUCCESS':
    case 'ACTIVE':
    case 'DONE':
    case 'CONNECTED':
    case 'RESOLVED':
      colorClass = 'text-emerald-700 dark:text-emerald-400';
      Icon = CheckCircle2;
      break;
    case 'FAILED':
    case 'CRITICAL':
    case 'ERROR':
    case 'URGENT':
    case 'P1':
    case 'OPEN':
      colorClass = 'text-rose-700 dark:text-rose-400';
      Icon = ShieldAlert;
      break;
    case 'WARN':
    case 'HIGH':
    case 'P2':
    case 'MAINTENANCE':
    case 'CODE_REVIEW':
    case 'ACKNOWLEDGED':
      colorClass = 'text-amber-700 dark:text-amber-400';
      Icon = AlertCircle;
      break;
    case 'ROLLED_BACK':
      colorClass = 'text-orange-700 dark:text-orange-400';
      Icon = RotateCcw;
      break;
    case 'IN_PROGRESS':
    case 'BUILDING':
    case 'INFO':
      colorClass = 'text-indigo-700 dark:text-indigo-400';
      Icon = Wrench;
      break;
    default:
      colorClass = 'text-slate-600 dark:text-slate-400';
      Icon = Clock;
  }

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0', colorClass)}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
