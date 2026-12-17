import crypto from 'node:crypto';
import fs from 'node:fs';
import type { SQLInputValue } from 'node:sqlite';
import { Router } from 'express';
import { db, createId, writeAuditLog, DB_FILE_PATH } from '../db.ts';
import {
  clearAuthCookie,
  hashPassword,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth.ts';
import { decryptSecret, encryptSecret, maskSecret } from '../crypto.ts';
import {
  aiTaskBreakdownInputSchema,
  alertSchema,
  deploymentSchema,
  endpointSchema,
  focusSessionSchema,
  integrationSchema,
  loginSchema,
  logSchema,
  projectSchema,
  registerSchema,
  secretSchema,
  taskSchema,
  webhookIngestSchema,
} from '../../src/lib/validators.ts';
import {
  analyzeProductivityAndPlan,
  breakdownTaskWithAi,
  diagnoseLogWithAi,
  isAutoAnalyzeEnabled,
  triggerBackgroundAutoAnalyze,
} from '../ai.ts';
import type { AiProductivityReport, SystemLog } from '../../src/lib/types.ts';

export const apiRouter = Router();

// ==================== AUTH ====================
apiRouter.post('/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const user = db
    .prepare('SELECT id, name, email, password_hash as passwordHash, role, created_at as createdAt FROM users WHERE email = ?')
    .get(parsed.data.email.toLowerCase()) as
    | { id: string; name: string; email: string; passwordHash: string; role: 'ADMIN' | 'SENIOR_DEV' | 'DEVOPS' | 'VIEWER'; createdAt: string }
    | undefined;

  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    return;
  }

  const token = await signAuthToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  setAuthCookie(res, req, token);

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    },
  });
});

apiRouter.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ success: false, error: 'هذا البريد الإلكتروني مسجل مسبقاً' });
    return;
  }

  const userId = createId('usr');
  const passwordHash = await hashPassword(parsed.data.password);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, parsed.data.name, email, passwordHash, 'SENIOR_DEV', createdAt);

  const token = await signAuthToken({
    sub: userId,
    email,
    name: parsed.data.name,
    role: 'SENIOR_DEV',
  });
  setAuthCookie(res, req, token);

  res.status(201).json({
    success: true,
    data: {
      token,
      user: {
        id: userId,
        name: parsed.data.name,
        email,
        role: 'SENIOR_DEV',
        createdAt,
      },
    },
  });
});

apiRouter.post('/auth/demo-login', async (req, res) => {
  const user = db
    .prepare('SELECT id, name, email, role, created_at as createdAt FROM users WHERE id = ?')
    .get('usr_senior_dev_01') as
    | { id: string; name: string; email: string; role: 'ADMIN' | 'SENIOR_DEV' | 'DEVOPS' | 'VIEWER'; createdAt: string }
    | undefined;

  if (!user) {
    res.status(404).json({ success: false, error: 'حساب العرض التجريبي غير متوفر' });
    return;
  }

  const token = await signAuthToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  setAuthCookie(res, req, token);

  res.json({
    success: true,
    data: { token, user },
  });
});

apiRouter.post('/auth/logout', (req, res) => {
  clearAuthCookie(res, req);
  res.json({ success: true, data: { loggedOut: true } });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = db
    .prepare('SELECT id, name, email, role, created_at as createdAt FROM users WHERE id = ?')
    .get(req.user!.sub);
  if (!user) {
    res.status(404).json({ success: false, error: 'المستخدم غير موجود' });
    return;
  }
  res.json({ success: true, data: user });
});

