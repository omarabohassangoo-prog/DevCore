import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح'),
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'الاسم يجب أن يكون حرفين على الأقل').max(80),
  email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح'),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل'),
});

export const projectSchema = z.object({
  name: z.string().trim().min(2, 'اسم المشروع مطلوب').max(120),
  slug: z
    .string()
    .trim()
    .min(2, 'المعرف المختصر مطلوب')
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'المعرف المختصر يجب أن يحتوي على أحرف إنجليزية صغيرة وأرقام وشرطات فقط'),
  description: z.string().trim().max(500).optional().nullable(),
  repoUrl: z.string().trim().url('رابط المستودع غير صالح').optional().or(z.literal('')).nullable(),
  techStack: z.string().trim().max(200).optional().nullable(),
  environment: z.enum(['LOCAL', 'STAGING', 'PRODUCTION']).default('LOCAL'),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'ARCHIVED']).default('ACTIVE'),
});

export const taskSchema = z.object({
  projectId: z.string().min(1, 'يجب اختيار المشروع'),
  title: z.string().trim().min(3, 'عنوان المهمة يجب أن لا يقل عن 3 أحرف').max(180),
  description: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'CODE_REVIEW', 'DONE']).default('TODO'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  estimatedHours: z.coerce.number().min(0.5).max(120).default(2),
  tags: z.string().trim().max(150).optional().nullable(),
  dueDate: z.string().optional().nullable(),
});

export const focusSessionSchema = z.object({
  minutes: z.coerce.number().min(1, 'يجب أن لا تقل الجلسة عن دقيقة واحدة').max(480),
});

export const endpointSchema = z.object({
  projectId: z.string().min(1, 'يجب اختيار المشروع'),
  name: z.string().trim().min(2, 'اسم نقطة النهاية مطلوب').max(120),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  url: z.string().trim().url('يرجى إدخال رابط URL صحيح'),
  headersJson: z.string().default('{}'),
  bodyJson: z.string().optional().nullable(),
});

export const proxyRequestSchema = z.object({
  endpointId: z.string().optional(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  url: z.string().trim().url('الرابط غير صالح'),
  headers: z.record(z.string(), z.string()).default({}),
  body: z.string().optional().nullable(),
});

export const deploymentSchema = z.object({
  projectId: z.string().min(1, 'يجب اختيار المشروع'),
  version: z.string().trim().min(2, 'رقم الإصدار مطلوب').max(40),
  branch: z.string().trim().min(1, 'اسم الفرع مطلوب').max(80).default('main'),
  commitHash: z.string().trim().min(6, 'معرف Commit مطلوب').max(40),
  environment: z.enum(['LOCAL', 'STAGING', 'PRODUCTION']).default('PRODUCTION'),
  status: z.enum(['SUCCESS', 'FAILED', 'BUILDING', 'ROLLED_BACK']).default('SUCCESS'),
  durationSec: z.coerce.number().int().min(1).max(3600).default(45),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const logSchema = z.object({
  projectId: z.string().min(1, 'المشروع مطلوب'),
  traceId: z.string().trim().min(4).max(80),
  level: z.enum(['INFO', 'WARN', 'ERROR', 'CRITICAL']),
  serviceName: z.string().trim().min(2).max(80),
  message: z.string().trim().min(2).max(1000),
  metadataJson: z.string().optional().nullable(),
});

export const secretSchema = z.object({
  projectId: z.string().min(1, 'المشروع مطلوب'),
  key: z
    .string()
    .trim()
    .min(2, 'اسم المتغير مطلوب')
    .max(100)
    .regex(/^[A-Z0-9_]+$/, 'اسم المتغير يجب أن يكون بأحرف كبيرة وأرقام وشرطة سفلية فقط'),
  value: z.string().min(1, 'قيمة المتغير مطلوبة').max(4000),
  environment: z.enum(['DEVELOPMENT', 'STAGING', 'PRODUCTION']).default('DEVELOPMENT'),
});

export const alertSchema = z.object({
  projectId: z.string().min(1, 'المشروع مطلوب'),
  title: z.string().trim().min(3, 'عنوان التنبيه مطلوب').max(180),
  description: z.string().trim().max(1000).optional().nullable(),
  priority: z.enum(['P1', 'P2', 'P3', 'P4']).default('P2'),
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).default('OPEN'),
});

export const integrationSchema = z.object({
  projectId: z.string().optional().nullable(),
  name: z.string().trim().min(2, 'اسم الأداة مطلوب').max(100),
  provider: z.string().trim().min(2, 'المزود مطلوب').max(60),
  category: z.enum(['CI_CD', 'GIT', 'MONITORING', 'CONTAINER', 'NOTIFICATIONS']),
  endpointUrl: z.string().trim().url('الرابط غير صالح').optional().or(z.literal('')).nullable(),
});

export const webhookIngestSchema = z.object({
  integrationId: z.string().min(1, 'يجب اختيار الأداة المتكاملة'),
  eventType: z.enum(['DEPLOYMENT_SUCCESS', 'DEPLOYMENT_FAILED', 'SENTRY_ERROR', 'PROMETHEUS_ALERT']),
  summary: z.string().trim().min(3, 'ملخص الحدث مطلوب').max(300),
});

export const aiTaskBreakdownInputSchema = z.object({
  projectId: z.string().min(1, 'يرجى اختيار المشروع'),
  goal: z.string().trim().min(6, 'يرجى كتابة وصف واضح للمهمة أو الميزة (6 أحرف على الأقل)').max(1500),
});
