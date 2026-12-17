import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, FolderGit2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { ENVIRONMENT_LABELS, PROJECT_STATUS_LABELS } from '../lib/formatters';
import type { Project, ProjectEnvironment, ProjectStatus } from '../lib/types';
import { StatusBadge } from '../components/StatusBadge';
import type { NavRoute } from '../components/Sidebar';

interface ProjectsViewProps {
  searchQuery: string;
  onNavigate: (route: NavRoute) => void;
}

export function ProjectsView({ searchQuery, onNavigate }: ProjectsViewProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [envFilter, setEnvFilter] = useState<'ALL' | ProjectEnvironment>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [techStack, setTechStack] = useState('');
  const [environment, setEnvironment] = useState<ProjectEnvironment>('LOCAL');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [saving, setSaving] = useState(false);

  const loadProjects = async () => {
    try {
      const data = await apiRequest<Project[]>('/api/projects');
      setProjects(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر جلب المشاريع');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setRepoUrl('');
    setTechStack('TypeScript, React, Node.js, SQLite');
    setEnvironment('LOCAL');
    setStatus('ACTIVE');
    setModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingId(project.id);
    setName(project.name);
    setSlug(project.slug);
    setDescription(project.description || '');
    setRepoUrl(project.repoUrl || '');
    setTechStack(project.techStack || '');
    setEnvironment(project.environment);
    setStatus(project.status);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = {
        name,
        slug,
        description: description || null,
        repoUrl: repoUrl || null,
        techStack: techStack || null,
        environment,
        status,
      };
      if (editingId) {
        await apiRequest(`/api/projects/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        toast.success('تم تحديث بيانات المشروع');
      } else {
        await apiRequest('/api/projects', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        toast.success('تم إنشاء المشروع الجديد');
      }
      setModalOpen(false);
      await loadProjects();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ المشروع');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (project: Project) => {
    try {
      await apiRequest(`/api/projects/${project.id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      toast.success(`تم حذف مشروع "${project.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حذف المشروع');
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = projects.filter((p) => {
    const matchEnv = envFilter === 'ALL' || p.environment === envFilter;
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      (p.techStack || '').toLowerCase().includes(q);
    return matchEnv && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {(
            [
              { id: 'ALL', label: 'الكل' },
              { id: 'PRODUCTION', label: 'الإنتاج' },
              { id: 'STAGING', label: 'التجريبي' },
              { id: 'LOCAL', label: 'محلي' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEnvFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                envFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>مشروع جديد</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <FolderGit2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">لا توجد مشاريع مطابقة</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
          >
            إضافة أول مشروع
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((project) => (
            <article
              key={project.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {project.name}
                    </h3>
                    <p dir="ltr" className="text-xs font-mono text-slate-500 dark:text-slate-400 text-left mt-0.5 truncate">
                      {project.slug}
                    </p>
                  </div>
                  <StatusBadge
                    variant={project.status}
                    label={PROJECT_STATUS_LABELS[project.status]}
                  />
                </div>

                {project.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {project.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>بيئة {ENVIRONMENT_LABELS[project.environment]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{project.taskCount ?? 0} مهام مفتوحة</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{project.openAlertsCount ?? 0} تنبيهات</span>
                </div>

                {project.techStack && (
                  <p dir="ltr" className="text-xs font-mono text-slate-500 dark:text-slate-400 text-left truncate">
                    {project.techStack}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  <button type="button" onClick={() => onNavigate('api-hub')} className="hover:underline">
                    نقاط API
                  </button>
                  <button type="button" onClick={() => onNavigate('deployments')} className="hover:underline">
                    النشر
                  </button>
                  <button type="button" onClick={() => onNavigate('logs')} className="hover:underline">
                    السجلات
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {project.repoUrl && (
                    <a
                      href={project.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      title="فتح المستودع"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(project)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500"
                    title="تعديل"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(project)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId ? 'تعديل بيانات المشروع' : 'إضافة مشروع برمجي جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    اسم المشروع
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="بوابة الفوترة الذكية"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    المعرف المختصر (Slug)
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="billing-gateway"
                    className="w-full px-3 py-2 text-sm font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  الوصف
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    التقنيات المستخدمة
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={techStack}
                    onChange={(e) => setTechStack(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    رابط المستودع (Git)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/org/repo"
                    className="w-full px-3 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    البيئة
                  </label>
                  <select
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value as ProjectEnvironment)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="LOCAL">محلي</option>
                    <option value="STAGING">التجريبي</option>
                    <option value="PRODUCTION">الإنتاج</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الحالة
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="ACTIVE">نشط</option>
                    <option value="MAINTENANCE">صيانة</option>
                    <option value="ARCHIVED">مؤرشف</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60"
                >
                  {saving ? 'جاري الحفظ...' : editingId ? 'تحديث المشروع' : 'إنشاء المشروع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