// ==================== DASHBOARD STATS ====================
apiRouter.get('/dashboard/stats', requireAuth, (req: AuthenticatedRequest, res) => {
  const activeProjectsCount = (
    db.prepare("SELECT COUNT(*) as c FROM projects WHERE status = 'ACTIVE'").get() as { c: number }
  ).c;

  const latencyRow = db
    .prepare('SELECT AVG(avg_latency_ms) as avgMs FROM api_endpoints WHERE avg_latency_ms > 0')
    .get() as { avgMs: number | null };
  const avgLatencyMs = Math.round(latencyRow.avgMs || 0);

  const deployStats = db
    .prepare('SELECT status, COUNT(*) as count FROM deployments GROUP BY status')
    .all() as Array<{ status: string; count: number }>;

  const totalDeploys = deployStats.reduce((sum, item) => sum + item.count, 0);
  const successDeploys = deployStats.find((s) => s.status === 'SUCCESS')?.count || 0;
  const deploySuccessRate = totalDeploys > 0 ? Math.round((successDeploys / totalDeploys) * 100) : 100;

  const openCriticalAlertsCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM alerts WHERE status != 'RESOLVED' AND priority IN ('P1', 'P2')")
      .get() as { c: number }
  ).c;

  const taskRows = db
    .prepare('SELECT status, COUNT(*) as count FROM workflow_tasks GROUP BY status')
    .all() as Array<{ status: string; count: number }>;

  const focusRow = db
    .prepare('SELECT COALESCE(SUM(actual_minutes), 0) as totalFocus FROM workflow_tasks')
    .get() as { totalFocus: number };

  const mapTaskCount = (status: string) => taskRows.find((r) => r.status === status)?.count || 0;
  const todo = mapTaskCount('TODO');
  const inProgress = mapTaskCount('IN_PROGRESS');
  const codeReview = mapTaskCount('CODE_REVIEW');
  const done = mapTaskCount('DONE');
  const totalTasks = todo + inProgress + codeReview + done;
  const completionRate = totalTasks > 0 ? Math.round((done / totalTasks) * 100) : 0;

  // Real 7-day SQLite aggregation for completed tasks & log error ratio
  const doneByDayRows = db
    .prepare(
      `SELECT substr(updated_at, 1, 10) as dayKey, COUNT(*) as count
       FROM workflow_tasks
       WHERE status = 'DONE'
       GROUP BY dayKey`
    )
    .all() as Array<{ dayKey: string; count: number }>;

  const logsByDayRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as dayKey,
              COUNT(*) as totalCount,
              SUM(CASE WHEN level IN ('ERROR', 'CRITICAL') THEN 1 ELSE 0 END) as errCount
       FROM system_logs
       GROUP BY dayKey`
    )
    .all() as Array<{ dayKey: string; totalCount: number; errCount: number }>;

  const doneMap = new Map(doneByDayRows.map((r) => [r.dayKey, r.count]));
  const logsMap = new Map(logsByDayRows.map((r) => [r.dayKey, r]));
  const baseLatency = avgLatencyMs || 115;

  const latencySeries = Array.from({ length: 7 }, (_, idx) => {
    const offset = 6 - idx;
    const dateObj = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
    const dayKey = dateObj.toISOString().slice(0, 10);
    const dayLabel = new Intl.DateTimeFormat('ar-SA', { weekday: 'short' }).format(dateObj);
    const logStats = logsMap.get(dayKey);
    const errRate =
      logStats && logStats.totalCount > 0
        ? Number(((logStats.errCount / logStats.totalCount) * 10).toFixed(1))
        : 0;
    const dailyLatency = logStats ? Math.round(baseLatency + logStats.errCount * 18) : baseLatency;
    return {
      day: dayLabel,
      latencyMs: dailyLatency,
      errorRate: errRate,
      tasksCompleted: doneMap.get(dayKey) || 0,
    };
  });

  const statusLabels: Record<string, string> = {
    SUCCESS: 'ناجح',
    FAILED: 'فاشل',
    ROLLED_BACK: 'متراجع عنه',
    BUILDING: 'قيد البناء',
  };

  const deploymentsBreakdown = ['SUCCESS', 'FAILED', 'ROLLED_BACK', 'BUILDING'].map((st) => ({
    name: statusLabels[st],
    status: st as 'SUCCESS' | 'FAILED' | 'ROLLED_BACK' | 'BUILDING',
    count: deployStats.find((d) => d.status === st)?.count || 0,
  }));

  const recentLogs = db
    .prepare(
      `SELECT l.id, l.project_id as projectId, p.name as projectName, l.trace_id as traceId,
              l.level, l.service_name as serviceName, l.message, l.metadata_json as metadataJson, l.created_at as createdAt
       FROM system_logs l
       JOIN projects p ON p.id = l.project_id
       ORDER BY l.created_at DESC
       LIMIT 6`
    )
    .all();

  const priorityTasks = db
    .prepare(
      `SELECT t.id, t.project_id as projectId, p.name as projectName, t.assignee_id as assigneeId,
              t.title, t.description, t.status, t.priority, t.estimated_hours as estimatedHours,
              t.actual_minutes as actualMinutes, t.focus_sessions_count as focusSessionsCount,
              t.tags, t.due_date as dueDate, t.created_at as createdAt, t.updated_at as updatedAt
       FROM workflow_tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.status != 'DONE'
       ORDER BY CASE t.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END, t.created_at DESC
       LIMIT 6`
    )
    .all();

  const latestReportRow = db
    .prepare('SELECT report_json as reportJson FROM ai_reports ORDER BY created_at DESC LIMIT 1')
    .get() as { reportJson: string } | undefined;

  const latestAiReport: AiProductivityReport | null = latestReportRow
    ? (JSON.parse(latestReportRow.reportJson) as AiProductivityReport)
    : null;

  res.json({
    success: true,
    data: {
      activeProjectsCount,
      avgLatencyMs,
      deploySuccessRate,
      openCriticalAlertsCount,
      autoAnalyzeEnabled: isAutoAnalyzeEnabled(req.user!.sub),
      tasksSummary: {
        total: totalTasks,
        todo,
        inProgress,
        codeReview,
        done,
        completionRate,
        totalFocusMinutes: Math.round(focusRow.totalFocus),
      },
      latencySeries,
      deploymentsBreakdown,
      recentLogs,
      priorityTasks,
      latestAiReport,
    },
  });
});

// ==================== PROJECTS ====================
apiRouter.get('/projects', requireAuth, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const env = typeof req.query.environment === 'string' ? req.query.environment : 'ALL';

  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.slug, p.description, p.repo_url as repoUrl, p.tech_stack as techStack,
              p.environment, p.status, p.owner_id as ownerId, p.created_at as createdAt, p.updated_at as updatedAt,
              (SELECT COUNT(*) FROM workflow_tasks wt WHERE wt.project_id = p.id AND wt.status != 'DONE') as taskCount,
              (SELECT COUNT(*) FROM alerts al WHERE al.project_id = p.id AND al.status != 'RESOLVED') as openAlertsCount,
              (SELECT d.status FROM deployments d WHERE d.project_id = p.id ORDER BY d.created_at DESC LIMIT 1) as lastDeploymentStatus
       FROM projects p
       ORDER BY p.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = rows.filter((p) => {
    const matchesEnv = env === 'ALL' || p.environment === env;
    const matchesSearch =
      !search ||
      String(p.name).toLowerCase().includes(search) ||
      String(p.techStack || '').toLowerCase().includes(search) ||
      String(p.slug).toLowerCase().includes(search);
    return matchesEnv && matchesSearch;
  });

  res.json({ success: true, data: filtered });
});

apiRouter.post('/projects', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const dup = db.prepare('SELECT id FROM projects WHERE slug = ?').get(parsed.data.slug);
  if (dup) {
    res.status(409).json({ success: false, error: 'المعرف المختصر (slug) مستخدم لمشروع آخر' });
    return;
  }

  const id = createId('prj');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO projects (id, name, slug, description, repo_url, tech_stack, environment, status, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.name,
    parsed.data.slug,
    parsed.data.description ?? null,
    parsed.data.repoUrl || null,
    parsed.data.techStack ?? null,
    parsed.data.environment,
    parsed.data.status,
    req.user!.sub,
    now,
    now
  );

  writeAuditLog(req.user!.sub, 'PROJECT_CREATED', 'Project', id, `إنشاء مشروع: ${parsed.data.name}`);
  const created = db
    .prepare(
      `SELECT id, name, slug, description, repo_url as repoUrl, tech_stack as techStack,
              environment, status, owner_id as ownerId, created_at as createdAt, updated_at as updatedAt
       FROM projects WHERE id = ?`
    )
    .get(id);
  res.status(201).json({ success: true, data: created });
});

apiRouter.patch('/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT id FROM projects WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'المشروع غير موجود' });
    return;
  }

  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const current = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id) as Record<string, string | null>;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE projects
     SET name = ?, slug = ?, description = ?, repo_url = ?, tech_stack = ?, environment = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    parsed.data.name ?? current.name,
    parsed.data.slug ?? current.slug,
    parsed.data.description !== undefined ? parsed.data.description : current.description,
    parsed.data.repoUrl !== undefined ? parsed.data.repoUrl || null : current.repo_url,
    parsed.data.techStack !== undefined ? parsed.data.techStack : current.tech_stack,
    parsed.data.environment ?? current.environment,
    parsed.data.status ?? current.status,
    now,
    req.params.id
  );

  writeAuditLog(req.user!.sub, 'PROJECT_UPDATED', 'Project', req.params.id, `تحديث مشروع ${parsed.data.name ?? current.name}`);
  const updated = db
    .prepare(
      `SELECT id, name, slug, description, repo_url as repoUrl, tech_stack as techStack,
              environment, status, owner_id as ownerId, created_at as createdAt, updated_at as updatedAt
       FROM projects WHERE id = ?`
    )
    .get(req.params.id);
  res.json({ success: true, data: updated });
});

apiRouter.delete('/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT id, name FROM projects WHERE id = ?').get(req.params.id) as
    | { id: string; name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'المشروع غير موجود' });
    return;
  }
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
  writeAuditLog(req.user!.sub, 'PROJECT_DELETED', 'Project', existing.id, `حذف مشروع: ${existing.name}`);
  res.json({ success: true, data: { id: existing.id } });
});

// ==================== WORKFLOW TASKS ====================
apiRouter.get('/tasks', requireAuth, (req, res) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : 'ALL';
  const priority = typeof req.query.priority === 'string' ? req.query.priority : 'ALL';

  const rows = db
    .prepare(
      `SELECT t.id, t.project_id as projectId, p.name as projectName, t.assignee_id as assigneeId,
              u.name as assigneeName, t.title, t.description, t.status, t.priority,
              t.estimated_hours as estimatedHours, t.actual_minutes as actualMinutes,
              t.focus_sessions_count as focusSessionsCount, t.tags, t.due_date as dueDate,
              t.created_at as createdAt, t.updated_at as updatedAt
       FROM workflow_tasks t
       JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assignee_id
       ORDER BY CASE t.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END, t.updated_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = rows.filter((t) => {
    const matchProject = projectId === 'ALL' || t.projectId === projectId;
    const matchPriority = priority === 'ALL' || t.priority === priority;
    return matchProject && matchPriority;
  });

  res.json({ success: true, data: filtered });
});

