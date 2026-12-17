import { GoogleGenAI } from '@google/genai';
import { db, createId } from './db.ts';
import type { AiProductivityReport, AiTaskBreakdown, SystemLog } from '../src/lib/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'مفتاح Gemini API غير مهيأ حالياً. يرجى التحقق من إضافته في لوحة Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleGeminiError(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
    throw new Error('تعذر التحقق من مفتاح Gemini API. يرجى مراجعة المفتاح في Settings > Secrets.');
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    throw new Error('تم تجاوز حد الاستخدام المسموح حالياً لخدمة الذكاء الاصطناعي. يرجى المحاولة لاحقاً.');
  }
  throw new Error(message || 'حدث خطأ أثناء الاتصال بخدمة الذكاء الاصطناعي');
}

export async function analyzeProductivityAndPlan(userId: string): Promise<AiProductivityReport> {
  const projects = db
    .prepare('SELECT id, name, environment, status FROM projects')
    .all() as Array<{ id: string; name: string; environment: string; status: string }>;

  const tasks = db
    .prepare(
      `SELECT t.id, t.title, t.status, t.priority, t.estimated_hours as estimatedHours,
              t.actual_minutes as actualMinutes, t.focus_sessions_count as focusSessionsCount,
              t.due_date as dueDate, p.name as projectName
       FROM workflow_tasks t
       JOIN projects p ON p.id = t.project_id`
    )
    .all() as Array<{
      id: string;
      title: string;
      status: string;
      priority: string;
      estimatedHours: number;
      actualMinutes: number;
      focusSessionsCount: number;
      dueDate: string | null;
      projectName: string;
    }>;

  const deployments = db
    .prepare('SELECT version, environment, status, duration_sec as durationSec FROM deployments ORDER BY created_at DESC LIMIT 12')
    .all() as Array<{ version: string; environment: string; status: string; durationSec: number }>;

  const alerts = db
    .prepare('SELECT title, priority, status FROM alerts WHERE status != ? ORDER BY priority ASC')
    .all('RESOLVED') as Array<{ title: string; priority: string; status: string }>;

  const recentErrors = db
    .prepare(
      `SELECT level, service_name as serviceName, message
       FROM system_logs
       WHERE level IN ('ERROR', 'CRITICAL', 'WARN')
       ORDER BY created_at DESC
       LIMIT 8`
    )
    .all() as Array<{ level: string; serviceName: string; message: string }>;

  const endpoints = db
    .prepare('SELECT name, avg_latency_ms as avgLatencyMs, last_status as lastStatus FROM api_endpoints')
    .all() as Array<{ name: string; avgLatencyMs: number; lastStatus: number | null }>;

  const contextPayload = {
    projects,
    tasks,
    deployments,
    openAlerts: alerts,
    recentErrorLogs: recentErrors,
    apiEndpoints: endpoints,
  };

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'أنت مستشار هندسي ذكي لمطور Senior Full Stack عربي. قم بتحليل بيانات المهام، عمليات النشر، التنبيهات، وزمن استجابة الـ API لتقديم تقرير إنتاجية دقيق وخطة تركيز يومية عملية باللغة العربية الفصحى التقنية الواضحة. اجعل كل التوصيات مرتبطة بالبيانات الفعلية المرسلة دون اختلاق أرقام أو مشاريع غير موجودة.',
      input: `قم بتحليل حالة بيئة العمل التالية وإعداد تقرير الإنتاجية وخطة التركيز اليومية:\n${JSON.stringify(contextPayload)}`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            efficiencyScore: {
              type: 'integer',
              description: 'درجة كفاءة الإنتاجية الهندسية من 0 إلى 100 بناءً على نسبة إنجاز المهام واستقرار النشر والتنبيهات المفتوحة',
            },
            summary: {
              type: 'string',
              description: 'ملخص تنفيذي واضح لحالة الإنتاجية والأداء الحالي في 2-3 جمل',
            },
            strengths: {
              type: 'array',
              items: { type: 'string' },
              description: '3 نقاط قوة بارزة في سير العمل الحالي',
            },
            bottlenecks: {
              type: 'array',
              items: { type: 'string' },
              description: '3 اختناقات أو مخاطر تقنية مكتشفة من البيانات',
            },
            recommendations: {
              type: 'array',
              items: { type: 'string' },
              description: '3-4 توصيات هندسية عملية وقابلة للتنفيذ فوراً',
            },
            dailyFocusPlan: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  taskId: { type: 'string' },
                  title: { type: 'string' },
                  priority: { type: 'string' },
                  suggestedSlot: { type: 'string', description: 'مثال: 09:00 - 11:00 صباحاً' },
                  reason: { type: 'string' },
                },
                required: ['title', 'priority', 'suggestedSlot', 'reason'],
              },
              description: 'أهم 3 إلى 4 مهام مقترحة للتركيز اليوم مرتبة حسب الأولوية الهندسية',
            },
          },
          required: ['efficiencyScore', 'summary', 'strengths', 'bottlenecks', 'recommendations', 'dailyFocusPlan'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      throw new Error('لم يتم استلام استجابة صالحة من نموذج الذكاء الاصطناعي');
    }

    const parsed = JSON.parse(rawJson) as Omit<AiProductivityReport, 'id' | 'createdAt'>;
    const report: AiProductivityReport = {
      id: createId('air'),
      efficiencyScore: Math.max(0, Math.min(100, Math.round(parsed.efficiencyScore))),
      summary: parsed.summary,
      strengths: parsed.strengths.slice(0, 5),
      bottlenecks: parsed.bottlenecks.slice(0, 5),
      recommendations: parsed.recommendations.slice(0, 5),
      dailyFocusPlan: parsed.dailyFocusPlan.slice(0, 5),
      createdAt: new Date().toISOString(),
    };

    db.prepare(
      `INSERT INTO ai_reports (id, user_id, efficiency_score, report_json, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(report.id, userId, report.efficiencyScore, JSON.stringify(report), report.createdAt);

    return report;
  } catch (err) {
    handleGeminiError(err);
  }
}

export function isAutoAnalyzeEnabled(userId: string): boolean {
  const pref = db
    .prepare('SELECT auto_analyze_enabled as enabled FROM user_preferences WHERE user_id = ?')
    .get(userId) as { enabled: number } | undefined;
  return pref ? pref.enabled === 1 : true;
}

export function triggerBackgroundAutoAnalyze(userId: string): void {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || !isAutoAnalyzeEnabled(userId)) {
    return;
  }
  analyzeProductivityAndPlan(userId).catch(() => {
    // Non-blocking background refresh; manual trigger surfaces full diagnostics
  });
}

export async function breakdownTaskWithAi(
  goal: string,
  projectName: string,
  techStack: string | null
): Promise<AiTaskBreakdown> {
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'أنت مهندس برمجيات معماري (Principal Full Stack Architect). مهمتك تفكيك الأهداف البرمجية إلى مهام فرعية دقيقة وقابلة للتنفيذ عبر طبقات النظام (Backend, Frontend, Database, DevOps, Testing) باللغة العربية التقنية.',
      input: `المشروع: ${projectName}\nالتقنيات المستخدمة: ${techStack || 'TypeScript, React, Node.js, SQL'}\nالهدف المطلوب تفكيكه: ${goal}`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            parentTitle: { type: 'string' },
            summary: { type: 'string' },
            subtasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] },
                  estimatedHours: { type: 'number' },
                  layer: { type: 'string', enum: ['Backend', 'Frontend', 'Database', 'DevOps', 'Testing'] },
                },
                required: ['title', 'description', 'priority', 'estimatedHours', 'layer'],
              },
            },
          },
          required: ['parentTitle', 'summary', 'subtasks'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      throw new Error('لم يتم استلام مخرجات صالحة من الذكاء الاصطناعي');
    }
    return JSON.parse(rawJson) as AiTaskBreakdown;
  } catch (err) {
    handleGeminiError(err);
  }
}

export async function diagnoseLogWithAi(log: SystemLog): Promise<{
  probableCause: string;
  impact: string;
  fixSteps: string[];
}> {
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'أنت خبير تشخيص أعطال الأنظمة الموزعة (SRE). حلل سجل الخطأ التالي وقدّم السبب الجذري المحتمل والأثر وخطوات المعالجة العملية بالعربية.',
      input: JSON.stringify({
        level: log.level,
        serviceName: log.serviceName,
        traceId: log.traceId,
        message: log.message,
        metadata: log.metadataJson,
      }),
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            probableCause: { type: 'string' },
            impact: { type: 'string' },
            fixSteps: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['probableCause', 'impact', 'fixSteps'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      throw new Error('لم يتم استلام تشخيص صالح');
    }
    return JSON.parse(rawJson) as { probableCause: string; impact: string; fixSteps: string[] };
  } catch (err) {
    handleGeminiError(err);
  }
}
