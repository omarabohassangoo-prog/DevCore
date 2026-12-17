import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../lib/formatters';

interface CodeViewerProps {
  code: string;
  label?: string;
  maxHeightClass?: string;
  className?: string;
}

export function CodeViewer({ code, label, maxHeightClass = 'max-h-72', className }: CodeViewerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  let formatted = code;
  try {
    const parsed = JSON.parse(code);
    formatted = JSON.stringify(parsed, null, 2);
  } catch {
    formatted = code;
  }

  return (
    <div
      className={cn(
        'rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden',
        className
      )}
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/90">
        <span className="text-xs font-mono text-slate-400" dir="ltr">
          {label || 'output'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-slate-300 hover:text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
        </button>
      </div>
      <pre
        dir="ltr"
        className={cn(
          'p-3.5 text-xs font-mono leading-relaxed overflow-auto text-left text-slate-200 select-all',
          maxHeightClass
        )}
      >
        <code>{formatted}</code>
      </pre>
    </div>
  );
}