apiRouter.post('/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const projectExists = db.prepare('SELECT id FROM projects WHERE id = ?').get(parsed.data.projectId);
  if (!projectExists) {
    res.status(404).json({ success: false, error: 'المشروع المحدد غير موجود' });
    return;
  }

  const id = createId('tsk');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO workflow_tasks (id, project_id, assignee_id, title, description, status, priority, estimated_hours, actual_minutes, focus_sessions_count, tags, due_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.projectId,
    req.user!.sub,
    parsed.data.title,
    parsed.data.description ?? null,
    parsed.data.status,
    parsed.data.priority,
    parsed.data.estimatedHours,
    parsed.data.tags ?? null,
    parsed.data.dueDate ?? null,
    now,
    now
  );

  writeAuditLog(req.user!.sub, 'TASK_CREATED', 'WorkflowTask', id, parsed.data.title);
  const created = db
    .prepare(
      `SELECT t.id, t.project_id as projectId, p.name as projectName, t.assignee_id as assigneeId,
              u.name as assigneeName, t.title, t.description, t.status, t.priority,
              t.estimated_hours as estimatedHours, t.actual_minutes as actualMinutes,
              t.focus_sessions_count as focusSessionsCount, t.tags, t.due_date as dueDate,
              t.created_at as createdAt, t.updated_at as updatedAt
       FROM workflow_tasks t
       JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.id = ?`
    )
    .get(id);
  res.status(201).json({ success: true, data: created });
});

apiRouter.patch('/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT * FROM workflow_tasks WHERE id = ?').get(req.params.id) as
    | Record<string, SQLInputValue>
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'المهمة غير موجودة' });
    return;
  }

  const parsed = taskSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE workflow_tasks
     SET project_id = ?, title = ?, description = ?, status = ?, priority = ?, estimated_hours = ?, tags = ?, due_date = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    parsed.data.projectId ?? existing.project_id,
    parsed.data.title ?? existing.title,
    parsed.data.description !== undefined ? parsed.data.description : existing.description,
    parsed.data.status ?? existing.status,
    parsed.data.priority ?? existing.priority,
    parsed.data.estimatedHours ?? existing.estimated_hours,
    parsed.data.tags !== undefined ? parsed.data.tags : existing.tags,
    parsed.data.dueDate !== undefined ? parsed.data.dueDate : existing.due_date,
    now,
    req.params.id
  );

  if (parsed.data.status && parsed.data.status !== existing.status) {
    writeAuditLog(
      req.user!.sub,
      'TASK_STATUS_CHANGED',
      'WorkflowTask',
      req.params.id,
      `تغيير حالة "${String(existing.title)}" إلى ${parsed.data.status}`
    );
    if (parsed.data.status === 'DONE') {
      triggerBackgroundAutoAnalyze(req.user!.sub);
    }
  }

  const updated = db
    .prepare(
      `SELECT t.id, t.project_id as projectId, p.name as projectName, t.assignee_id as assigneeId,
              u.name as assigneeName, t.title, t.description, t.status, t.priority,
              t.estimated_hours as estimatedHours, t.actual_minutes as actualMinutes,
              t.focus_sessions_count as focusSessionsCount, t.tags, t.due_date as dueDate,
              t.created_at as createdAt, t.updated_at as updatedAt
       FROM workflow_tasks t
       JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.id = ?`
    )
    .get(req.params.id);
  res.json({ success: true, data: updated });
});

