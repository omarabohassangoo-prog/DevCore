import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatArabicDate } from '../lib/formatters';
import type { AuditLog } from '../lib/types';

export function AuditView() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<AuditLog[]>('/api/audit')
      .then(setLogs)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'تعذر جلب سجل التدقيق'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        سجل تدقيق تلقائي غير قابل للتلاعب يوثق عمليات النشر، التراجع، كشف الأسرار، وتعديلات المهام والمشاريع.
      </p>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-3 px-4">الحدث</th>
                <th className="py-3 px-4">المستخدم</th>
                <th className="py-3 px-4">المورد</th>
                <th className="py-3 px-4">التفاصيل</th>
                <th className="py-3 px-4">التوقيت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                    جاري التحميل...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                    لا توجد سجلات تدقيق
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400" dir="ltr">
                      {entry.action}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-800 dark:text-slate-200">
                      {entry.userName || entry.userId}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                      {entry.resourceType} / {entry.resourceId}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {entry.details || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatArabicDate(entry.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
