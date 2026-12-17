export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatArabicDate(isoString: string | null | undefined): string {
  if (!isoString) return 'غير محدد';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'غير محدد';
  return new Intl.DateTimeFormat('ar-SA', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return 'لم يُسجّل بعد';
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `منذ ${diffHours} ساعة`;
  const diffDays = Math.round(diffHours / 24);
  return `منذ ${diffDays} يوم`;
}

export const ENVIRONMENT_LABELS: Record<string, string> = {
  LOCAL: 'محلي',
  DEVELOPMENT: 'التطوير',
  STAGING: 'التجريبي',
  PRODUCTION: 'الإنتاج',
};

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'نشط',
  MAINTENANCE: 'صيانة',
  ARCHIVED: 'مؤرشف',
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  TODO: 'قيد الانتظار',
  IN_PROGRESS: 'جاري التنفيذ',
  CODE_REVIEW: 'مراجعة الكود',
  DONE: 'مكتمل',
};

export const TASK_PRIORITY_LABELS: Record<string, string> = {
  LOW: 'منخفضة',
  MEDIUM: 'متوسطة',
  HIGH: 'عالية',
  URGENT: 'عاجلة',
};

export const DEPLOY_STATUS_LABELS: Record<string, string> = {
  SUCCESS: 'ناجح',
  FAILED: 'فاشل',
  BUILDING: 'قيد البناء',
  ROLLED_BACK: 'تم التراجع',
};

export const ALERT_STATUS_LABELS: Record<string, string> = {
  OPEN: 'مفتوح',
  ACKNOWLEDGED: 'تم الاستلام',
  RESOLVED: 'تم الحل',
};

export const INTEGRATION_CATEGORY_LABELS: Record<string, string> = {
  CI_CD: 'التكامل والنشر المستمر',
  GIT: 'مستودعات Git',
  MONITORING: 'المراقبة والقياس',
  CONTAINER: 'الحاويات',
  NOTIFICATIONS: 'التنبيهات الفورية',
};