apiRouter.post('/tasks/:id/focus', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT id, title FROM workflow_tasks WHERE id = ?').get(req.params.id) as
    | { id: string; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'المهمة غير موجودة' });
    return;
  }

  const parsed = focusSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE workflow_tasks
     SET actual_minutes = actual_minutes + ?, focus_sessions_count = focus_sessions_count + 1, updated_at = ?
     WHERE id = ?`
  ).run(parsed.data.minutes, now, existing.id);

  writeAuditLog(
    req.user!.sub,
    'FOCUS_SESSION_LOGGED',
    'WorkflowTask',
    existing.id,
    `تسجيل ${parsed.data.minutes} دقيقة تركيز لمهمة "${existing.title}"`
  );

  const updated = db
    .prepare(
      `SELECT t.id, t.project_id as projectId, p.name as projectName, t.assignee_id as assigneeId,
              u.name as assigneeName, t.title, t.description, t.status, t.priority,
              t.estimated_hours as estimatedHours, t.actual_minutes as actualMinutes,
              t.focus_sessions_count as focusSessionsCount, t.tags, t.due_date as dueDate,
              t.created_at as createdAt, t.updated_at as updatedAt
       FROM workflow_tasks t
       JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.id = ?`
    )
    .get(existing.id);

  res.json({ success: true, data: updated });
});

apiRouter.delete('/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT id, title FROM workflow_tasks WHERE id = ?').get(req.params.id) as
    | { id: string; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'المهمة غير موجودة' });
    return;
  }
  db.prepare('DELETE FROM workflow_tasks WHERE id = ?').run(req.params.id);
  writeAuditLog(req.user!.sub, 'TASK_DELETED', 'WorkflowTask', existing.id, existing.title);
  res.json({ success: true, data: { id: existing.id } });
});

// ==================== API ENDPOINTS ====================
apiRouter.get('/endpoints', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT e.id, e.project_id as projectId, p.name as projectName, e.name, e.method, e.url,
              e.headers_json as headersJson, e.body_json as bodyJson, e.avg_latency_ms as avgLatencyMs,
              e.last_status as lastStatus, e.last_tested_at as lastTestedAt, e.created_at as createdAt
       FROM api_endpoints e
       JOIN projects p ON p.id = e.project_id
       ORDER BY e.created_at DESC`
    )
    .all();
  res.json({ success: true, data: rows });
});

apiRouter.post('/endpoints', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = endpointSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }
  const id = createId('ep');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO api_endpoints (id, project_id, name, method, url, headers_json, body_json, avg_latency_ms, last_status, last_tested_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?)`
  ).run(
    id,
    parsed.data.projectId,
    parsed.data.name,
    parsed.data.method,
    parsed.data.url,
    parsed.data.headersJson,
    parsed.data.bodyJson ?? null,
    now
  );

  writeAuditLog(req.user!.sub, 'ENDPOINT_CREATED', 'ApiEndpoint', id, `${parsed.data.method} ${parsed.data.url}`);
  const created = db
    .prepare(
      `SELECT e.id, e.project_id as projectId, p.name as projectName, e.name, e.method, e.url,
              e.headers_json as headersJson, e.body_json as bodyJson, e.avg_latency_ms as avgLatencyMs,
              e.last_status as lastStatus, e.last_tested_at as lastTestedAt, e.created_at as createdAt
       FROM api_endpoints e
       JOIN projects p ON p.id = e.project_id
       WHERE e.id = ?`
    )
    .get(id);
  res.status(201).json({ success: true, data: created });
});

apiRouter.patch('/endpoints/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT * FROM api_endpoints WHERE id = ?').get(req.params.id) as
    | Record<string, SQLInputValue>
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'نقطة النهاية غير موجودة' });
    return;
  }

  const parsed = endpointSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  db.prepare(
    `UPDATE api_endpoints
     SET name = ?, method = ?, url = ?, headers_json = ?, body_json = ?
     WHERE id = ?`
  ).run(
    parsed.data.name ?? existing.name,
    parsed.data.method ?? existing.method,
    parsed.data.url ?? existing.url,
    parsed.data.headersJson ?? existing.headers_json,
    parsed.data.bodyJson !== undefined ? parsed.data.bodyJson : existing.body_json,
    req.params.id
  );

  writeAuditLog(
    req.user!.sub,
    'ENDPOINT_UPDATED',
    'ApiEndpoint',
    req.params.id,
    `${String(parsed.data.method ?? existing.method)} ${String(parsed.data.url ?? existing.url)}`
  );

  const updated = db
    .prepare(
      `SELECT e.id, e.project_id as projectId, p.name as projectName, e.name, e.method, e.url,
              e.headers_json as headersJson, e.body_json as bodyJson, e.avg_latency_ms as avgLatencyMs,
              e.last_status as lastStatus, e.last_tested_at as lastTestedAt, e.created_at as createdAt
       FROM api_endpoints e
       JOIN projects p ON p.id = e.project_id
       WHERE e.id = ?`
    )
    .get(req.params.id);
  res.json({ success: true, data: updated });
});

apiRouter.delete('/endpoints/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT id FROM api_endpoints WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'نقطة النهاية غير موجودة' });
    return;
  }
  db.prepare('DELETE FROM api_endpoints WHERE id = ?').run(req.params.id);
  res.json({ success: true, data: { id: req.params.id } });
});

// ==================== DEPLOYMENTS & ROLLBACK ====================
apiRouter.get('/deployments', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT d.id, d.project_id as projectId, p.name as projectName, d.version, d.branch,
              d.commit_hash as commitHash, d.environment, d.status, d.duration_sec as durationSec,
              d.deployed_by as deployedBy, d.notes, d.created_at as createdAt
       FROM deployments d
       JOIN projects p ON p.id = d.project_id
       ORDER BY d.created_at DESC`
    )
    .all();
  res.json({ success: true, data: rows });
});

