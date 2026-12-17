import { useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { apiRequest, setAuthToken } from './lib/api';
import type { Alert, UserProfile } from './lib/types';
import { Sidebar, type NavRoute } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginView } from './components/LoginView';
import { OverviewView } from './views/OverviewView';
import { WorkflowView } from './views/WorkflowView';
import { ProjectsView } from './views/ProjectsView';
import { ApiHubView } from './views/ApiHubView';
import { DeploymentsView } from './views/DeploymentsView';
import { IntegrationsView } from './views/IntegrationsView';
import { LogsView } from './views/LogsView';
import { SecretsView } from './views/SecretsView';
import { AlertsView } from './views/AlertsView';
import { DatabaseHealthView } from './views/DatabaseHealthView';
import { AuditView } from './views/AuditView';

const ROUTE_TITLES: Record<NavRoute, string> = {
  overview: 'لوحة القيادة الذكية وتحليل الأداء',
  workflow: 'إدارة المهام اليومية وسير العمل',
  projects: 'إدارة المشاريع البرمجية',
  'api-hub': 'مركز اختبار نقاط الـ API',
  deployments: 'مركز النشر والتراجع الفوري',
  integrations: 'تكامل أدوات التطوير التلقائي',
  logs: 'السجلات المركزية ومشخص الأعطال',
  alerts: 'إدارة التنبيهات والحوادث',
  secrets: 'خزنة متغيرات البيئة المشفرة',
  database: 'مراقب صحة قاعدة البيانات (SQLite)',
  audit: 'سجل التدقيق والامتثال',
};

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeRoute, setActiveRoute] = useState<NavRoute>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openAlertsCount, setOpenAlertsCount] = useState(0);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    apiRequest<UserProfile>('/api/auth/me')
      .then((me) => setUser(me))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    apiRequest<Alert[]>('/api/alerts')
      .then((alerts) => {
        setOpenAlertsCount(alerts.filter((a) => a.status !== 'RESOLVED').length);
      })
      .catch(() => {});
  }, [user, activeRoute]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    setAuthToken(null);
    setUser(null);
    toast.success('تم تسجيل الخروج بنجاح');
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm text-slate-500 dark:text-slate-400">جاري تهيئة مساحة العمل...</div>
      </div>
    );
  }

  return (
    <>
      <Toaster position="bottom-left" dir="rtl" richColors theme={isDark ? 'dark' : 'light'} />
      {!user ? (
        <LoginView onAuthenticated={(loggedInUser) => setUser(loggedInUser)} />
      ) : (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <Sidebar
            activeRoute={activeRoute}
            onNavigate={setActiveRoute}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            openAlertsCount={openAlertsCount}
          />

          <div className="lg:pr-64 min-h-screen flex flex-col">
            <Header
              pageTitle={ROUTE_TITLES[activeRoute]}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
              user={user}
              onLogout={handleLogout}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />

            <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
              {activeRoute === 'overview' && (
                <OverviewView isDark={isDark} searchQuery={searchQuery} onNavigate={setActiveRoute} />
              )}
              {activeRoute === 'workflow' && <WorkflowView searchQuery={searchQuery} />}
              {activeRoute === 'projects' && (
                <ProjectsView searchQuery={searchQuery} onNavigate={setActiveRoute} />
              )}
              {activeRoute === 'api-hub' && <ApiHubView />}
              {activeRoute === 'deployments' && <DeploymentsView />}
              {activeRoute === 'integrations' && <IntegrationsView />}
              {activeRoute === 'logs' && <LogsView searchQuery={searchQuery} />}
              {activeRoute === 'alerts' && <AlertsView />}
              {activeRoute === 'secrets' && <SecretsView />}
              {activeRoute === 'database' && <DatabaseHealthView />}
              {activeRoute === 'audit' && <AuditView />}
            </main>
          </div>
        </div>
      )}
    </>
  );
}
