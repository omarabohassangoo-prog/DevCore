import { useEffect, useState, type FormEvent } from 'react';
import { Boxes, Loader2, Plus, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatRelativeTime, INTEGRATION_CATEGORY_LABELS } from '../lib/formatters';
import type { DevIntegration, IntegrationCategory, Project } from '../lib/types';
import { StatusBadge } from '../components/StatusBadge';
import { CodeViewer } from '../components/CodeViewer';

export function IntegrationsView() {
  const [integrations, setIntegrations] = useState<DevIntegration[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('GitHub');
  const [category, setCategory] = useState<IntegrationCategory>('CI_CD');
  const [projectId, setProjectId] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');

  // Live Webhook Simulator State
  const [webhookIntegId, setWebhookIntegId] = useState('');
  const [webhookEventType, setWebhookEventType] = useState<
    'DEPLOYMENT_SUCCESS' | 'DEPLOYMENT_FAILED' | 'SENTRY_ERROR' | 'PROMETHEUS_ALERT'
  >('DEPLOYMENT_SUCCESS');
  const [webhookSummary, setWebhookSummary] = useState('نجاح خط البناء والاختبار #483 على الفرع main');
  const [ingesting, setIngesting] = useState(false);

  const loadData = async () => {
    try {
      const [intRes, prjRes] = await Promise.all([
        apiRequest<DevIntegration[]>('/api/integrations'),
        apiRequest<Project[]>('/api/projects'),
      ]);
      setIntegrations(intRes);
      setProjects(prjRes);
      if (intRes.length > 0) {
        setWebhookIntegId((prev) => prev || intRes[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل التكاملات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSync = async (integ: DevIntegration) => {
    setSyncingId(integ.id);
    try {
      const updated = await apiRequest<DevIntegration>(`/api/integrations/${integ.id}/sync`, {
        method: 'POST',
      });
      setIntegrations((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      toast.success(`اكتملت مزامنة "${integ.name}" وتم تسجيل الحدث في السجلات المركزية`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشلت عملية المزامنة');
    } finally {
      setSyncingId(null);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<DevIntegration>('/api/integrations', {
        method: 'POST',
        body: JSON.stringify({
          projectId: projectId || null,
          name,
          provider,
          category,
          endpointUrl: endpointUrl || null,
        }),
      });
      setIntegrations((prev) => [created, ...prev]);
      setShowModal(false);
      setName('');
      setEndpointUrl('');
      toast.success(`تم ربط ${created.name} بنجاح`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر ربط الأداة');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/integrations/${id}`, { method: 'DELETE' });
      setIntegrations((prev) => prev.filter((i) => i.id !== id));
      toast.success('تم فصل الأداة');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حذف التكامل');
    }
  };

  const handleSimulateWebhook = async (e: FormEvent) => {
    e.preventDefault();
    if (!webhookIntegId) return;
    setIngesting(true);
    try {
      const res = await apiRequest<{ traceId: string; eventType: string }>('/api/webhooks/ingest', {
        method: 'POST',
        body: JSON.stringify({
          integrationId: webhookIntegId,
          eventType: webhookEventType,
          summary: webhookSummary,
        }),
      });
      toast.success(`تم استقبال ومعالجة الحدث بنجاح (${res.traceId})`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر استقبال الحدث');
    } finally {
      setIngesting(false);
    }
  };

  const webhookCurlExample = `curl -X POST "${window.location.origin}/api/webhooks/ingest" \\
  -H "Authorization: Bearer <SESSION_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"integrationId":"${webhookIntegId || 'int_xxx'}","eventType":"${webhookEventType}","summary":"${webhookSummary}"}'`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          ربط ومزامنة أدوات التطوير (<span dir="ltr" className="font-mono">GitHub, GitLab, Sentry, Prometheus, Slack</span>) مع لوحة المتابعة والتحليل الذكي.
        </p>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>ربط أداة تطوير</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {integrations.map((integ) => (
            <div
              key={integ.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Boxes className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {integ.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {INTEGRATION_CATEGORY_LABELS[integ.category]}
                      </p>
                    </div>
                  </div>
                  <StatusBadge variant={integ.status} label="متصل" />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{integ.projectName || 'على مستوى مساحة العمل'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{integ.eventsCount} حدث متزامن</span>
                </div>

                {integ.endpointUrl && (
                  <p dir="ltr" className="text-xs font-mono text-slate-400 truncate text-left">
                    {integ.endpointUrl}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  آخر مزامنة: {formatRelativeTime(integ.lastSyncedAt)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={syncingId === integ.id}
                    onClick={() => handleSync(integ)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    {syncingId === integ.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>مزامنة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(integ.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                    title="فصل الأداة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Live Webhook Ingestion Simulator & Snippet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSimulateWebhook}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              اختبار استقبال Webhook حي
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              أرسل حدثاً تجريبياً من أداة تطوير للتحقق من توليد السجلات والتنبيهات وعمليات النشر تلقائياً.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                الأداة المرسلة
              </label>
              <select
                value={webhookIntegId}
                onChange={(e) => setWebhookIntegId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {integrations.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.provider})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                نوع الحدث
              </label>
              <select
                value={webhookEventType}
                onChange={(e) => setWebhookEventType(e.target.value as typeof webhookEventType)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="DEPLOYMENT_SUCCESS">نشر ناجح (CI/CD Success)</option>
                <option value="DEPLOYMENT_FAILED">فشل النشر (CI/CD Failed)</option>
                <option value="SENTRY_ERROR">خطأ برمجي (Sentry Error)</option>
                <option value="PROMETHEUS_ALERT">تنبيه حرج (Prometheus P1)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                ملخص الحدث
              </label>
              <input
                type="text"
                required
                value={webhookSummary}
                onChange={(e) => setWebhookSummary(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={ingesting || !webhookIntegId}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold"
            >
              {ingesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{ingesting ? 'جاري المعالجة...' : 'إرسال حدث Webhook حي'}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            الربط البرمجي مع خطوط CI/CD عبر Webhook
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            استخدم هذا الطلب في <span dir="ltr" className="font-mono">GitHub Actions</span> أو <span dir="ltr" className="font-mono">GitLab CI</span> لدفع أحداث النشر والأعطال إلى DevCore مباشرة:
          </p>
          <CodeViewer code={webhookCurlExample} label="bash — /api/webhooks/ingest" />
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">ربط أداة تطوير جديدة</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  اسم الأداة
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: Datadog APM"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    المزود
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as IntegrationCategory)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="CI_CD">CI/CD</option>
                    <option value="GIT">مستودعات Git</option>
                    <option value="MONITORING">المراقبة</option>
                    <option value="CONTAINER">الحاويات</option>
                    <option value="NOTIFICATIONS">التنبيهات</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  المشروع المرتبط (اختياري)
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="">كل المشاريع</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  رابط نقطة الاتصال / Webhook URL
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="https://api.service.io/..."
                  className="w-full px-3 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                  ربط الأداة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
