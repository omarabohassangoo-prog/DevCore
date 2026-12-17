import { useEffect, useState } from 'react';
import { CheckCircle2, Database, HardDrive, Layers, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatArabicDate } from '../lib/formatters';
import type { DatabaseHealthInfo } from '../lib/types';
import { KpiCard } from '../components/KpiCard';

export function DatabaseHealthView() {
  const [health, setHealth] = useState<DatabaseHealthInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHealth = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const data = await apiRequest<DatabaseHealthInfo>('/api/database/health');
      setHealth(data);
      if (manual) toast.success('تم تحديث مؤشرات صحة قاعدة البيانات');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر فحص صحة قاعدة البيانات');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  if (loading || !health) {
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

  const sizeKb = (health.fileSizeBytes / 1024).toFixed(1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span dir="ltr" className="font-mono text-slate-700 dark:text-slate-200">
            {health.engine} v{health.sqliteVersion}
          </span>
          <span aria-hidden="true">·</span>
          <span>آخر فحص: {formatArabicDate(health.checkedAt)}</span>
        </div>

        <button
          type="button"
          onClick={() => loadHealth(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>إعادة فحص القاعدة</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="وضع اليومية (Journal Mode)"
          value={health.journalMode}
          subtitle="Write-Ahead Logging للقراءة والكتابة المتزامنة"
          icon={Database}
          tone="default"
        />
        <KpiCard
          title="حجم ملف قاعدة البيانات"
          value={sizeKb}
          unit="KB"
          subtitle={`${health.pageCount} صفحة × ${health.pageSize} بايت`}
          icon={HardDrive}
          tone="default"
        />
        <KpiCard
          title="إجمالي السجلات المخزنة"
          value={health.totalRows}
          subtitle={`موزعة على ${health.tables.length} جداول`}
          icon={Layers}
          tone="success"
        />
        <KpiCard
          title="فحص سلامة البيانات"
          value={health.integrityStatus.toUpperCase()}
          subtitle="نتيجة PRAGMA integrity_check"
          icon={CheckCircle2}
          tone={health.integrityStatus === 'ok' ? 'success' : 'danger'}
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            تفاصيل جداول قاعدة البيانات (<span dir="ltr" className="font-mono">devcore.db</span>)
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {health.tables.length} جداول نشطة
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-3 px-4">الوصف الوظيفي</th>
                <th className="py-3 px-4">اسم الجدول</th>
                <th className="py-3 px-4">عدد السجلات</th>
                <th className="py-3 px-4">النسبة من الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {health.tables.map((t) => {
                const pct = health.totalRows > 0 ? Math.round((t.rowCount / health.totalRows) * 100) : 0;
                return (
                  <tr key={t.tableName} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {t.label}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-indigo-600 dark:text-indigo-400" dir="ltr">
                      {t.tableName}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {t.rowCount}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-28 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full"
                            style={{ width: `${Math.max(pct, 2)}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
