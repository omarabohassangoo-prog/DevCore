import {
  Activity,
  BellRing,
  Boxes,
  Database,
  FileSearch,
  FolderGit2,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  Rocket,
  ScrollText,
  Webhook,
  X,
} from 'lucide-react';
import { cn } from '../lib/formatters';

export type NavRoute =
  | 'overview'
  | 'workflow'
  | 'projects'
  | 'api-hub'
  | 'deployments'
  | 'integrations'
  | 'logs'
  | 'alerts'
  | 'secrets'
  | 'database'
  | 'audit';

interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  openAlertsCount: number;
}

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'لوحة القيادة الذكية', icon: LayoutDashboard },
  { id: 'workflow', label: 'المهام وسير العمل', icon: ListTodo },
  { id: 'projects', label: 'إدارة المشاريع', icon: FolderGit2 },
  { id: 'api-hub', label: 'مركز اختبار الـ API', icon: Webhook },
  { id: 'deployments', label: 'مركز النشر والتراجع', icon: Rocket },
  { id: 'integrations', label: 'تكامل أدوات التطوير', icon: Boxes },
  { id: 'logs', label: 'السجلات المركزية', icon: ScrollText },
  { id: 'alerts', label: 'التنبيهات والحوادث', icon: BellRing },
  { id: 'secrets', label: 'خزنة متغيرات البيئة', icon: KeyRound },
  { id: 'database', label: 'صحة قاعدة البيانات', icon: Database },
  { id: 'audit', label: 'سجل التدقيق', icon: FileSearch },
];

export function Sidebar({
  activeRoute,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  openAlertsCount,
}: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={cn(
          'fixed top-0 right-0 z-50 h-screen w-64 border-s border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-transform duration-200 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        )}
      >
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              DevCore
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="إغلاق القائمة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={cn(
                  'w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0',
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'alerts' && openAlertsCount > 0 && (
                  <span
                    className={cn(
                      'text-xs font-mono tabular-nums px-1.5 py-0.5 rounded-md',
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          مساحة عمل هندسية موحدة
        </div>
      </aside>
    </>
  );
}
