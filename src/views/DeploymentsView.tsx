import { useEffect, useState, type FormEvent } from 'react';
import { GitBranch, GitCommit, Plus, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { DEPLOY_STATUS_LABELS, ENVIRONMENT_LABELS, formatArabicDate } from '../lib/formatters';
import type { Deployment, DeploymentStatus, Project, ProjectEnvironment } from '../lib/types';
import { StatusBadge } from '../components/StatusBadge';

export function DeploymentsView() {
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DeploymentStatus>('ALL');
  const [confirmRollback, setConfirmRollback] = useState<Deployment | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  const [showDeployModal, setShowDeployModal] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [version, setVersion] = useState('v2.9.0');
  const [branch, setBranch] = useState('main');
  const [commitHash, setCommitHash] = useState('a7c9e21b4f08');
  const [environment, setEnvironment] = useState<ProjectEnvironment>('PRODUCTION');
  const [deployStatus, setDeployStatus] = useState<DeploymentStatus>('SUCCESS');
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    try {
      const [depRes, prjRes] = await Promise.all([
        apiRequest<Deployment[]>('/api/deployments'),
        apiRequest<Project[]>('/api/projects'),
      ]);
      setDeployments(depRes);
      setProjects(prjRes);
      if (prjRes.length > 0) setProjectId((prev) => prev || prjRes[0].id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل سجل النشر');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTriggerDeploy = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<Deployment>('/api/deployments', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          version,
          branch,
          commitHash,
          environment,
          status: deployStatus,
          durationSec: Math.floor(35 + Math.random() * 45),
          notes: notes || null,
        }),
      });
      setDeployments((prev) => [created, ...prev]);
      setShowDeployModal(false);
      setNotes('');
      toast.success(`تم تسجيل نشر الإصدار ${created.version}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تسجيل عملية النشر');
    }
  };

  const executeRollback = async () => {
    if (!confirmRollback) return;
    setRollingBack(true);
    try {
      const updated = await apiRequest<Deployment>(`/api/deployments/${confirmRollback.id}/rollback`, {
        method: 'POST',
      });
      setDeployments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      toast.success(`تم التراجع الفوري عن الإصدار ${updated.version} وتسجيله في سجل التدقيق`);
      setConfirmRollback(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تنفيذ التراجع');
    } finally {
      setRollingBack(false);
    }
  };

  const filteredDeployments = deployments.filter((d) => {
    const matchProject = projectFilter === 'ALL' || d.projectId === projectFilter;
    const matchStatus = statusFilter === 'ALL' || d.status === statusFilter;
    return matchProject && matchStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">جميع المشاريع</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | DeploymentStatus)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">كل الحالات</option>
            <option value="SUCCESS">ناجح</option>
            <option value="FAILED">فاشل</option>
            <option value="ROLLED_BACK">تم التراجع</option>
            <option value="BUILDING">قيد البناء</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowDeployModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>تسجيل نشر جديد</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-3 px-4">المشروع والإصدار</th>
                <th className="py-3 px-4">الفرع / Commit</th>
                <th className="py-3 px-4">البيئة</th>
                <th className="py-3 px-4">المدة</th>
                <th className="py-3 px-4">الحالة</th>
                <th className="py-3 px-4">التاريخ</th>
                <th className="py-3 px-4">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                    جاري تحميل سجل النشر...
                  </td>
                </tr>
              ) : filteredDeployments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                    لا توجد عمليات نشر مطابقة
                  </td>
                </tr>
              ) : (
                filteredDeployments.map((dep) => (
                  <tr key={dep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {dep.projectName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                        <span dir="ltr" className="font-mono text-indigo-600 dark:text-indigo-400">
                          {dep.version}
                        </span>
                        {dep.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-xs">{dep.notes}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-0.5 text-xs font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                        <span className="inline-flex items-center gap-1 justify-end">
                          {dep.branch}
                          <GitBranch className="w-3 h-3 text-slate-400" />
                        </span>
                        <span className="inline-flex items-center gap-1 justify-end text-slate-400">
                          {dep.commitHash.slice(0, 8)}
                          <GitCommit className="w-3 h-3" />
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                      {ENVIRONMENT_LABELS[dep.environment]}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
                      {dep.durationSec}s
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge variant={dep.status} label={DEPLOY_STATUS_LABELS[dep.status]} />
                    </td>
                    <td className="py-3.5 px-4 text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatArabicDate(dep.createdAt)}
                    </td>
                    <td className="py-3.5 px-4">
                      {dep.status !== 'ROLLED_BACK' && (
                        <button
                          type="button"
                          onClick={() => setConfirmRollback(dep)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 text-xs font-medium whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>تراجع فوري</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Rollback Dialog */}
      {confirmRollback && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              تأكيد التراجع الفوري (Rollback)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من تنفيذ التراجع عن الإصدار{' '}
              <span dir="ltr" className="font-mono font-semibold text-indigo-500">
                {confirmRollback.version}
              </span>{' '}
              لمشروع <strong>{confirmRollback.projectName}</strong>؟ سيتم توثيق العملية في السجلات المركزية وسجل التدقيق.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmRollback(null)}
                className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={rollingBack}
                onClick={executeRollback}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-60"
              >
                {rollingBack ? 'جاري التراجع...' : 'تأكيد التراجع'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trigger Deployment Modal */}
      {showDeployModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">تسجيل عملية نشر جديدة</h3>
              <button type="button" onClick={() => setShowDeployModal(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTriggerDeploy} className="space-y-3.5">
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

              <div className="grid grid-cols-2 gap-3" dir="ltr">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 text-right">
                    الإصدار
                  </label>
                  <input
                    type="text"
                    required
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 text-right">
                    الفرع (Branch)
                  </label>
                  <input
                    type="text"
                    required
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Commit
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={commitHash}
                    onChange={(e) => setCommitHash(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    البيئة
                  </label>
                  <select
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value as ProjectEnvironment)}
                    className="w-full px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="PRODUCTION">الإنتاج</option>
                    <option value="STAGING">التجريبي</option>
                    <option value="LOCAL">محلي</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الحالة
                  </label>
                  <select
                    value={deployStatus}
                    onChange={(e) => setDeployStatus(e.target.value as DeploymentStatus)}
                    className="w-full px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="SUCCESS">ناجح</option>
                    <option value="FAILED">فاشل</option>
                    <option value="BUILDING">قيد البناء</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات الإصدار
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="وصف التغييرات الرئيسية..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeployModal(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white"
                >
                  تنفيذ النشر
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
