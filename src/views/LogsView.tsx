import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatArabicDate } from '../lib/formatters';
import type { LogLevel, SystemLog } from '../lib/types';
import { StatusBadge } from '../components/StatusBadge';
import { CodeViewer } from '../components/CodeViewer';

interface LogsViewProps {
  searchQuery: string;
}

interface DiagnosisResult {
  probableCause: string;
  impact: string;
  fixSteps: string[];
}

export function LogsView({ searchQuery }: LogsViewProps) {
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogLevel>('ALL');
  const [localSearch, setLocalSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [diagnosingId, setDiagnosingId] = useState<string | null>(null);
  const [diagnoses, setDiagnoses] = useState<Record<string, DiagnosisResult>>({});

  useEffect(() => {
    apiRequest<SystemLog[]>('/api/logs')
      .then(setLogs)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'تعذر جلب السجلات'))
      .finally(() => setLoading(false));
  }, []);

  const handleDiagnose = async (log: SystemLog) => {
    setDiagnosingId(log.id);
    setExpandedId(log.id);
    try {
      const result = await apiRequest<DiagnosisResult>('/api/ai/diagnose-log', {
        method: 'POST',
        body: JSON.stringify({ logId: log.id }),
      });
      setDiagnoses((prev) => ({ ...prev, [log.id]: result }));
      toast.success('اكتمل تحليل السبب الجذري للسجل');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تشخيص السجل بالذكاء الاصطناعي');
    } finally {
      setDiagnosingId(null);
    }
  };

  const combinedSearch = (localSearch || searchQuery).trim().toLowerCase();
  const filtered = logs.filter((l) => {
    const matchLevel = levelFilter === 'ALL' || l.level === levelFilter;
    const matchQ =
      !combinedSearch ||
      l.message.toLowerCase().includes(combinedSearch) ||
      l.traceId.toLowerCase().includes(combinedSearch) ||
      l.serviceName.toLowerCase().includes(combinedSearch);
    return matchLevel && matchQ;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {(['ALL', 'CRITICAL', 'ERROR', 'WARN', 'INFO'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                levelFilter === lvl
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lvl === 'ALL' ? 'الكل' : lvl}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="بحث بـ Trace ID أو الرسالة..."
            className="w-full pe-9 ps-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-3 px-4">المستوى</th>
                <th className="py-3 px-4">الخدمة</th>
                <th className="py-3 px-4">الرسالة</th>
                <th className="py-3 px-4">Trace ID</th>
                <th className="py-3 px-4">الوقت</th>
                <th className="py-3 px-4">تفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    جاري تحميل السجلات...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    لا توجد سجلات مطابقة للمرشحات المحددة
                  </td>
                </tr>
              ) : (
                filtered.map((log) => {
                  const isExpanded = expandedId === log.id;
                  const diagnosis = diagnoses[log.id];
                  return (
                    <Fragment key={log.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : log.id)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <StatusBadge variant={log.level} label={log.level} />
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                          {log.serviceName}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-900 dark:text-slate-100 max-w-md truncate">
                          {log.message}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-indigo-600 dark:text-indigo-400" dir="ltr">
                          {log.traceId}
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatArabicDate(log.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {(log.level === 'CRITICAL' || log.level === 'ERROR' || log.level === 'WARN') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDiagnose(log);
                                }}
                                disabled={diagnosingId === log.id}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 text-[11px] font-semibold whitespace-nowrap"
                              >
                                {diagnosingId === log.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                                <span>تشخيص ذكي</span>
                              </button>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                          <td colSpan={6} className="p-4 space-y-4">
                            <div className="text-xs text-slate-700 dark:text-slate-200">
                              <span className="font-semibold">المشروع: </span>
                              <span>{log.projectName}</span>
                              <span className="mx-2" aria-hidden="true">·</span>
                              <span>{log.message}</span>
                            </div>

                            {log.metadataJson && (
                              <CodeViewer code={log.metadataJson} label="metadataJson" maxHeightClass="max-h-56" />
                            )}

                            {diagnosis && (
                              <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-2.5 text-xs">
                                <div className="flex items-center gap-2 font-bold text-indigo-700 dark:text-indigo-300">
                                  <Sparkles className="w-4 h-4" />
                                  <span>تشخيص الذكاء الاصطناعي للسبب الجذري</span>
                                </div>
                                <p className="text-slate-800 dark:text-slate-200">
                                  <strong>السبب المحتمل: </strong>
                                  {diagnosis.probableCause}
                                </p>
                                <p className="text-slate-700 dark:text-slate-300">
                                  <strong>الأثر: </strong>
                                  {diagnosis.impact}
                                </p>
                                <div>
                                  <strong className="text-slate-800 dark:text-slate-200">خطوات المعالجة:</strong>
                                  <ul className="list-disc list-inside mt-1 space-y-1 text-slate-600 dark:text-slate-300">
                                    {diagnosis.fixSteps.map((step, i) => (
                                      <li key={i}>{step}</li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
