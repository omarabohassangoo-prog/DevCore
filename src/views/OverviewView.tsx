import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  FolderGit2,
  Gauge,
  Loader2,
  RefreshCw,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatArabicDate, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '../lib/formatters';
import type { AiProductivityReport, DashboardStats } from '../lib/types';
import { KpiCard } from '../components/KpiCard';
import { DeploymentsBreakdownChart, LatencyAndVelocityChart } from '../components/Charts';
import { StatusBadge } from '../components/StatusBadge';
import type { NavRoute } from '../components/Sidebar';

interface OverviewViewProps {
  isDark: boolean;
  searchQuery: string;
  onNavigate: (route: NavRoute) => void;
}

export function OverviewView({ isDark, searchQuery, onNavigate }: OverviewViewProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<AiProductivityReport | null>(null);

  const fetchStats = async () => {
    try {
      const data = await apiRequest<DashboardStats>('/api/dashboard/stats');
      setStats(data);
      if (data.latestAiReport) {
        setAiReport(data.latestAiReport);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل إحصائيات لوحة القيادة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleRunAiAnalysis = async () => {
    setAnalyzing(true);
    setAiError(null);
    try {
      const report = await apiRequest<AiProductivityReport>('/api/ai/analyze-productivity', {
        method: 'POST',
      });
      setAiReport(report);
      toast.success('تم تحديث تحليل الإنتاجية وخطة التركيز اليومية بالذكاء الاصطناعي');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تشغيل التحليل الذكي';
      setAiError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleAutoAnalyze = async () => {
    if (!stats) return;
    const nextVal = !stats.autoAnalyzeEnabled;
    setStats({ ...stats, autoAnalyzeEnabled: nextVal });
    try {
      await apiRequest('/api/ai/settings', {
        method: 'PATCH',
        body: JSON.stringify({ autoAnalyzeEnabled: nextVal }),
      });
      toast.success(
        nextVal
          ? 'تم تفعيل التحليل التلقائي للإنتاجية عند إتمام المهام أو فشل النشر'
          : 'تم إيقاف التحليل التلقائي والاكتفاء بالتشغيل اليدوي'
      );
    } catch (err) {
      setStats({ ...stats, autoAnalyzeEnabled: !nextVal });
      toast.error(err instanceof Error ? err.message : 'تعذر تحديث الإعداد');
    }
  };

  if (loading || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTasks = stats.priorityTasks.filter(
    (t) =>
      !normalizedQuery ||
      t.title.toLowerCase().includes(normalizedQuery) ||
      (t.projectName || '').toLowerCase().includes(normalizedQuery)
  );
  const filteredLogs = stats.recentLogs.filter(
    (l) =>
      !normalizedQuery ||
      l.message.toLowerCase().includes(normalizedQuery) ||
      l.traceId.toLowerCase().includes(normalizedQuery) ||
      l.serviceName.toLowerCase().includes(normalizedQuery)
  );

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="إجمالي المشاريع النشطة"
          value={stats.activeProjectsCount}
          subtitle={`إنجاز المهام ${stats.tasksSummary.completionRate}% · ${Math.round(stats.tasksSummary.totalFocusMinutes / 60)} س تركيز`}
          icon={FolderGit2}
          tone="default"
        />
        <KpiCard
          title="متوسط زمن الاستجابة"
          value={stats.avgLatencyMs}
          unit="ms"
          subtitle="عبر جميع نقاط الـ API المراقبة"
          icon={Gauge}
          tone={stats.avgLatencyMs > 300 ? 'warning' : 'success'}
        />
        <KpiCard
          title="نسبة نجاح النشر"
          value={`${stats.deploySuccessRate}%`}
          subtitle="معدل استقرار خطوط CI/CD"
          icon={Rocket}
          tone={stats.deploySuccessRate >= 80 ? 'success' : 'warning'}
        />
        <KpiCard
          title="التنبيهات الحرجة المفتوحة"
          value={stats.openCriticalAlertsCount}
          subtitle="أولوية P1 و P2 قيد المتابعة"
          icon={AlertTriangle}
          tone={stats.openCriticalAlertsCount > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* AI Productivity & Daily Focus Section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                محلل الإنتاجية الذكي وخطة التركيز اليومية
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تحليل تلقائي لحمل المهام، اختناقات مراجعة الكود، التنبيهات الحرجة، واستقرار النشر
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleAutoAnalyze}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stats.autoAnalyzeEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>التحليل التلقائي: {stats.autoAnalyzeEnabled ? 'مفعّل' : 'متوقف'}</span>
            </button>
            <button
              type="button"
              onClick={fetchStats}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث البيانات</span>
            </button>
            <button
              type="button"
              onClick={handleRunAiAnalysis}
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{analyzing ? 'جاري التحليل بالذكاء الاصطناعي...' : 'تحليل الإنتاجية اليومي بالذكاء الاصطناعي'}</span>
            </button>
          </div>
        </div>

        {aiError && (
          <div className="mt-4 p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
            {aiError}
          </div>
        )}

        {aiReport ? (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">مؤشر كفاءة الأداء الهندسي</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-bold font-display tabular-nums text-indigo-600 dark:text-indigo-400">
                      {aiReport.efficiencyScore}%
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      تم التوليد {formatArabicDate(aiReport.createdAt)}
                    </span>
                  </div>
                </div>
                <Activity className="w-6 h-6 text-indigo-500/70" />
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {aiReport.summary}
              </p>

              <div className="space-y-3 pt-1">
                <div>
                  <h4 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
                    نقاط القوة المرصودة
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                    {aiReport.strengths.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1.5">
                    اختناقات تحتاج معالجة
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                    {aiReport.bottlenecks.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  خطة التركيز اليومية المقترحة
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('workflow')}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  فتح لوحة المهام
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {aiReport.dailyFocusPlan.map((slot, index) => (
                  <div key={index} className="p-3.5 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                          {slot.suggestedSlot}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>أولوية {slot.priority}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {slot.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{slot.reason}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  توصيات تحسين الأداء الهندسي
                </h4>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {aiReport.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              لم يتم توليد تقرير تحليل إنتاجية بعد. اضغط على زر التحليل للحصول على تشخيص فوري لمهامك اليومية وأداء الخدمات.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400 pt-2">
              <span className="tabular-nums">مهام قيد الانتظار: {stats.tasksSummary.todo}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">قيد التنفيذ: {stats.tasksSummary.inProgress}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">مراجعة الكود: {stats.tasksSummary.codeReview}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">مكتملة: {stats.tasksSummary.done}</span>
            </div>
          </div>
        )}
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <LatencyAndVelocityChart data={stats.latencySeries} isDark={isDark} />
        </div>
        <div className="lg:col-span-5">
          <DeploymentsBreakdownChart data={stats.deploymentsBreakdown} isDark={isDark} />
        </div>
      </div>

      {/* Bottom Operational Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              أهم المهام الهندسية المفتوحة
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('workflow')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              عرض لوحة Kanban
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد مهام مطابقة للبحث الحالي
              </div>
            ) : (
              filteredTasks.map((task) => (
                <div key={task.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {task.title}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{task.projectName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{task.estimatedHours} ساعات</span>
                      <span aria-hidden="true">·</span>
                      <span>{TASK_STATUS_LABELS[task.status]}</span>
                    </div>
                  </div>
                  <StatusBadge
                    variant={task.priority}
                    label={TASK_PRIORITY_LABELS[task.priority]}
                  />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              أحدث السجلات المركزية
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              فحص جميع السجلات
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد سجلات مطابقة للبحث الحالي
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm text-slate-900 dark:text-slate-100 truncate">
                      {log.message}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span dir="ltr" className="font-mono text-slate-600 dark:text-slate-300">
                        {log.serviceName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr" className="font-mono">
                        {log.traceId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatArabicDate(log.createdAt)}</span>
                    </div>
                  </div>
                  <StatusBadge variant={log.level} label={log.level} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