apiRouter.post('/deployments', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = deploymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const id = createId('dep');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO deployments (id, project_id, version, branch, commit_hash, environment, status, duration_sec, deployed_by, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.projectId,
    parsed.data.version,
    parsed.data.branch,
    parsed.data.commitHash,
    parsed.data.environment,
    parsed.data.status,
    parsed.data.durationSec,
    req.user!.name,
    parsed.data.notes ?? null,
    now
  );

  db.prepare(
    `INSERT INTO system_logs (id, project_id, trace_id, level, service_name, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    createId('log'),
    parsed.data.projectId,
    `trc_${crypto.randomBytes(5).toString('hex')}`,
    parsed.data.status === 'FAILED' ? 'ERROR' : 'INFO',
    'ci-cd-deployer',
    `تنفيذ عملية نشر للإصدار ${parsed.data.version} على بيئة ${parsed.data.environment}`,
    JSON.stringify({ version: parsed.data.version, branch: parsed.data.branch, status: parsed.data.status }),
    now
  );

  writeAuditLog(req.user!.sub, 'DEPLOY_TRIGGERED', 'Deployment', id, `${parsed.data.version} (${parsed.data.environment})`);
  const created = db
    .prepare(
      `SELECT d.id, d.project_id as projectId, p.name as projectName, d.version, d.branch,
              d.commit_hash as commitHash, d.environment, d.status, d.duration_sec as durationSec,
              d.deployed_by as deployedBy, d.notes, d.created_at as createdAt
       FROM deployments d
       JOIN projects p ON p.id = d.project_id
       WHERE d.id = ?`
    )
    .get(id);
  res.status(201).json({ success: true, data: created });
});

apiRouter.post('/deployments/:id/rollback', requireAuth, (req: AuthenticatedRequest, res) => {
  const deployment = db
    .prepare('SELECT id, project_id as projectId, version, environment, status FROM deployments WHERE id = ?')
    .get(req.params.id) as
    | { id: string; projectId: string; version: string; environment: string; status: string }
    | undefined;

  if (!deployment) {
    res.status(404).json({ success: false, error: 'سجل النشر غير موجود' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare("UPDATE deployments SET status = 'ROLLED_BACK' WHERE id = ?").run(deployment.id);

  db.prepare(
    `INSERT INTO system_logs (id, project_id, trace_id, level, service_name, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    createId('log'),
    deployment.projectId,
    `trc_${crypto.randomBytes(5).toString('hex')}`,
    'WARN',
    'rollback-controller',
    `تم تنفيذ تراجع فوري عن الإصدار ${deployment.version} بواسطة ${req.user!.name}`,
    JSON.stringify({ deploymentId: deployment.id, version: deployment.version, environment: deployment.environment }),
    now
  );

  writeAuditLog(
    req.user!.sub,
    'DEPLOY_ROLLBACK',
    'Deployment',
    deployment.id,
    `تراجع فوري عن الإصدار ${deployment.version} (${deployment.environment})`
  );

  const updated = db
    .prepare(
      `SELECT d.id, d.project_id as projectId, p.name as projectName, d.version, d.branch,
              d.commit_hash as commitHash, d.environment, d.status, d.duration_sec as durationSec,
              d.deployed_by as deployedBy, d.notes, d.created_at as createdAt
       FROM deployments d
       JOIN projects p ON p.id = d.project_id
       WHERE d.id = ?`
    )
    .get(deployment.id);
  res.json({ success: true, data: updated });
});

// ==================== SYSTEM LOGS ====================
apiRouter.get('/logs', requireAuth, (req, res) => {
  const level = typeof req.query.level === 'string' ? req.query.level : 'ALL';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const service = typeof req.query.service === 'string' ? req.query.service : 'ALL';

  const rows = db
    .prepare(
      `SELECT l.id, l.project_id as projectId, p.name as projectName, l.trace_id as traceId,
              l.level, l.service_name as serviceName, l.message, l.metadata_json as metadataJson, l.created_at as createdAt
       FROM system_logs l
       JOIN projects p ON p.id = l.project_id
       ORDER BY l.created_at DESC
       LIMIT 150`
    )
    .all() as unknown as SystemLog[];

  const filtered = rows.filter((l) => {
    const matchLevel = level === 'ALL' || l.level === level;
    const matchService = service === 'ALL' || l.serviceName === service;
    const matchSearch =
      !search ||
      l.message.toLowerCase().includes(search) ||
      l.traceId.toLowerCase().includes(search) ||
      l.serviceName.toLowerCase().includes(search);
    return matchLevel && matchService && matchSearch;
  });

  res.json({ success: true, data: filtered });
});

apiRouter.post('/logs', requireAuth, (req, res) => {
  const parsed = logSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const id = createId('log');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO system_logs (id, project_id, trace_id, level, service_name, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.projectId,
    parsed.data.traceId,
    parsed.data.level,
    parsed.data.serviceName,
    parsed.data.message,
    parsed.data.metadataJson ?? null,
    now
  );

  res.status(201).json({ success: true, data: { id, createdAt: now } });
});

// ==================== ENVIRONMENT SECRETS ====================
apiRouter.get('/secrets', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.id, s.project_id as projectId, p.name as projectName, s.key,
              s.encrypted_value as encryptedValue, s.environment, s.updated_at as updatedAt
       FROM env_secrets s
       JOIN projects p ON p.id = s.project_id
       ORDER BY s.environment ASC, s.key ASC`
    )
    .all() as Array<{
      id: string;
      projectId: string;
      projectName: string;
      key: string;
      encryptedValue: string;
      environment: string;
      updatedAt: string;
    }>;

  const formatted = rows.map((row) => {
    let masked = '••••••••••••';
    try {
      const plain = decryptSecret(row.encryptedValue);
      masked = maskSecret(plain);
    } catch {
      masked = '••••••••••••';
    }
    return {
      id: row.id,
      projectId: row.projectId,
      projectName: row.projectName,
      key: row.key,
      maskedValue: masked,
      environment: row.environment,
      updatedAt: row.updatedAt,
    };
  });

  res.json({ success: true, data: formatted });
});

apiRouter.get('/secrets/:id/reveal', requireAuth, (req: AuthenticatedRequest, res) => {
  const row = db
    .prepare('SELECT id, key, encrypted_value as encryptedValue FROM env_secrets WHERE id = ?')
    .get(req.params.id) as { id: string; key: string; encryptedValue: string } | undefined;

  if (!row) {
    res.status(404).json({ success: false, error: 'المتغير السري غير موجود' });
    return;
  }

  try {
    const decryptedValue = decryptSecret(row.encryptedValue);
    writeAuditLog(req.user!.sub, 'SECRET_REVEALED', 'EnvSecret', row.id, `كشف قيمة المتغير ${row.key}`);
    res.json({ success: true, data: { id: row.id, decryptedValue } });
  } catch {
    res.status(500).json({ success: false, error: 'تعذر فك تشفير القيمة بمفتاح الجلسة الحالي' });
  }
});

apiRouter.get('/secrets/export', requireAuth, (req: AuthenticatedRequest, res) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const environment = typeof req.query.environment === 'string' ? req.query.environment : '';

  let sql = 'SELECT key, encrypted_value as encryptedValue, environment FROM env_secrets WHERE 1=1';
  const params: string[] = [];
  if (projectId && projectId !== 'ALL') {
    sql += ' AND project_id = ?';
    params.push(projectId);
  }
  if (environment && environment !== 'ALL') {
    sql += ' AND environment = ?';
    params.push(environment);
  }
  sql += ' ORDER BY key ASC';

  const rows = db.prepare(sql).all(...params) as Array<{
    key: string;
    encryptedValue: string;
    environment: string;
  }>;

  const lines = rows.map((r) => {
    try {
      const val = decryptSecret(r.encryptedValue);
      return `${r.key}="${val.replace(/"/g, '\\"')}"`;
    } catch {
      return `# ${r.key}=<UNABLE_TO_DECRYPT>`;
    }
  });

  writeAuditLog(req.user!.sub, 'SECRETS_EXPORTED', 'EnvSecret', projectId || 'ALL', `تصدير ${rows.length} متغير بيئة`);

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename=".env.exported"');
  res.send(`# DevCore Exported Environment Secrets\n${lines.join('\n')}\n`);
});

