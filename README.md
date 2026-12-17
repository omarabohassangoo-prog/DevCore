# DevCore — مركز قيادة المطور وإدارة المهام اليومية بالذكاء الاصطناعي

منصة متكاملة باللغة العربية (`RTL`) مصممة لمطور **Senior Full Stack** لتوحيد إدارة المهام اليومية، مؤقت العمل العميق، تحليل الإنتاجية التلقائي بالذكاء الاصطناعي، مراقبة النشر والتراجع الفوري، مختبر الـ API، السجلات المركزية، مراقبة صحة قاعدة البيانات، تكامل أدوات التطوير والـ Webhooks، وخزنة متغيرات البيئة المشفرة.

## التقنيات المستخدمة
- **الواجهة الأمامية**: React 19 + TypeScript + Tailwind CSS v4 + Recharts + Lucide Icons
- **الخادم وقاعدة البيانات**: Express + TypeScript + SQLite (`node:sqlite` مع وضع `WAL`)
- **الذكاء الاصطناعي**: `@google/genai` عبر الخادم (`gemini-4-hydrogen`)
- **الأمان والتشفير**: `jose` (JWT عبر HttpOnly Cookie + Bearer) + `bcryptjs` + تشفير `AES-256-GCM` للأسرار + حماية SSRF لخادم اختبار الـ API

## التشغيل المحلي السريع
1. تثبيت الحزم:
   ```bash
   npm install
   ```
2. إعداد متغيرات البيئة:
   ```bash
   cp .env.example .env
   ```
   ثم أضف `GEMINI_API_KEY` (واختيارياً `JWT_SECRET` و `ENCRYPTION_KEY`) في ملف `.env`.
3. تشغيل بيئة التطوير (يتم تهيئة قاعدة بيانات `devcore.db` وبذر البيانات الأولية تلقائياً):
   ```bash
   npm run dev
   ```
4. البناء والتحقق والتشغيل للإنتاج:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## النشر عبر Docker و GitHub Actions
يحتوي المستودع على جميع ملفات النشر والتكامل المستمر الجاهزة:
- **Docker Compose**:
  ```bash
  cp .env.example .env
  docker compose up -d --build
  ```
  يتم حفظ قاعدة بيانات SQLite تلقائياً في وحدة التخزين الدائمة `devcore_data`.
- **GitHub Actions**:
  - `.github/workflows/ci.yml`: فحص `TypeScript` والبناء وفحص صحة الخادم (`/api/health`) تلقائياً عند كل `push` أو `pull_request`.
  - `.github/workflows/docker-publish.yml`: بناء ونشر صورة الحاوية إلى `GitHub Container Registry (ghcr.io)` عند دفع الوسوم (`v*.*.*`).

## متغيرات البيئة الأساسية
| المتغير | الوصف | مطلوب |
| --- | --- | --- |
| `GEMINI_API_KEY` | مفتاح Gemini API لتحليل الإنتاجية وتفكيك المهام | نعم (لميزات الذكاء الاصطناعي) |
| `PORT` | منفذ تشغيل الخادم (الافتراضي `3000`) | لا |
| `DATABASE_PATH` | مسار ملف SQLite (الافتراضي `./devcore.db`) | لا |
| `JWT_SECRET` | مفتاح توقيع جلسات الدخول | موصى به في الإنتاج |
| `ENCRYPTION_KEY` | مفتاح تشفير خزنة الأسرار (32 حرفاً على الأقل) | موصى به في الإنتاج |
| `APP_URL` | الرابط العام للتطبيق | لا |

## الرخصة (License)
هذا المشروع مرخص بموجب رخصة **MIT** — راجع ملف [LICENSE](./LICENSE) للتفاصيل.
