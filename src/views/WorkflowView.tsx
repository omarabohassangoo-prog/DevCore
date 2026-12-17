import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../lib/api';
import { formatArabicDate, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '../lib/formatters';
import type { AiTaskBreakdown, Project, TaskPriority, TaskStatus, WorkflowTask } from '../lib/types';
import { StatusBadge } from '../components/StatusBadge';

interface WorkflowViewProps {
  searchQuery: string;
}

const COLUMNS: Array<{ id: TaskStatus; title: string }> = [
  { id: 'TODO', title: 'قيد الانتظار' },
  { id: 'IN_PROGRESS', title: 'جاري التنفيذ' },
  { id: 'CODE_REVIEW', title: 'مراجعة الكود' },
  { id: 'DONE', title: 'مكتمل' },
];

export function WorkflowView({ searchQuery }: WorkflowViewProps) {
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  // Deep Work Focus Timer State
  const [activeTimerTask, setActiveTimerTask] = useState<WorkflowTask | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savingFocus, setSavingFocus] = useState(false);

  // Create / Edit Modal
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formPriority, setFormPriority] = useState<TaskPriority>('HIGH');
  const [formStatus, setFormStatus] = useState<TaskStatus>('TODO');
  const [formHours, setFormHours] = useState('3');
  const [formDueDate, setFormDueDate] = useState('');
  const [formTags, setFormTags] = useState('Backend,TypeScript');
  const [submitting, setSubmitting] = useState(false);

  // AI Breakdown Modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiProjectId, setAiProjectId] = useState('');
  const [aiGoal, setAiGoal] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiTaskBreakdown | null>(null);

  const loadData = async () => {
    try {
      const [tasksRes, projectsRes] = await Promise.all([
        apiRequest<WorkflowTask[]>('/api/tasks'),
        apiRequest<Project[]>('/api/projects'),
      ]);
      setTasks(tasksRes);
      setProjects(projectsRes);
      if (projectsRes.length > 0) {
        setFormProjectId((prev) => prev || projectsRes[0].id);
        setAiProjectId((prev) => prev || projectsRes[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل المهام');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!timerRunning || !activeTimerTask) return;
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, activeTimerTask]);

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleStartFocus = (task: WorkflowTask) => {
    if (activeTimerTask && activeTimerTask.id === task.id) {
      setTimerRunning((prev) => !prev);
      return;
    }
    setActiveTimerTask(task);
    setElapsedSeconds(0);
    setTimerRunning(true);
    toast.success(`بدأت جلسة التركيز لمهمة "${task.title}"`);
  };

  const handleSaveFocusSession = async (overrideMinutes?: number) => {
    if (!activeTimerTask) return;
    const minutesToLog = overrideMinutes ?? Math.max(1, Math.round(elapsedSeconds / 60));
    setSavingFocus(true);
    try {
      const updated = await apiRequest<WorkflowTask>(`/api/tasks/${activeTimerTask.id}/focus`, {
        method: 'POST',
        body: JSON.stringify({ minutes: minutesToLog }),
      });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTimerRunning(false);
      setActiveTimerTask(null);
      setElapsedSeconds(0);
      toast.success(`تم تسجيل ${minutesToLog} دقيقة عمل عميق للمهمة`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ جلسة التركيز');
    } finally {
      setSavingFocus(false);
    }
  };

  const openCreateModal = () => {
    setEditingTaskId(null);
    setFormTitle('');
    setFormDesc('');
    setFormPriority('HIGH');
    setFormStatus('TODO');
    setFormHours('3');
    setFormDueDate('');
    setFormTags('Backend,TypeScript');
    if (projects.length > 0 && !formProjectId) {
      setFormProjectId(projects[0].id);
    }
    setShowTaskModal(true);
  };

  const openEditModal = (task: WorkflowTask) => {
    setEditingTaskId(task.id);
    setFormProjectId(task.projectId);
    setFormTitle(task.title);
    setFormDesc(task.description || '');
    setFormPriority(task.priority);
    setFormStatus(task.status);
    setFormHours(String(task.estimatedHours));
    setFormDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '');
    setFormTags(task.tags || '');
    setShowTaskModal(true);
  };

  const handleMoveStatus = async (task: WorkflowTask, nextStatus: TaskStatus) => {
    const previousTasks = tasks;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
    try {
      const updated = await apiRequest<WorkflowTask>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      toast.success(`نُقلت المهمة إلى "${TASK_STATUS_LABELS[nextStatus]}"`);
    } catch (err) {
      setTasks(previousTasks);
      toast.error(err instanceof Error ? err.message : 'تعذر تحديث حالة المهمة');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const previous = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (activeTimerTask?.id === taskId) {
      setActiveTimerTask(null);
      setTimerRunning(false);
    }
    try {
      await apiRequest(`/api/tasks/${taskId}`, { method: 'DELETE' });
      toast.success('تم حذف المهمة');
    } catch (err) {
      setTasks(previous);
      toast.error(err instanceof Error ? err.message : 'تعذر حذف المهمة');
    }
  };

  const handleSaveTask = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        projectId: formProjectId,
        title: formTitle,
        description: formDesc || null,
        priority: formPriority,
        status: formStatus,
        estimatedHours: Number(formHours) || 2,
        dueDate: formDueDate ? new Date(`${formDueDate}T17:00:00Z`).toISOString() : null,
        tags: formTags || null,
      };

      if (editingTaskId) {
        const updated = await apiRequest<WorkflowTask>(`/api/tasks/${editingTaskId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        toast.success('تم تحديث بيانات المهمة بنجاح');
      } else {
        const created = await apiRequest<WorkflowTask>('/api/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setTasks((prev) => [created, ...prev]);
        toast.success('تمت إضافة المهمة بنجاح');
      }
      setShowTaskModal(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ المهمة');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiBreakdown = async (e: FormEvent) => {
    e.preventDefault();
    setAiLoading(true);
    setAiResult(null);
    try {
      const result = await apiRequest<AiTaskBreakdown>('/api/ai/breakdown-task', {
        method: 'POST',
        body: JSON.stringify({ projectId: aiProjectId, goal: aiGoal }),
      });
      setAiResult(result);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تفكيك الهدف بالذكاء الاصطناعي');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddAiSubtasks = async () => {
    if (!aiResult) return;
    setAiLoading(true);
    try {
      const createdList: WorkflowTask[] = [];
      for (const sub of aiResult.subtasks) {
        const created = await apiRequest<WorkflowTask>('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            projectId: aiProjectId,
            title: sub.title,
            description: sub.description,
            priority: sub.priority,
            status: 'TODO',
            estimatedHours: sub.estimatedHours,
            tags: `${sub.layer},AI-Planned`,
          }),
        });
        createdList.push(created);
      }
      setTasks((prev) => [...createdList, ...prev]);
      setShowAiModal(false);
      setAiGoal('');
      setAiResult(null);
      toast.success(`تمت إضافة ${createdList.length} مهام فرعية إلى لوحة العمل`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ المهام المقترحة');
    } finally {
      setAiLoading(false);
    }
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredTasks = tasks.filter((t) => {
    const matchProject = projectFilter === 'ALL' || t.projectId === projectFilter;
    const matchPriority = priorityFilter === 'ALL' || t.priority === priorityFilter;
    const matchSearch =
      !normalizedSearch ||
      t.title.toLowerCase().includes(normalizedSearch) ||
      (t.tags || '').toLowerCase().includes(normalizedSearch) ||
      (t.projectName || '').toLowerCase().includes(normalizedSearch);
    return matchProject && matchPriority && matchSearch;
  });

  return (
    <div className="space-y-6">
      {/* Active Deep Work Focus Session Bar */}
      {activeTimerTask && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                جلسة عمل عميق قيد التتبع
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {activeTimerTask.title}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              dir="ltr"
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-base font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400"
            >
              {formatTimer(elapsedSeconds)}
            </span>

            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{timerRunning ? 'إيقاف مؤقت' : 'استئناف'}</span>
            </button>

            <button
              type="button"
              disabled={savingFocus}
              onClick={() => handleSaveFocusSession(25)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-500/40 bg-white dark:bg-slate-900 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
              title="تسجيل دورة بومودورو كاملة (25 دقيقة)"
            >
              <span>+25 دقيقة</span>
            </button>

            <button
              type="button"
              disabled={savingFocus}
              onClick={() => handleSaveFocusSession()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{savingFocus ? 'جاري الحفظ...' : 'حفظ الجلسة'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setActiveTimerTask(null);
                setElapsedSeconds(0);
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-rose-500"
              title="إلغاء الجلسة"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toolbar */}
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
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">كل الأولويات</option>
            <option value="URGENT">عاجلة</option>
            <option value="HIGH">عالية</option>
            <option value="MEDIUM">متوسطة</option>
            <option value="LOW">منخفضة</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAiModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>تفكيك ميزة بالذكاء الاصطناعي</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>مهمة جديدة</span>
          </button>
        </div>
      </div>

      {/* Kanban Board */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((c) => (
            <div key={c} className="h-96 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {COLUMNS.map((col, colIndex) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            const prevStatus = colIndex > 0 ? COLUMNS[colIndex - 1].id : null;
            const nextStatus = colIndex < COLUMNS.length - 1 ? COLUMNS[colIndex + 1].id : null;

            return (
              <div
                key={col.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{col.title}</h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                    لا توجد مهام في هذا العمود
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {colTasks.map((task) => {
                      const isOverdue =
                        Boolean(task.dueDate) &&
                        task.status !== 'DONE' &&
                        new Date(task.dueDate!).getTime() < Date.now();
                      const isTimerActive = activeTimerTask?.id === task.id;

                      return (
                        <div
                          key={task.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {task.title}
                            </h4>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditModal(task)}
                                className="p-1 text-slate-400 hover:text-indigo-500 rounded transition-colors"
                                title="تعديل المهمة"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors"
                                title="حذف المهمة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {task.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                              {task.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate max-w-[130px]">{task.projectName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{task.estimatedHours} س مقدرة</span>
                            {task.actualMinutes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums text-indigo-600 dark:text-indigo-400">
                                  {Math.round(task.actualMinutes)} د تركيز
                                </span>
                              </>
                            )}
                          </div>

                          {(task.dueDate || task.tags) && (
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              {task.dueDate && (
                                <span
                                  className={`inline-flex items-center gap-1 tabular-nums ${
                                    isOverdue
                                      ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  <Calendar className="w-3 h-3" />
                                  <span>{formatArabicDate(task.dueDate)}</span>
                                  {isOverdue && <span>(متأخر)</span>}
                                </span>
                              )}
                              {task.tags && (
                                <span dir="ltr" className="font-mono text-slate-400 truncate max-w-[140px]">
                                  {task.tags}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <StatusBadge
                              variant={task.priority}
                              label={TASK_PRIORITY_LABELS[task.priority]}
                            />
                            <div className="flex items-center gap-1">
                              {task.status !== 'DONE' && (
                                <button
                                  type="button"
                                  onClick={() => handleStartFocus(task)}
                                  className={`p-1.5 rounded-md border transition-colors ${
                                    isTimerActive
                                      ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                                      : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400'
                                  }`}
                                  title="بدء/إيقاف جلسة تركيز للمهمة"
                                >
                                  <Timer className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {prevStatus && (
                                <button
                                  type="button"
                                  onClick={() => handleMoveStatus(task, prevStatus)}
                                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  title={`نقل إلى ${TASK_STATUS_LABELS[prevStatus]}`}
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {nextStatus && (
                                <button
                                  type="button"
                                  onClick={() => handleMoveStatus(task, nextStatus)}
                                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                                  title={`تقدم إلى ${TASK_STATUS_LABELS[nextStatus]}`}
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingTaskId ? 'تعديل المهمة الهندسية' : 'إضافة مهمة تطوير جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTaskModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  المشروع
                </label>
                <select
                  required
                  value={formProjectId}
                  onChange={(e) => setFormProjectId(e.target.value)}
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
                  عنوان المهمة
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: تحسين استعلامات الفواتير وإضافة Caching"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  التفاصيل التقنية
                </label>
                <textarea
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="وصف المتطلبات ومعايير القبول..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الأولوية
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as TaskPriority)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="LOW">منخفضة</option>
                    <option value="MEDIUM">متوسطة</option>
                    <option value="HIGH">عالية</option>
                    <option value="URGENT">عاجلة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الحالة
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as TaskStatus)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="TODO">قيد الانتظار</option>
                    <option value="IN_PROGRESS">جاري التنفيذ</option>
                    <option value="CODE_REVIEW">مراجعة الكود</option>
                    <option value="DONE">مكتمل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الساعات المقدرة
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={formHours}
                    onChange={(e) => setFormHours(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الاستحقاق
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الوسوم التقنية
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formTags}
                    onChange={(e) => setFormTags(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTaskModal(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60"
                >
                  {submitting ? 'جاري الحفظ...' : editingTaskId ? 'حفظ التعديلات' : 'حفظ المهمة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Task Breakdown Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  تفكيك الميزات والمهام بالذكاء الاصطناعي
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAiBreakdown} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  المشروع المستهدف
                </label>
                <select
                  value={aiProjectId}
                  onChange={(e) => setAiProjectId(e.target.value)}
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
                  وصف الميزة أو المشكلة الهندسية
                </label>
                <textarea
                  rows={3}
                  required
                  value={aiGoal}
                  onChange={(e) => setAiGoal(e.target.value)}
                  placeholder="مثال: بناء نظام إشعارات فورية للطلبات عبر WebSockets مع حفظ السجل في قاعدة البيانات وتنبيهات البريد الإلكتروني"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={aiLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{aiLoading ? 'جاري تحليل وتقسيم المهام...' : 'توليد خطة التنفيذ التقنية'}</span>
              </button>
            </form>

            {aiResult && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{aiResult.parentTitle}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{aiResult.summary}</p>
                </div>

                <div className="space-y-2.5">
                  {aiResult.subtasks.map((sub, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {sub.title}
                        </span>
                        <span className="text-xs font-mono text-indigo-600 dark:text-indigo-400" dir="ltr">
                          {sub.layer} · {sub.estimatedHours}h
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{sub.description}</p>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleAddAiSubtasks}
                    disabled={aiLoading}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    إضافة جميع المهام ({aiResult.subtasks.length}) إلى لوحة العمل
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
