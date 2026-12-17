import { useEffect, useState, type FormEvent } from 'react';
import { Check, Eye, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { ALERT_STATUS_LABELS, formatArabicDate } from '../lib/formatters';
import type { Alert, AlertPriority, AlertStatus, Project } from '../lib/types';
import { StatusBadge } from '../components/StatusBadge';

export function AlertsView() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | AlertPriority>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AlertStatus>('ALL');

  const [showModal, setShowModal] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<AlertPriority>('P2');

  const loadData = async () => {
    try {
      const [altRes, prjRes] = await Promise.all([
        apiRequest<Alert[]>('/api/alerts'),
        apiRequest<Project[]>('/api/projects'),
      ]);
      setAlerts(altRes);
      setProjects(prjRes);
      if (prjRes.length > 0) setProjectId((prev) => prev || prjRes[0].id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل التنبيهات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTransition = async (alert: Alert, nextStatus: AlertStatus) => {
    try {
      const updated = await apiRequest<Alert>(`/api/alerts/${alert.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.success(`تم تحديث حالة التنبيه إلى "${ALERT_STATUS_LABELS[nextStatus]}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحديث التنبيه');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<Alert>('/api/alerts', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          title,
          description: description || null,
          priority,
        }),
      });
      setAlerts((prev) => [created, ...prev]);
      setShowModal(false);
      setTitle('');
      setDescription('');
      toast.success('تم تسجيل التنبيه الجديد');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إنشاء التنبيه');
    }
  };

  const filtered = alerts.filter((a) => {
    const matchP = priorityFilter === 'ALL' || a.priority === priorityFilter;
    const matchS = statusFilter === 'ALL' || a.status === statusFilter;
    return matchP && matchS;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {(['ALL', 'P1', 'P2', 'P3', 'P4'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                  priorityFilter === p
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {p === 'ALL' ? 'كل الأولويات' : p}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AlertStatus)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">كل الحالات</option>
            <option value="OPEN">مفتوح</option>
            <option value="ACKNOWLEDGED">تم الاستلام</option>
            <option value="RESOLVED">تم الحل</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span>تسجيل حادث جديد</span>
        </button>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="h-40 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-400">
            لا توجد تنبيهات مطابقة
          </div>
        ) : (
          filtered.map((alert) => (
            <div
              key={alert.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusBadge variant={alert.priority} label={alert.priority} />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{alert.title}</h3>
                </div>
                {alert.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {alert.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{alert.projectName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ALERT_STATUS_LABELS[alert.status]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatArabicDate(alert.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {alert.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => handleTransition(alert, 'ACKNOWLEDGED')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 text-xs font-medium"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>استلام التنبيه</span>
                  </button>
                )}
                {alert.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    onClick={() => handleTransition(alert, 'RESOLVED')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>إغلاق كـ تم الحل</span>
                  </button>
                )}
                {alert.status === 'RESOLVED' && (
                  <StatusBadge variant="RESOLVED" label="مغلق" />
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">تسجيل تنبيه أو حادث</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  المشروع
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  عنوان التنبيه
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  الأولوية
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AlertPriority)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="P1">P1 — حرج جداً</option>
                  <option value="P2">P2 — عالي</option>
                  <option value="P3">P3 — متوسط</option>
                  <option value="P4">P4 — منخفض</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  الوصف
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white"
                >
                  حفظ التنبيه
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
