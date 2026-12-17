import crypto from 'node:crypto';
import { db, createId, initSchema } from './db.ts';
import { hashPassword } from './auth.ts';
import { encryptSecret } from './crypto.ts';

function daysAgo(days: number, hoursOffset = 0): string {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000 - hoursOffset * 60 * 60 * 1000);
  return date.toISOString();
}

function daysAhead(days: number): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString();
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  initSchema();

  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existingUsers.count > 0) {
    // Ensure encrypted secrets can be decrypted when running with ephemeral key if ENCRYPTION_KEY is unset
    if (!process.env.ENCRYPTION_KEY?.trim()) {
      const secretsCount = db.prepare('SELECT COUNT(*) as count FROM env_secrets').get() as { count: number };
      if (secretsCount.count > 0) {
        // Refresh seeded sample ciphertexts so they remain decryptable under current ephemeral key
        const sampleValues: Record<string, string> = {
          DATABASE_URL: 'postgresql://devcore_prod:s3cure_pass@db.internal:5432/ecommerce',
          STRIPE_WEBHOOK_SECRET: 'whsec_demo_98f3a1c2d4e5f60718293a4b5c6d7e8f',
          REDIS_CLUSTER_URL: 'redis://:cache_token@redis.internal:6379/0',
          JWT_SIGNING_KEY: 'devcore_jwt_signing_key_rotation_2026_v2',
          SENTRY_DSN: 'https://a1b2c3d4e5f6@o450123.ingest.sentry.io/998877',
          GITHUB_WEBHOOK_TOKEN: 'gh_wh_live_devcore_pipeline_847291',
        };
        const rows = db.prepare('SELECT id, key FROM env_secrets').all() as Array<{ id: string; key: string }>;
        for (const row of rows) {
          if (sampleValues[row.key]) {
            db.prepare('UPDATE env_secrets SET encrypted_value = ? WHERE id = ?').run(
              encryptSecret(sampleValues[row.key]),
              row.id
            );
          }
        }
      }
    }
    return;
  }

  const devId = 'usr_senior_dev_01';
  // Internal non-guessable hash for the pre-seeded workspace profile (accessed via explicit Demo Login endpoint)
  const devPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(devId, 'م. عمر الحسن', 'senior.dev@devcore.local', devPasswordHash, 'SENIOR_DEV', daysAgo(30));

  const projects = [
    {
      id: 'prj_ecommerce',
      name: 'نظام التجارة الإلكترونية الذكي',
      slug: 'smart-ecommerce-core',
      description: 'المنصة الرئيسية لإدارة الطلبات، سلة المشتريات، وتكامل بوابات الدفع والشحن الفوري.',
      repoUrl: 'https://github.com/devcore-org/smart-ecommerce-core',
      techStack: 'TypeScript, React 19, Node.js, PostgreSQL, Redis',
      environment: 'PRODUCTION',
      status: 'ACTIVE',
    },
    {
      id: 'prj_inventory',
      name: 'منصة إدارة المخزون والخدمات اللوجستية',
      slug: 'logistics-inventory-hub',
      description: 'نظام مزامنة المستودعات وتتبع الشحنات لحظياً عبر Webhooks مع تنبيهات نفاد المخزون.',
      repoUrl: 'https://github.com/devcore-org/logistics-inventory-hub',
      techStack: 'TypeScript, Express, SQLite, Kafka, Docker',
      environment: 'STAGING',
      status: 'ACTIVE',
    },
    {
      id: 'prj_payments',
      name: 'بوابة المدفوعات الفورية والمحاسبة',
      slug: 'instant-payment-gateway',
      description: 'خدمة مصغرة لمعالجة العمليات المالية، التسويات البنكية، وإصدار الفواتير الضريبية.',
      repoUrl: 'https://github.com/devcore-org/instant-payment-gateway',
      techStack: 'TypeScript, Go, gRPC, PostgreSQL, Prometheus',
      environment: 'PRODUCTION',
      status: 'MAINTENANCE',
    },
  ];

  const insertProject = db.prepare(
    `INSERT INTO projects (id, name, slug, description, repo_url, tech_stack, environment, status, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const p of projects) {
    insertProject.run(
      p.id,
      p.name,
      p.slug,
      p.description,
      p.repoUrl,
      p.techStack,
      p.environment,
      p.status,
      devId,
      daysAgo(20),
      daysAgo(1)
    );
  }

  const tasks = [
    {
      projectId: 'prj_payments',
      title: 'معالجة تسرب الذاكرة في خدمة التسويات الليلية',
      description: 'تحليل Heap Snapshot وإغلاق اتصالات gRPC المعلقة بعد انتهاء الدفعة المالية.',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      estimatedHours: 4,
      tags: 'Backend,Performance,gRPC',
      dueDate: daysAhead(1),
    },
    {
      projectId: 'prj_ecommerce',
      title: 'تحسين فهارس قاعدة البيانات لاستعلامات سجل الطلبات',
      description: 'إضافة Composite Index على (customer_id, created_at) لتقليل زمن الاستعلام من 380ms إلى أقل من 35ms.',
      status: 'TODO',
      priority: 'HIGH',
      estimatedHours: 3,
      tags: 'Database,SQL,Optimization',
      dueDate: daysAhead(2),
    },
    {
      projectId: 'prj_ecommerce',
      title: 'تطبيق آلية Idempotency Key لطلبات الدفع المتكررة',
      description: 'منع خصم المبالغ مرتين عند إعادة إرسال الطلب من تطبيق الجوال أثناء ضعف الشبكة.',
      status: 'CODE_REVIEW',
      priority: 'URGENT',
      estimatedHours: 5,
      tags: 'Security,API,Payments',
      dueDate: daysAhead(1),
    },
    {
      projectId: 'prj_inventory',
      title: 'بناء موصل Webhook لمزامنة مستودعات أرامكس و DHL',
      description: 'التحقق من التوقيع الرقمي HMAC-SHA256 وتحديث حالة الشحنة فورياً في لوحة المتابعة.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      estimatedHours: 6,
      tags: 'Integrations,Webhooks,Node.js',
      dueDate: daysAhead(3),
    },
    {
      projectId: 'prj_ecommerce',
      title: 'تحديث واجهة لوحة تتبع الطلبات المباشرة بتقنية SSE',
      description: 'استبدال Polling كل 10 ثوانٍ بـ Server-Sent Events لتقليل الحمل على الخادم بنسبة 65%.',
      status: 'TODO',
      priority: 'MEDIUM',
      estimatedHours: 4,
      tags: 'Frontend,React,Realtime',
      dueDate: daysAhead(4),
    },
    {
      projectId: 'prj_payments',
      title: 'مراجعة صلاحيات RBAC لنقاط نهاية الاسترداد المالي',
      description: 'التأكد من تقييد عمليات الاسترداد الكامل لصلاحيات المشرف المالي فقط مع تسجيل Audit Trail.',
      status: 'CODE_REVIEW',
      priority: 'HIGH',
      estimatedHours: 2.5,
      tags: 'Security,RBAC,Audit',
      dueDate: daysAhead(2),
    },
    {
      projectId: 'prj_inventory',
      title: 'إعداد اختبارات التكامل التلقائية لمسار الجرد اليومي',
      description: 'تغطية حالات تعارض الكميات المتزامنة باستخدام اختبارات SQLite المعزولة.',
      status: 'TODO',
      priority: 'LOW',
      estimatedHours: 3,
      tags: 'Testing,CI/CD',
      dueDate: daysAhead(6),
    },
    {
      projectId: 'prj_ecommerce',
      title: 'تفعيل ضغط Brotli وتخزين الأصول الثابتة على Edge CDN',
      description: 'تقليص حجم حزمة JavaScript بنسبة 38% وتحسين مؤشر LCP للواجهة الأمامية.',
      status: 'DONE',
      priority: 'MEDIUM',
      estimatedHours: 2,
      tags: 'Frontend,DevOps,Performance',
      dueDate: daysAgo(1),
    },
    {
      projectId: 'prj_payments',
      title: 'ترقية مكتبة التوقيع الرقمي وتدوير مفاتيح JWT',
      description: 'دعم Dual-Key Verification لضمان عدم انقطاع جلسات المستخدمين النشطين أثناء التدوير.',
      status: 'DONE',
      priority: 'HIGH',
      estimatedHours: 3.5,
      tags: 'Auth,Security',
      dueDate: daysAgo(2),
    },
    {
      projectId: 'prj_inventory',
      title: 'إصلاح تعارض الترقيم التلقائي في تصدير تقارير CSV العربية',
      description: 'إضافة UTF-8 BOM لضمان عرض الحروف العربية بشكل سليم في Excel.',
      status: 'DONE',
      priority: 'LOW',
      estimatedHours: 1.5,
      tags: 'Backend,Export',
      dueDate: daysAgo(3),
    },
    {
      projectId: 'prj_ecommerce',
      title: 'تطبيق Rate Limiting ذكي لحماية مسار تسجيل الدخول',
      description: 'حظر المحاولات المتكررة عبر Redis Sliding Window مع إرسال تنبيه أمني عند التجاوز.',
      status: 'DONE',
      priority: 'HIGH',
      estimatedHours: 3,
      tags: 'Security,Redis',
      dueDate: daysAgo(4),
    },
  ];

  const insertTask = db.prepare(
    `INSERT INTO workflow_tasks (id, project_id, assignee_id, title, description, status, priority, estimated_hours, actual_minutes, focus_sessions_count, tags, due_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  tasks.forEach((t, idx) => {
    const actualMinutes = t.status === 'DONE' ? Math.round(t.estimatedHours * 55) : t.status === 'IN_PROGRESS' ? 75 : t.status === 'CODE_REVIEW' ? 110 : 0;
    const focusSessions = actualMinutes > 0 ? Math.max(1, Math.round(actualMinutes / 25)) : 0;
    insertTask.run(
      createId('tsk'),
      t.projectId,
      devId,
      t.title,
      t.description,
      t.status,
      t.priority,
      t.estimatedHours,
      actualMinutes,
      focusSessions,
      t.tags,
      t.dueDate,
      daysAgo(6 - Math.min(idx, 5)),
      daysAgo(idx % 3)
    );
  });

  const endpoints = [
    {
      projectId: 'prj_ecommerce',
      name: 'جلب قائمة المهام التجريبية (JSONPlaceholder)',
      method: 'GET',
      url: 'https://jsonplaceholder.typicode.com/todos/1',
      headersJson: '{"Accept": "application/json"}',
      bodyJson: null,
      avgLatencyMs: 92,
      lastStatus: 200,
    },
    {
      projectId: 'prj_ecommerce',
      name: 'فحص حالة GitHub API Zen',
      method: 'GET',
      url: 'https://api.github.com/zen',
      headersJson: '{"User-Agent": "DevCore-Inspector"}',
      bodyJson: null,
      avgLatencyMs: 118,
      lastStatus: 200,
    },
    {
      projectId: 'prj_ecommerce',
      name: 'إنشاء سجل اختباري لطلب جديد',
      method: 'POST',
      url: 'https://jsonplaceholder.typicode.com/posts',
      headersJson: '{"Content-Type": "application/json"}',
      bodyJson: '{"title": "اختبار طلب جديد", "orderTotal": 499, "currency": "SAR"}',
      avgLatencyMs: 145,
      lastStatus: 201,
    },
    {
      projectId: 'prj_inventory',
      name: 'استعلام بيانات المستخدمين والمستودعات',
      method: 'GET',
      url: 'https://jsonplaceholder.typicode.com/users/1',
      headersJson: '{"Accept": "application/json"}',
      bodyJson: null,
      avgLatencyMs: 84,
      lastStatus: 200,
    },
    {
      projectId: 'prj_payments',
      name: 'محاكاة تحديث حالة معاملة دفع',
      method: 'PATCH',
      url: 'https://jsonplaceholder.typicode.com/posts/1',
      headersJson: '{"Content-Type": "application/json"}',
      bodyJson: '{"status": "CAPTURED", "settlementId": "stl_99412"}',
      avgLatencyMs: 162,
      lastStatus: 200,
    },
    {
      projectId: 'prj_payments',
      name: 'فحص قائمة التعليقات والتدقيق',
      method: 'GET',
      url: 'https://jsonplaceholder.typicode.com/comments?postId=1',
      headersJson: '{"Accept": "application/json"}',
      bodyJson: null,
      avgLatencyMs: 105,
      lastStatus: 200,
    },
    {
      projectId: 'prj_inventory',
      name: 'تحديث بيانات شحنة لوجستية',
      method: 'PUT',
      url: 'https://jsonplaceholder.typicode.com/posts/2',
      headersJson: '{"Content-Type": "application/json"}',
      bodyJson: '{"trackingCode": "ARX-88412", "warehouse": "RUH-01"}',
      avgLatencyMs: 131,
      lastStatus: 200,
    },
    {
      projectId: 'prj_ecommerce',
      name: 'حذف جلسة سلة منتهية الصلاحية',
      method: 'DELETE',
      url: 'https://jsonplaceholder.typicode.com/posts/1',
      headersJson: '{"Accept": "application/json"}',
      bodyJson: null,
      avgLatencyMs: 79,
      lastStatus: 200,
    },
  ];

  const insertEndpoint = db.prepare(
    `INSERT INTO api_endpoints (id, project_id, name, method, url, headers_json, body_json, avg_latency_ms, last_status, last_tested_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const ep of endpoints) {
    insertEndpoint.run(
      createId('ep'),
      ep.projectId,
      ep.name,
      ep.method,
      ep.url,
      ep.headersJson,
      ep.bodyJson,
      ep.avgLatencyMs,
      ep.lastStatus,
      daysAgo(0, 2),
      daysAgo(10)
    );
  }

  const deployments = [
    {
      projectId: 'prj_ecommerce',
      version: 'v2.8.4',
      branch: 'main',
      commitHash: '9f4a21c8e7b1',
      environment: 'PRODUCTION',
      status: 'SUCCESS',
      durationSec: 64,
      notes: 'تفعيل ضغط Brotli وتحسين استعلامات سلة التسوق.',
      days: 0,
    },
    {
      projectId: 'prj_payments',
      version: 'v1.14.2',
      branch: 'hotfix/grpc-pool',
      commitHash: '3c8d19a4f02e',
      environment: 'PRODUCTION',
      status: 'FAILED',
      durationSec: 112,
      notes: 'فشل اختبار التكامل عند مهلة الاتصال ببوابة التسوية.',
      days: 1,
    },
    {
      projectId: 'prj_payments',
      version: 'v1.14.1',
      branch: 'main',
      commitHash: '7b2e88d1c450',
      environment: 'PRODUCTION',
      status: 'SUCCESS',
      durationSec: 58,
      notes: 'إصدار مستقر مع تدوير مفاتيح التوقيع.',
      days: 2,
    },
    {
      projectId: 'prj_inventory',
      version: 'v3.2.0',
      branch: 'release/webhooks-v2',
      commitHash: '5a91f0c3b82d',
      environment: 'STAGING',
      status: 'SUCCESS',
      durationSec: 49,
      notes: 'إضافة موصلات أرامكس و DHL للتجربة.',
      days: 2,
    },
    {
      projectId: 'prj_ecommerce',
      version: 'v2.8.3',
      branch: 'main',
      commitHash: '1d77e2a9c610',
      environment: 'PRODUCTION',
      status: 'ROLLED_BACK',
      durationSec: 71,
      notes: 'تم التراجع بسبب ارتفاع زمن استجابة صفحة الدفع.',
      days: 3,
    },
    {
      projectId: 'prj_ecommerce',
      version: 'v2.8.2',
      branch: 'main',
      commitHash: '8e31b4f6a209',
      environment: 'PRODUCTION',
      status: 'SUCCESS',
      durationSec: 55,
      notes: 'تحديث حزمة React وتحسين ذاكرة التخزين المؤقت.',
      days: 4,
    },
    {
      projectId: 'prj_inventory',
      version: 'v3.1.9',
      branch: 'main',
      commitHash: '4f12c9d8e331',
      environment: 'PRODUCTION',
      status: 'SUCCESS',
      durationSec: 43,
      notes: 'إصلاح ترميز تصدير تقارير المخزون العربية.',
      days: 5,
    },
    {
      projectId: 'prj_payments',
      version: 'v1.14.0',
      branch: 'main',
      commitHash: '2a65d7e1b904',
      environment: 'STAGING',
      status: 'SUCCESS',
      durationSec: 61,
      notes: 'اختبار ضغط 5000 عملية في الدقيقة.',
      days: 6,
    },
  ];

  const insertDeploy = db.prepare(
    `INSERT INTO deployments (id, project_id, version, branch, commit_hash, environment, status, duration_sec, deployed_by, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const d of deployments) {
    insertDeploy.run(
      createId('dep'),
      d.projectId,
      d.version,
      d.branch,
      d.commitHash,
      d.environment,
      d.status,
      d.durationSec,
      'م. عمر الحسن',
      d.notes,
      daysAgo(d.days, 1)
    );
  }

  const logs = [
    {
      projectId: 'prj_payments',
      traceId: 'trc_99481a7c2b',
      level: 'CRITICAL',
      serviceName: 'settlement-worker',
      message: 'استنفاد مجموعة اتصالات gRPC أثناء معالجة تسوية نهاية اليوم',
      metadataJson: JSON.stringify({ poolSize: 50, active: 50, queueWaitMs: 8420, error: 'DEADLINE_EXCEEDED' }),
      hours: 1,
    },
    {
      projectId: 'prj_ecommerce',
      traceId: 'trc_88120f4e1a',
      level: 'ERROR',
      serviceName: 'checkout-api',
      message: 'فشل التحقق من استجابة Webhook لبوابة الدفع خلال المهلة المحددة',
      metadataJson: JSON.stringify({ endpoint: '/webhooks/stripe', status: 504, retryAttempt: 2, orderId: 'ORD-88214' }),
      hours: 2,
    },
    {
      projectId: 'prj_inventory',
      traceId: 'trc_77391d2a9c',
      level: 'WARN',
      serviceName: 'inventory-sync',
      message: 'تأخر استجابة واجهة برمجة مستودع الرياض عن الحد الطبيعي',
      metadataJson: JSON.stringify({ latencyMs: 615, thresholdMs: 300, warehouse: 'RUH-01' }),
      hours: 3,
    },
    {
      projectId: 'prj_ecommerce',
      traceId: 'trc_66204b1e8d',
      level: 'INFO',
      serviceName: 'edge-gateway',
      message: 'تم نشر الإصدار v2.8.4 وتفعيل قواعد التخزين المؤقت بنجاح',
      metadataJson: JSON.stringify({ version: 'v2.8.4', region: 'me-central1', cacheHitRatio: 0.91 }),
      hours: 4,
    },
    {
      projectId: 'prj_payments',
      traceId: 'trc_55102c9f3e',
      level: 'ERROR',
      serviceName: 'invoice-generator',
      message: 'تعذر توليد رمز QR للفاتورة الضريبية بسبب نقص حقل الرقم الضريبي',
      metadataJson: JSON.stringify({ invoiceId: 'INV-40912', missingField: 'vatNumber', code: 'VALIDATION_ERR' }),
      hours: 6,
    },
    {
      projectId: 'prj_inventory',
      traceId: 'trc_44091a8b7c',
      level: 'INFO',
      serviceName: 'webhook-dispatcher',
      message: 'اكتملت مزامنة 1,420 شحنة من مستودع جدة الرئيسي',
      metadataJson: JSON.stringify({ syncedCount: 1420, durationMs: 1840, provider: 'Aramex' }),
      hours: 8,
    },
    {
      projectId: 'prj_ecommerce',
      traceId: 'trc_33912e5d4a',
      level: 'WARN',
      serviceName: 'auth-service',
      message: 'ارتفاع محاولات تسجيل الدخول الفاشلة من نطاق IP مشبوه وتفعيل Rate Limit',
      metadataJson: JSON.stringify({ blockedAttempts: 48, windowSec: 60, rule: 'sliding_window_auth' }),
      hours: 11,
    },
    {
      projectId: 'prj_payments',
      traceId: 'trc_22845f1c6b',
      level: 'INFO',
      serviceName: 'jwt-rotator',
      message: 'تم تدوير مفاتيح التوقيع الدورية مع الحفاظ على الجلسات النشطة',
      metadataJson: JSON.stringify({ keyVersion: 'kid-2026-12', activeSessions: 1240 }),
      hours: 15,
    },
    {
      projectId: 'prj_ecommerce',
      traceId: 'trc_11734d9a2f',
      level: 'INFO',
      serviceName: 'order-indexer',
      message: 'فحص خطة تنفيذ استعلامات الطلبات اليومية في PostgreSQL',
      metadataJson: JSON.stringify({ seqScansDetected: 2, avgQueryMs: 245, table: 'orders' }),
      hours: 19,
    },
    {
      projectId: 'prj_inventory',
      traceId: 'trc_00623c8b1e',
      level: 'ERROR',
      serviceName: 'stock-allocator',
      message: 'تعارض قفل تفاؤلي (Optimistic Lock) أثناء حجز آخر قطعة من المنتج',
      metadataJson: JSON.stringify({ sku: 'SKU-9910', concurrentRequests: 3, resolvedByRetry: true }),
      hours: 24,
    },
    {
      projectId: 'prj_payments',
      traceId: 'trc_99512b7a0d',
      level: 'WARN',
      serviceName: 'settlement-worker',
      message: 'استهلاك الذاكرة تجاوز 82% في حاوية التسويات',
      metadataJson: JSON.stringify({ heapUsedMb: 1680, heapLimitMb: 2048 }),
      hours: 28,
    },
    {
      projectId: 'prj_ecommerce',
      traceId: 'trc_88401a6f9c',
      level: 'INFO',
      serviceName: 'cdn-purger',
      message: 'تم مسح ذاكرة التخزين المؤقت لملفات الكتالوج بعد تحديث الأسعار',
      metadataJson: JSON.stringify({ purgedUrls: 312, durationMs: 420 }),
      hours: 34,
    },
    {
      projectId: 'prj_inventory',
      traceId: 'trc_77300e5d8b',
      level: 'INFO',
      serviceName: 'csv-exporter',
      message: 'تم تصدير تقرير الجرد الشهري بنجاح بصيغة UTF-8',
      metadataJson: JSON.stringify({ rows: 8450, sizeKb: 920 }),
      hours: 42,
    },
    {
      projectId: 'prj_payments',
      traceId: 'trc_66209d4c7a',
      level: 'INFO',
      serviceName: 'ledger-auditor',
      message: 'مطابقة قيود اليومية البنكية دون أي فروقات مالية',
      metadataJson: JSON.stringify({ matchedTransactions: 3910, variance: 0 }),
      hours: 50,
    },
    {
      projectId: 'prj_ecommerce',
      traceId: 'trc_55108c3b6f',
      level: 'WARN',
      serviceName: 'search-engine',
      message: 'تأخر فهرسة المنتجات الجديدة نتيجة ارتفاع حجم الطابور',
      metadataJson: JSON.stringify({ queueDepth: 430, consumerLagMs: 1200 }),
      hours: 60,
    },
  ];

  const insertLog = db.prepare(
    `INSERT INTO system_logs (id, project_id, trace_id, level, service_name, message, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const l of logs) {
    insertLog.run(
      createId('log'),
      l.projectId,
      l.traceId,
      l.level,
      l.serviceName,
      l.message,
      l.metadataJson,
      daysAgo(0, l.hours)
    );
  }

  const secrets = [
    {
      projectId: 'prj_ecommerce',
      key: 'DATABASE_URL',
      value: 'postgresql://devcore_prod:s3cure_pass@db.internal:5432/ecommerce',
      environment: 'PRODUCTION',
    },
    {
      projectId: 'prj_ecommerce',
      key: 'REDIS_CLUSTER_URL',
      value: 'redis://:cache_token@redis.internal:6379/0',
      environment: 'PRODUCTION',
    },
    {
      projectId: 'prj_payments',
      key: 'STRIPE_WEBHOOK_SECRET',
      value: 'whsec_demo_98f3a1c2d4e5f60718293a4b5c6d7e8f',
      environment: 'PRODUCTION',
    },
    {
      projectId: 'prj_payments',
      key: 'JWT_SIGNING_KEY',
      value: 'devcore_jwt_signing_key_rotation_2026_v2',
      environment: 'STAGING',
    },
    {
      projectId: 'prj_inventory',
      key: 'SENTRY_DSN',
      value: 'https://a1b2c3d4e5f6@o450123.ingest.sentry.io/998877',
      environment: 'PRODUCTION',
    },
    {
      projectId: 'prj_inventory',
      key: 'GITHUB_WEBHOOK_TOKEN',
      value: 'gh_wh_live_devcore_pipeline_847291',
      environment: 'DEVELOPMENT',
    },
  ];

  const insertSecret = db.prepare(
    `INSERT INTO env_secrets (id, project_id, key, encrypted_value, environment, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (const s of secrets) {
    insertSecret.run(
      createId('sec'),
      s.projectId,
      s.key,
      encryptSecret(s.value),
      s.environment,
      daysAgo(1)
    );
  }

  const alerts = [
    {
      projectId: 'prj_payments',
      title: 'استنفاد مجموعة اتصالات gRPC في خدمة التسويات',
      description: 'وصل استهلاك الذاكرة إلى 85% مع فشل 4 عمليات تسوية متزامنة (P1).',
      priority: 'P1',
      status: 'OPEN',
      resolvedAt: null,
    },
    {
      projectId: 'prj_ecommerce',
      title: 'ارتفاع زمن استجابة استعلامات سجل الطلبات عن 350ms',
      description: 'تظهر مراقبة الأداء فحوصات جدول متسلسلة على جدول orders خلال ساعة الذروة.',
      priority: 'P2',
      status: 'OPEN',
      resolvedAt: null,
    },
    {
      projectId: 'prj_inventory',
      title: 'تأخر استجابة مزامنة مستودع الرياض (RUH-01)',
      description: 'تجاوز زمن الاستجابة 600ms لثلاث مرات متتالية.',
      priority: 'P2',
      status: 'ACKNOWLEDGED',
      resolvedAt: null,
    },
    {
      projectId: 'prj_ecommerce',
      title: 'محاولات تسجيل دخول متكررة من عنوان IP غير موثوق',
      description: 'تم تفعيل Rate Limiting وحظر 48 محاولة تلقائياً.',
      priority: 'P3',
      status: 'RESOLVED',
      resolvedAt: daysAgo(0, 5),
    },
    {
      projectId: 'prj_inventory',
      title: 'تحديث شهادة SSL لبيئة الاختبار Staging',
      description: 'تجديد الشهادة مطلوب خلال 14 يوماً القادمة.',
      priority: 'P4',
      status: 'OPEN',
      resolvedAt: null,
    },
  ];

  const insertAlert = db.prepare(
    `INSERT INTO alerts (id, project_id, title, description, priority, status, created_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const a of alerts) {
    insertAlert.run(
      createId('alt'),
      a.projectId,
      a.title,
      a.description,
      a.priority,
      a.status,
      daysAgo(0, 3),
      a.resolvedAt
    );
  }

  const integrations = [
    {
      projectId: 'prj_ecommerce',
      name: 'GitHub Actions CI/CD',
      provider: 'GitHub',
      category: 'CI_CD',
      status: 'CONNECTED',
      endpointUrl: 'https://api.github.com/repos/devcore-org/smart-ecommerce-core/actions',
      eventsCount: 142,
    },
    {
      projectId: 'prj_payments',
      name: 'Sentry Error Tracking',
      provider: 'Sentry',
      category: 'MONITORING',
      status: 'CONNECTED',
      endpointUrl: 'https://sentry.io/api/0/projects/devcore/instant-payment-gateway/',
      eventsCount: 38,
    },
    {
      projectId: 'prj_inventory',
      name: 'GitLab Container Registry',
      provider: 'GitLab',
      category: 'CONTAINER',
      status: 'CONNECTED',
      endpointUrl: 'https://gitlab.com/api/v4/projects/inventory-hub/registry',
      eventsCount: 64,
    },
    {
      projectId: 'prj_ecommerce',
      name: 'Prometheus Telemetry',
      provider: 'Prometheus',
      category: 'MONITORING',
      status: 'CONNECTED',
      endpointUrl: 'https://metrics.internal.devcore/api/v1/query',
      eventsCount: 512,
    },
    {
      projectId: null,
      name: 'Slack Engineering Ops',
      provider: 'Slack',
      category: 'NOTIFICATIONS',
      status: 'CONNECTED',
      endpointUrl: 'https://hooks.slack.com/services/devcore/ops-alerts',
      eventsCount: 27,
    },
  ];

  const insertIntegration = db.prepare(
    `INSERT INTO dev_integrations (id, project_id, name, provider, category, status, endpoint_url, last_synced_at, events_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const integ of integrations) {
    insertIntegration.run(
      createId('int'),
      integ.projectId,
      integ.name,
      integ.provider,
      integ.category,
      integ.status,
      integ.endpointUrl,
      daysAgo(0, 1),
      integ.eventsCount,
      daysAgo(14)
    );
  }

  const audits = [
    {
      action: 'DEPLOY_SUCCEEDED',
      resourceType: 'Deployment',
      resourceId: 'v2.8.4',
      details: 'تم نشر الإصدار v2.8.4 على بيئة الإنتاج لمشروع نظام التجارة الإلكترونية الذكي',
      hours: 2,
    },
    {
      action: 'DEPLOY_ROLLBACK',
      resourceType: 'Deployment',
      resourceId: 'v2.8.3',
      details: 'تراجع فوري عن الإصدار v2.8.3 بسبب ارتفاع زمن استجابة الدفع',
      hours: 72,
    },
    {
      action: 'SECRET_ROTATED',
      resourceType: 'EnvSecret',
      resourceId: 'JWT_SIGNING_KEY',
      details: 'تم تحديث وتدوير مفتاح التوقيع في بيئة STAGING',
      hours: 15,
    },
    {
      action: 'ALERT_ACKNOWLEDGED',
      resourceType: 'Alert',
      resourceId: 'RUH-01',
      details: 'استلام تنبيه تأخر مزامنة مستودع الرياض',
      hours: 4,
    },
  ];

  const insertAudit = db.prepare(
    `INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  for (const au of audits) {
    insertAudit.run(
      createId('aud'),
      devId,
      au.action,
      au.resourceType,
      au.resourceId,
      au.details,
      daysAgo(0, au.hours)
    );
  }
}
