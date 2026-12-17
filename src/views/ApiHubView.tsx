import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Play, Plus, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/formatters';
import type { ApiEndpoint, HttpMethod, Project } from '../lib/types';
import { CodeViewer } from '../components/CodeViewer';

interface ProxyResponseData {
  status: number;
  statusText: string;
  latencyMs: number;
  headers: Record<string, string>;
  body: string;
}

export function ApiHubView() {
  const [endpoints, setEndpoints] = useState<ApiEndpoint[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Request Builder State
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [url, setUrl] = useState('https://jsonplaceholder.typicode.com/todos/1');
  const [headersText, setHeadersText] = useState('{\n  "Accept": "application/json"\n}');
  const [bodyText, setBodyText] = useState('');
  const [executing, setExecuting] = useState(false);
  const [response, setResponse] = useState<ProxyResponseData | null>(null);

  // Add Endpoint Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newProjectId, setNewProjectId] = useState('');
  const [newMethod, setNewMethod] = useState<HttpMethod>('GET');
  const [newUrl, setNewUrl] = useState('');

  const loadAll = async () => {
    try {
      const [epRes, prjRes] = await Promise.all([
        apiRequest<ApiEndpoint[]>('/api/endpoints'),
        apiRequest<Project[]>('/api/projects'),
      ]);
      setEndpoints(epRes);
      setProjects(prjRes);
      if (prjRes.length > 0) setNewProjectId(prjRes[0].id);
      if (epRes.length > 0 && !selectedId) {
        selectEndpoint(epRes[0]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر جلب نقاط الـ API');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectEndpoint = (ep: ApiEndpoint) => {
    setSelectedId(ep.id);
    setMethod(ep.method);
    setUrl(ep.url);
    setHeadersText(ep.headersJson || '{}');
    setBodyText(ep.bodyJson || '');
    setResponse(null);
  };

  const handleRunRequest = async (e: FormEvent) => {
    e.preventDefault();
    let parsedHeaders: Record<string, string> = {};
    try {
      parsedHeaders = headersText.trim() ? JSON.parse(headersText) : {};
    } catch {
      toast.error('صيغة JSON في ترويسات الطلب (Headers) غير صالحة');
      return;
    }

    setExecuting(true);
    try {
      const data = await apiRequest<ProxyResponseData>('/api/proxy', {
        method: 'POST',
        body: JSON.stringify({
          endpointId: selectedId || undefined,
          method,
          url,
          headers: parsedHeaders,
          body: method === 'GET' ? null : bodyText || null,
        }),
      });
      setResponse(data);
      toast.success(`اكتمل الطلب (${data.status}) خلال ${data.latencyMs}ms`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل تنفيذ الطلب');
    } finally {
      setExecuting(false);
    }
  };

  const handleCreateEndpoint = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<ApiEndpoint>('/api/endpoints', {
        method: 'POST',
        body: JSON.stringify({
          projectId: newProjectId,
          name: newName,
          method: newMethod,
          url: newUrl,
          headersJson: '{"Accept": "application/json"}',
        }),
      });
      setEndpoints((prev) => [created, ...prev]);
      selectEndpoint(created);
      setShowAddModal(false);
      setNewName('');
      setNewUrl('');
      toast.success('تم حفظ نقطة النهاية');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ نقطة النهاية');
    }
  };

  const handleDeleteEndpoint = async (id: string) => {
    try {
      await apiRequest(`/api/endpoints/${id}`, { method: 'DELETE' });
      setEndpoints((prev) => prev.filter((e) => e.id !== id));
      if (selectedId === id) setSelectedId(null);
      toast.success('تم حذف نقطة النهاية');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر الحذف');
    }
  };

  const handleSaveEndpointChanges = async () => {
    if (!selectedId) return;
    try {
      if (headersText.trim()) JSON.parse(headersText);
    } catch {
      toast.error('صيغة JSON في ترويسات الطلب غير صالحة');
      return;
    }
    try {
      const updated = await apiRequest<ApiEndpoint>(`/api/endpoints/${selectedId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          method,
          url,
          headersJson: headersText.trim() || '{}',
          bodyJson: method === 'GET' ? null : bodyText || null,
        }),
      });
      setEndpoints((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      toast.success('تم حفظ تعديلات نقطة النهاية');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ التعديلات');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Saved Endpoints Sidebar */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            نقاط النهاية المحفوظة
          </h2>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-400">جاري التحميل...</div>
          ) : endpoints.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">لا توجد نقاط نهاية محفوظة</div>
          ) : (
            endpoints.map((ep) => {
              const active = ep.id === selectedId;
              return (
                <div
                  key={ep.id}
                  onClick={() => selectEndpoint(ep)}
                  className={`p-3.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-indigo-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {ep.name}
                      </p>
                      <div className="flex items-center gap-2 text-[11px]" dir="ltr">
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          {ep.method}
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 truncate">
                          {ep.url}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteEndpoint(ep.id);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{ep.avgLatencyMs} ms</span>
                    <span aria-hidden="true">·</span>
                    <span>HTTP {ep.lastStatus ?? '--'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(ep.lastTestedAt)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Live Request Builder & Response */}
      <div className="lg:col-span-8 space-y-5">
        <form
          onSubmit={handleRunRequest}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row gap-2.5" dir="ltr">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as HttpMethod)}
              className="px-3 py-2 text-xs font-mono font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-indigo-600 dark:text-indigo-400"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
            </select>

            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/v1/resource"
              className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />

            <button
              type="submit"
              disabled={executing}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              dir="rtl"
            >
              {executing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{executing ? 'جاري الاختبار...' : 'إرسال الطلب'}</span>
            </button>

            {selectedId && (
              <button
                type="button"
                onClick={handleSaveEndpointChanges}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0"
                dir="rtl"
              >
                <Save className="w-3.5 h-3.5" />
                <span>حفظ التعديلات</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                الترويسات (<span dir="ltr" className="font-mono">Headers JSON</span>)
              </label>
              <textarea
                rows={5}
                dir="ltr"
                value={headersText}
                onChange={(e) => setHeadersText(e.target.value)}
                className="w-full p-3 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                محتوى الطلب (<span dir="ltr" className="font-mono">Body JSON</span>)
              </label>
              <textarea
                rows={5}
                dir="ltr"
                disabled={method === 'GET'}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder={method === 'GET' ? 'غير متاح لطلبات GET' : '{"key": "value"}'}
                className="w-full p-3 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-50"
              />
            </div>
          </div>
        </form>

        {/* Response Viewer */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">نتيجة الاستجابة</h3>
            {response && (
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums" dir="ltr">
                <span
                  className={
                    response.status < 400
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                  }
                >
                  HTTP {response.status} {response.statusText}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-slate-300">{response.latencyMs} ms</span>
              </div>
            )}
          </div>

          {response ? (
            <CodeViewer code={response.body} label="Response Body" maxHeightClass="max-h-96" />
          ) : (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              اختر نقطة نهاية أو أدخل رابطاً ثم اضغط على "إرسال الطلب" لقياس زمن الاستجابة وفحص المخرجات عبر خادم الوكيل الآمن.
            </div>
          )}
        </div>
      </div>

      {/* Add Endpoint Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">إضافة نقطة نهاية API</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEndpoint} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  المشروع
                </label>
                <select
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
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
                  اسم نقطة النهاية
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="فحص صحة الخادم"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-3 gap-2" dir="ltr">
                <select
                  value={newMethod}
                  onChange={(e) => setNewMethod(e.target.value as HttpMethod)}
                  className="px-2 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="PATCH">PATCH</option>
                  <option value="DELETE">DELETE</option>
                </select>
                <input
                  type="url"
                  required
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://..."
                  className="col-span-2 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white"
                >
                  حفظ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
