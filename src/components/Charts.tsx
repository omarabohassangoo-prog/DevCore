import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface LatencyChartProps {
  data: Array<{
    day: string;
    latencyMs: number;
    errorRate: number;
    tasksCompleted: number;
  }>;
  isDark: boolean;
}

export function LatencyAndVelocityChart({ data, isDark }: LatencyChartProps) {
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            مؤشر الاستجابة وإنجاز المهام الأسبوعي
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تطور زمن استجابة نقاط النهاية (<span dir="ltr" className="font-mono">ms</span>) مقارنة بمعدل الأخطاء
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />
            زمن الاستجابة (ms)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
            مهام مكتملة
          </span>
        </div>
      </div>

      <div className="h-64 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="latencyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="tasksGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
            <XAxis dataKey="day" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="left" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="right" orientation="right" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: isDark ? '#334155' : '#e2e8f0',
                borderRadius: '8px',
                fontSize: '12px',
                direction: 'rtl',
                textAlign: 'right',
              }}
              formatter={(value, name) => {
                if (name === 'latencyMs') return [`${value} ms`, 'زمن الاستجابة'];
                if (name === 'tasksCompleted') return [`${value} مهام`, 'المهام المنجزة'];
                return [`${value}%`, 'نسبة الأخطاء'];
              }}
            />
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="latencyMs"
              stroke="#6366f1"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#latencyGrad)"
            />
            <Area
              yAxisId="right"
              type="monotone"
              dataKey="tasksCompleted"
              stroke="#10b981"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#tasksGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface DeploymentsChartProps {
  data: Array<{
    name: string;
    status: string;
    count: number;
  }>;
  isDark: boolean;
}

export function DeploymentsBreakdownChart({ data, isDark }: DeploymentsChartProps) {
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  const statusColors: Record<string, string> = {
    SUCCESS: '#10b981',
    FAILED: '#f43f5e',
    ROLLED_BACK: '#f59e0b',
    BUILDING: '#6366f1',
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          توزيع حالات النشر
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          إحصائيات خطوط الإطلاق عبر بيئات التطوير والإنتاج
        </p>
      </div>

      <div className="h-64 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
            <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: isDark ? '#334155' : '#e2e8f0',
                borderRadius: '8px',
                fontSize: '12px',
                direction: 'rtl',
                textAlign: 'right',
              }}
              formatter={(value) => [`${value} عملية`, 'العدد']}
            />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
              {data.map((entry) => (
                <Cell key={entry.status} fill={statusColors[entry.status] || '#6366f1'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
