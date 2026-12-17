import { useEffect, useState, type FormEvent } from 'react';
import { Copy, Download, Eye, EyeOff, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest, getAuthToken } from '../lib/api';
import { ENVIRONMENT_LABELS, formatArabicDate } from '../lib/formatters';
import type { EnvSecret, Project, SecretEnvironment } from '../lib/types';

export function SecretsView() {
  const [secrets, setSecrets] = useState<EnvSecret[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [envFilter, setEnvFilter] = useState<'ALL' | SecretEnvironment>('ALL');
  const [revealedMap, setRevealedMap] = useState<Record<string, string>>({});

  const [showModal, setShowModal] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [keyName, setKeyName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [environment, setEnvironment] = useState<SecretEnvironment>('DEVELOPMENT');

  const loadData = async () => {
    try {
      const [secRes, prjRes] = await Promise.all([
        apiRequest<EnvSecret[]>('/api/secrets'),
        apiRequest<Project[]>('/api/projects'),
      ]);
      setSecrets(secRes);
      setProjects(prjRes);
      if (prjRes.length > 0) setProjectId((prev) => prev || prjRes[0].id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل متغيرات البيئة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openAddModal = () => {
    setIsRotating(false);
    setKeyName('');
    setSecretValue('');
    setEnvironment('DEVELOPMENT');
    if (projects.length > 0 && !projectId) {
      setProjectId(projects[0].id);
    }
    setShowModal(true);
  };

  const openRotateModal = (secret: EnvSecret) => {
    setIsRotating(true);
    setProjectId(secret.projectId);
    setKeyName(secret.key);
    setEnvironment(secret.environment);
    setSecretValue('');
    setShowModal(true);
  };

  const handleToggleReveal = async (secret: EnvSecret) => {
    if (revealedMap[secret.id]) {
      setRevealedMap((prev) => {
        const next = { ...prev };
        delete next[secret.id];
        return next;
      });
      return;
    }

    try {
      const res = await apiRequest<{ id: string; decryptedValue: string }>(`/api/secrets/${secret.id}/reveal`);
      setRevealedMap((prev) => ({ ...prev, [secret.id]: res.decryptedValue }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر فك التشفير');
    }
  };

  const handleCopy = async (secret: EnvSecret) => {
    try {
      let plain = revealedMap[secret.id];
      if (!plain) {
        const res = await apiRequest<{ id: string; decryptedValue: string }>(`/api/secrets/${secret.id}/reveal`);
        plain = res.decryptedValue;
      }
      await navigator.clipboard.writeText(plain);
      toast.success(`تم نسخ قيمة ${secret.key}`);
    } catch {
      toast.error('تعذر نسخ القيمة');
    }
  };

  const handleExportEnv = async () => {
    try {
      const token = getAuthToken();
      const params = new URLSearchParams();
      if (projectFilter !== 'ALL') params.set('projectId', projectFilter);
      if (envFilter !== 'ALL') params.set('environment', envFilter);

      const res = await fetch(`/api/secrets/export?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('تعذر تصدير الملف');
      const content = await res.text();
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '.env.exported';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('تم تصدير ملف .env بنجاح');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل تصدير الملف');
    }
  };

  const handleSaveSecret = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/secrets', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          key: keyName.toUpperCase(),
          value: secretValue,
          environment,
        }),
      });
      setShowModal(false);
      setKeyName('');
      setSecretValue('');
      toast.success(
        isRotating
          ? 'تم تدوير وتحديث قيمة المتغير المشفرة بنجاح'
          : 'تم حفظ وتشفير المتغير عبر AES-256-GCM'
      );
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ المتغير');
    }
  };

  const handleDelete = async (secret: EnvSecret) => {
    try {
      await apiRequest(`/api/secrets/${secret.id}`, { method: 'DELETE' });
      setSecrets((prev) => prev.filter((s) => s.id !== secret.id));
      toast.success(`تم حذف ${secret.key}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حذف المتغير');
    }
  };

  const filtered = secrets.filter((s) => {
    const matchProject = projectFilter === 'ALL' || s.projectId === projectFilter;
    const matchEnv = envFilter === 'ALL' || s.environment === envFilter;
    return matchProject && matchEnv;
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
            <option value="ALL">كل المشاريع</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value as 'ALL' | SecretEnvironment)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">كل البيئات</option>
            <option value="PRODUCTION">الإنتاج</option>
            <option value="STAGING">التجريبي</option>
            <option value="DEVELOPMENT">التطوير</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportEnv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>تصدير ملف .env</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة متغير مشفر</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-3 px-4">المفتاح</th>
                <th className="py-3 px-4">القيمة المشفرة</th>
                <th className="py-3 px-4">المشروع</th>
                <th className="py-3 px-4">البيئة</th>
                <th className="py-3 px-4">آخر تحديث</th>
                <th className="py-3 px-4">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    جاري التحميل...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    لا توجد متغيرات سرية مسجلة
                  </td>
                </tr>
              ) : (
                filtered.map((secret) => {
                  const revealed = revealedMap[secret.id];
                  return (
                    <tr key={secret.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400" dir="ltr">
                        {secret.key}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 max-w-xs truncate" dir="ltr">
                        {revealed || secret.maskedValue}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                        {secret.projectName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {ENVIRONMENT_LABELS[secret.environment]}
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatArabicDate(secret.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleReveal(secret)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title={revealed ? 'إخفاء' : 'كشف القيمة'}
                          >
                            {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(secret)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="نسخ القيمة"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openRotateModal(secret)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="تدوير / تحديث القيمة"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(secret)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isRotating ? 'تدوير / تحديث قيمة المتغير السري' : 'إضافة متغير بيئة مشفر'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSecret} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  المشروع
                </label>
                <select
                  disabled={isRotating}
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60"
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
                  اسم المتغير (KEY)
                </label>
                <input
                  type="text"
                  required
                  disabled={isRotating}
                  dir="ltr"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value.toUpperCase())}
                  placeholder="STRIPE_SECRET_KEY"
                  className="w-full px-3 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isRotating ? 'القيمة الجديدة' : 'القيمة السرية'}
                </label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  البيئة
                </label>
                <select
                  disabled={isRotating}
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as SecretEnvironment)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                >
                  <option value="DEVELOPMENT">التطوير</option>
                  <option value="STAGING">التجريبي</option>
                  <option value="PRODUCTION">الإنتاج</option>
                </select>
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
                  {isRotating ? 'تحديث وتشفير' : 'تشفير وحفظ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