apiRouter.post('/secrets', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = secretSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const encrypted = encryptSecret(parsed.data.value);
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM env_secrets WHERE project_id = ? AND key = ? AND environment = ?')
    .get(parsed.data.projectId, parsed.data.key, parsed.data.environment) as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE env_secrets SET encrypted_value = ?, updated_at = ? WHERE id = ?').run(
      encrypted,
      now,
      existing.id
    );
    writeAuditLog(
      req.user!.sub,
      'SECRET_UPDATED',
      'EnvSecret',
      existing.id,
      `تحديث ${parsed.data.key} (${parsed.data.environment})`
    );
    res.json({
      success: true,
      data: {
        id: existing.id,
        projectId: parsed.data.projectId,
        key: parsed.data.key,
        maskedValue: maskSecret(parsed.data.value),
        environment: parsed.data.environment,
        updatedAt: now,
      },
    });
    return;
  }

  const id = createId('sec');
  db.prepare(
    `INSERT INTO env_secrets (id, project_id, key, encrypted_value, environment, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, parsed.data.projectId, parsed.data.key, encrypted, parsed.data.environment, now);

  writeAuditLog(
    req.user!.sub,
    'SECRET_CREATED',
    'EnvSecret',
    id,
    `إضافة ${parsed.data.key} (${parsed.data.environment})`
  );

  res.status(201).json({
    success: true,
    data: {
      id,
      projectId: parsed.data.projectId,
      key: parsed.data.key,
      maskedValue: maskSecret(parsed.data.value),
      environment: parsed.data.environment,
      updatedAt: now,
    },
  });
});

apiRouter.delete('/secrets/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT id, key FROM env_secrets WHERE id = ?').get(req.params.id) as
    | { id: string; key: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'المتغير غير موجود' });
    return;
  }
  db.prepare('DELETE FROM env_secrets WHERE id = ?').run(existing.id);
  writeAuditLog(req.user!.sub, 'SECRET_DELETED', 'EnvSecret', existing.id, `حذف المتغير ${existing.key}`);
  res.json({ success: true, data: { id: existing.id } });
});

// ==================== ALERTS ====================
apiRouter.get('/alerts', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.project_id as projectId, p.name as projectName, a.title, a.description,
              a.priority, a.status, a.created_at as createdAt, a.resolved_at as resolvedAt
       FROM alerts a
       JOIN projects p ON p.id = a.project_id
       ORDER BY CASE a.status WHEN 'OPEN' THEN 1 WHEN 'ACKNOWLEDGED' THEN 2 ELSE 3 END,
                CASE a.priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END,
                a.created_at DESC`
    )
    .all();
  res.json({ success: true, data: rows });
});

apiRouter.post('/alerts', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = alertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const id = createId('alt');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO alerts (id, project_id, title, description, priority, status, created_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
  ).run(
    id,
    parsed.data.projectId,
    parsed.data.title,
    parsed.data.description ?? null,
    parsed.data.priority,
    parsed.data.status,
    now
  );

  writeAuditLog(req.user!.sub, 'ALERT_CREATED', 'Alert', id, `${parsed.data.priority}: ${parsed.data.title}`);
  const created = db
    .prepare(
      `SELECT a.id, a.project_id as projectId, p.name as projectName, a.title, a.description,
              a.priority, a.status, a.created_at as createdAt, a.resolved_at as resolvedAt
       FROM alerts a
       JOIN projects p ON p.id = a.project_id
       WHERE a.id = ?`
    )
    .get(id);
  res.status(201).json({ success: true, data: created });
});

apiRouter.patch('/alerts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db.prepare('SELECT id, title, status FROM alerts WHERE id = ?').get(req.params.id) as
    | { id: string; title: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ success: false, error: 'التنبيه غير موجود' });
    return;
  }

  const parsed = alertSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const resolvedAt = nextStatus === 'RESOLVED' ? new Date().toISOString() : null;

  db.prepare('UPDATE alerts SET status = ?, resolved_at = ? WHERE id = ?').run(nextStatus, resolvedAt, existing.id);
  writeAuditLog(req.user!.sub, `ALERT_${nextStatus}`, 'Alert', existing.id, existing.title);

  const updated = db
    .prepare(
      `SELECT a.id, a.project_id as projectId, p.name as projectName, a.title, a.description,
              a.priority, a.status, a.created_at as createdAt, a.resolved_at as resolvedAt
       FROM alerts a
       JOIN projects p ON p.id = a.project_id
       WHERE a.id = ?`
    )
    .get(existing.id);
  res.json({ success: true, data: updated });
});

// ==================== INTEGRATIONS & WEBHOOKS ====================
apiRouter.get('/integrations', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT i.id, i.project_id as projectId, p.name as projectName, i.name, i.provider,
              i.category, i.status, i.endpoint_url as endpointUrl, i.last_synced_at as lastSyncedAt,
              i.events_count as eventsCount, i.created_at as createdAt
       FROM dev_integrations i
       LEFT JOIN projects p ON p.id = i.project_id
       ORDER BY i.created_at DESC`
    )
    .all();
  res.json({ success: true, data: rows });
});

apiRouter.post('/integrations', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = integrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const id = createId('int');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO dev_integrations (id, project_id, name, provider, category, status, endpoint_url, last_synced_at, events_count, created_at)
     VALUES (?, ?, ?, ?, ?, 'CONNECTED', ?, ?, 1, ?)`
  ).run(
    id,
    parsed.data.projectId || null,
    parsed.data.name,
    parsed.data.provider,
    parsed.data.category,
    parsed.data.endpointUrl || null,
    now,
    now
  );

  writeAuditLog(req.user!.sub, 'INTEGRATION_CONNECTED', 'DevIntegration', id, parsed.data.name);
  const created = db
    .prepare(
      `SELECT i.id, i.project_id as projectId, p.name as projectName, i.name, i.provider,
              i.category, i.status, i.endpoint_url as endpointUrl, i.last_synced_at as lastSyncedAt,
              i.events_count as eventsCount, i.created_at as createdAt
       FROM dev_integrations i
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE i.id = ?`
    )
    .get(id);
  res.status(201).json({ success: true, data: created });
});

apiRouter.post('/integrations/:id/sync', requireAuth, (req: AuthenticatedRequest, res) => {
  const integ = db
    .prepare('SELECT id, project_id as projectId, name, provider FROM dev_integrations WHERE id = ?')
    .get(req.params.id) as { id: string; projectId: string | null; name: string; provider: string } | undefined;

  if (!integ) {
    res.status(404).json({ success: false, error: 'التكامل غير موجود' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE dev_integrations SET last_synced_at = ?, events_count = events_count + 1, status = 'CONNECTED' WHERE id = ?`
  ).run(now, integ.id);

  const fallbackProject = db.prepare('SELECT id FROM projects LIMIT 1').get() as { id: string } | undefined;
  const targetProjectId = integ.projectId || fallbackProject?.id;

  if (targetProjectId) {
    db.prepare(
      `INSERT INTO system_logs (id, project_id, trace_id, level, service_name, message, metadata_json, created_at)
       VALUES (?, ?, ?, 'INFO', ?, ?, ?, ?)`
    ).run(
      createId('log'),
      targetProjectId,
      `trc_${crypto.randomBytes(5).toString('hex')}`,
      `${integ.provider.toLowerCase()}-sync`,
      `مزامنة ناجحة مع ${integ.name} واستلام أحدث بيانات التطوير`,
      JSON.stringify({ provider: integ.provider, syncedAt: now }),
      now
    );
  }

  writeAuditLog(req.user!.sub, 'INTEGRATION_SYNCED', 'DevIntegration', integ.id, integ.name);
  const updated = db
    .prepare(
      `SELECT i.id, i.project_id as projectId, p.name as projectName, i.name, i.provider,
              i.category, i.status, i.endpoint_url as endpointUrl, i.last_synced_at as lastSyncedAt,
              i.events_count as eventsCount, i.created_at as createdAt
       FROM dev_integrations i
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE i.id = ?`
    )
    .get(integ.id);
  res.json({ success: true, data: updated });
});

apiRouter.delete('/integrations/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT id FROM dev_integrations WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'التكامل غير موجود' });
    return;
  }
  db.prepare('DELETE FROM dev_integrations WHERE id = ?').run(req.params.id);
  res.json({ success: true, data: { id: req.params.id } });
});

apiRouter.post('/webhooks/ingest', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = webhookIngestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const integ = db
    .prepare('SELECT id, project_id as projectId, name, provider FROM dev_integrations WHERE id = ?')
    .get(parsed.data.integrationId) as
    | { id: string; projectId: string | null; name: string; provider: string }
    | undefined;

  if (!integ) {
    res.status(404).json({ success: false, error: 'أداة التكامل غير موجودة' });
    return;
  }

  const fallbackProject = db.prepare('SELECT id FROM projects LIMIT 1').get() as { id: string } | undefined;
  const projectId = integ.projectId || fallbackProject?.id;
  if (!projectId) {
    res.status(400).json({ success: false, error: 'لا يوجد مشروع مرتبط لاستقبال الحدث' });
    return;
  }

  const now = new Date().toISOString();
  const traceId = `trc_${crypto.randomBytes(5).toString('hex')}`;
  const { eventType, summary } = parsed.data;

  db.prepare(
    `UPDATE dev_integrations SET last_synced_at = ?, events_count = events_count + 1 WHERE id = ?`
  ).run(now, integ.id);

  if (eventType === 'DEPLOYMENT_SUCCESS' || eventType === 'DEPLOYMENT_FAILED') {
    const depId = createId('dep');
    const depStatus = eventType === 'DEPLOYMENT_SUCCESS' ? 'SUCCESS' : 'FAILED';
    const version = `v${Math.floor(Math.random() * 2 + 2)}.${Math.floor(Math.random() * 9)}.${Math.floor(Math.random() * 9)}`;
    db.prepare(
      `INSERT INTO deployments (id, project_id, version, branch, commit_hash, environment, status, duration_sec, deployed_by, notes, created_at)
       VALUES (?, ?, ?, 'main', ?, 'PRODUCTION', ?, ?, ?, ?, ?)`
    ).run(
      depId,
      projectId,
      version,
      crypto.randomBytes(6).toString('hex'),
      depStatus,
      Math.floor(32 + Math.random() * 55),
      `${integ.provider} Webhook`,
      summary,
      now
    );

    if (depStatus === 'FAILED') {
      triggerBackgroundAutoAnalyze(req.user!.sub);
    }
  }

  if (eventType === 'SENTRY_ERROR' || eventType === 'PROMETHEUS_ALERT') {
    db.prepare(
      `INSERT INTO alerts (id, project_id, title, description, priority, status, created_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, 'OPEN', ?, NULL)`
    ).run(
      createId('alt'),
      projectId,
      summary,
      `وارد تلقائياً من تكامل ${integ.name} (${traceId})`,
      eventType === 'SENTRY_ERROR' ? 'P2' : 'P1',
      now
    );
  }

  const logLevel =
    eventType === 'DEPLOYMENT_SUCCESS'
      ? 'INFO'
      : eventType === 'PROMETHEUS_ALERT'
        ? 'CRITICAL'
        : 'ERROR';

  db.prepare(
    `INSERT INTO system_logs (id, project_id, trace_id, level, service_name, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    createId('log'),
    projectId,
    traceId,
    logLevel,
    `${integ.provider.toLowerCase()}-webhook`,
    summary,
    JSON.stringify({ integration: integ.name, eventType, receivedAt: now }),
    now
  );

  writeAuditLog(req.user!.sub, 'WEBHOOK_INGESTED', 'DevIntegration', integ.id, `${eventType}: ${summary}`);

  res.status(201).json({
    success: true,
    data: { traceId, eventType, receivedAt: now },
  });
});

// ==================== DATABASE HEALTH MONITOR ====================
apiRouter.get('/database/health', requireAuth, (_req, res) => {
  const versionRow = db.prepare('SELECT sqlite_version() as v').get() as { v: string };
  const journalRow = db.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
  const pageSizeRow = db.prepare('PRAGMA page_size').get() as { page_size: number };
  const pageCountRow = db.prepare('PRAGMA page_count').get() as { page_count: number };
  const integrityRow = db.prepare('PRAGMA integrity_check(1)').get() as { integrity_check: string };

  let fileSizeBytes = 0;
  try {
    fileSizeBytes = fs.statSync(DB_FILE_PATH).size;
  } catch {
    fileSizeBytes = pageSizeRow.page_size * pageCountRow.page_count;
  }

  const tableDefs = [
    { tableName: 'projects', label: 'المشاريع البرمجية' },
    { tableName: 'workflow_tasks', label: 'المهام وسير العمل' },
    { tableName: 'api_endpoints', label: 'نقاط اختبار الـ API' },
    { tableName: 'deployments', label: 'عمليات النشر' },
    { tableName: 'system_logs', label: 'السجلات المركزية' },
    { tableName: 'env_secrets', label: 'متغيرات البيئة المشفرة' },
    { tableName: 'alerts', label: 'التنبيهات والحوادث' },
    { tableName: 'dev_integrations', label: 'تكاملات أدوات التطوير' },
    { tableName: 'ai_reports', label: 'تقارير الذكاء الاصطناعي' },
    { tableName: 'audit_logs', label: 'سجل التدقيق' },
    { tableName: 'users', label: 'المستخدمون' },
  ];

  const tables = tableDefs.map((t) => {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${t.tableName}`).get() as { c: number };
    return {
      tableName: t.tableName,
      label: t.label,
      rowCount: row.c,
    };
  });

  const totalRows = tables.reduce((sum, t) => sum + t.rowCount, 0);

  res.json({
    success: true,
    data: {
      engine: 'SQLite (node:sqlite)',
      sqliteVersion: versionRow.v,
      journalMode: String(journalRow.journal_mode).toUpperCase(),
      integrityStatus: integrityRow.integrity_check,
      fileSizeBytes,
      pageSize: pageSizeRow.page_size,
      pageCount: pageCountRow.page_count,
      totalRows,
      tables,
      checkedAt: new Date().toISOString(),
    },
  });
});

// ==================== AUDIT LOGS ====================
apiRouter.get('/audit', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.user_id as userId, u.name as userName, a.action, a.resource_type as resourceType,
              a.resource_id as resourceId, a.details, a.created_at as createdAt
       FROM audit_logs a
       JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC
       LIMIT 50`
    )
    .all();
  res.json({ success: true, data: rows });
});

// ==================== GEMINI AI ENDPOINTS ====================
apiRouter.get('/ai/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    success: true,
    data: { autoAnalyzeEnabled: isAutoAnalyzeEnabled(req.user!.sub) },
  });
});

apiRouter.patch('/ai/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  const enabled = Boolean(req.body?.autoAnalyzeEnabled);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_preferences (user_id, auto_analyze_enabled, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET auto_analyze_enabled = excluded.auto_analyze_enabled, updated_at = excluded.updated_at`
  ).run(req.user!.sub, enabled ? 1 : 0, now);

  res.json({ success: true, data: { autoAnalyzeEnabled: enabled } });
});

apiRouter.post('/ai/analyze-productivity', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const report = await analyzeProductivityAndPlan(req.user!.sub);
    writeAuditLog(
      req.user!.sub,
      'AI_PRODUCTIVITY_ANALYZED',
      'AiReport',
      report.id,
      `تحليل الإنتاجية بالذكاء الاصطناعي (المؤشر: ${report.efficiencyScore}%)`
    );
    res.json({ success: true, data: report });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'فشل تحليل الإنتاجية';
    res.status(500).json({ success: false, error: message });
  }
});

apiRouter.post('/ai/breakdown-task', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = aiTaskBreakdownInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message });
    return;
  }

  const project = db
    .prepare('SELECT id, name, tech_stack as techStack FROM projects WHERE id = ?')
    .get(parsed.data.projectId) as { id: string; name: string; techStack: string | null } | undefined;

  if (!project) {
    res.status(404).json({ success: false, error: 'المشروع المحدد غير موجود' });
    return;
  }

  try {
    const breakdown = await breakdownTaskWithAi(parsed.data.goal, project.name, project.techStack);
    res.json({ success: true, data: breakdown });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'فشل تفكيك المهمة بالذكاء الاصطناعي';
    res.status(500).json({ success: false, error: message });
  }
});

apiRouter.post('/ai/diagnose-log', requireAuth, async (req, res) => {
  const logId = typeof req.body?.logId === 'string' ? req.body.logId : '';
  if (!logId) {
    res.status(400).json({ success: false, error: 'معرف السجل مطلوب' });
    return;
  }

  const log = db
    .prepare(
      `SELECT l.id, l.project_id as projectId, p.name as projectName, l.trace_id as traceId,
              l.level, l.service_name as serviceName, l.message, l.metadata_json as metadataJson, l.created_at as createdAt
       FROM system_logs l
       JOIN projects p ON p.id = l.project_id
       WHERE l.id = ?`
    )
    .get(logId) as unknown as SystemLog | undefined;

  if (!log) {
    res.status(404).json({ success: false, error: 'السجل غير موجود' });
    return;
  }

  try {
    const diagnosis = await diagnoseLogWithAi(log);
    res.json({ success: true, data: diagnosis });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'فشل تشخيص السجل بالذكاء الاصطناعي';
    res.status(500).json({ success: false, error: message });
  }
});
