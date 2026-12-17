export type UserRole = 'ADMIN' | 'SENIOR_DEV' | 'DEVOPS' | 'VIEWER';
export type ProjectEnvironment = 'LOCAL' | 'STAGING' | 'PRODUCTION';
export type ProjectStatus = 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'CODE_REVIEW' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type DeploymentStatus = 'SUCCESS' | 'FAILED' | 'BUILDING' | 'ROLLED_BACK';
export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
export type SecretEnvironment = 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION';
export type AlertPriority = 'P1' | 'P2' | 'P3' | 'P4';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
export type IntegrationCategory = 'CI_CD' | 'GIT' | 'MONITORING' | 'CONTAINER' | 'NOTIFICATIONS';
export type IntegrationStatus = 'CONNECTED' | 'SYNCING' | 'DISCONNECTED' | 'ERROR';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  repoUrl: string | null;
  techStack: string | null;
  environment: ProjectEnvironment;
  status: ProjectStatus;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  taskCount?: number;
  openAlertsCount?: number;
  lastDeploymentStatus?: DeploymentStatus | null;
}

export interface WorkflowTask {
  id: string;
  projectId: string;
  projectName?: string;
  assigneeId: string | null;
  assigneeName?: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  estimatedHours: number;
  actualMinutes: number;
  focusSessionsCount: number;
  tags: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiEndpoint {
  id: string;
  projectId: string;
  projectName?: string;
  name: string;
  method: HttpMethod;
  url: string;
  headersJson: string;
  bodyJson: string | null;
  avgLatencyMs: number;
  lastStatus: number | null;
  lastTestedAt: string | null;
  createdAt: string;
}

export interface Deployment {
  id: string;
  projectId: string;
  projectName?: string;
  version: string;
  branch: string;
  commitHash: string;
  environment: ProjectEnvironment;
  status: DeploymentStatus;
  durationSec: number;
  deployedBy: string;
  notes: string | null;
  createdAt: string;
}

export interface SystemLog {
  id: string;
  projectId: string;
  projectName?: string;
  traceId: string;
  level: LogLevel;
  serviceName: string;
  message: string;
  metadataJson: string | null;
  createdAt: string;
}

export interface EnvSecret {
  id: string;
  projectId: string;
  projectName?: string;
  key: string;
  maskedValue: string;
  decryptedValue?: string;
  environment: SecretEnvironment;
  updatedAt: string;
}

export interface Alert {
  id: string;
  projectId: string;
  projectName?: string;
  title: string;
  description: string | null;
  priority: AlertPriority;
  status: AlertStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string | null;
  createdAt: string;
}

export interface DevIntegration {
  id: string;
  projectId: string | null;
  projectName?: string | null;
  name: string;
  provider: string;
  category: IntegrationCategory;
  status: IntegrationStatus;
  endpointUrl: string | null;
  lastSyncedAt: string | null;
  eventsCount: number;
  createdAt: string;
}

export interface AiProductivityReport {
  id: string;
  efficiencyScore: number;
  summary: string;
  strengths: string[];
  bottlenecks: string[];
  recommendations: string[];
  dailyFocusPlan: Array<{
    taskId?: string;
    title: string;
    priority: string;
    suggestedSlot: string;
    reason: string;
  }>;
  createdAt: string;
}

export interface AiTaskBreakdown {
  parentTitle: string;
  summary: string;
  subtasks: Array<{
    title: string;
    description: string;
    priority: TaskPriority;
    estimatedHours: number;
    layer: 'Backend' | 'Frontend' | 'Database' | 'DevOps' | 'Testing';
  }>;
}

export interface DatabaseTableStat {
  tableName: string;
  label: string;
  rowCount: number;
}

export interface DatabaseHealthInfo {
  engine: string;
  sqliteVersion: string;
  journalMode: string;
  integrityStatus: string;
  fileSizeBytes: number;
  pageSize: number;
  pageCount: number;
  totalRows: number;
  tables: DatabaseTableStat[];
  checkedAt: string;
}

export interface DashboardStats {
  activeProjectsCount: number;
  avgLatencyMs: number;
  deploySuccessRate: number;
  openCriticalAlertsCount: number;
  autoAnalyzeEnabled: boolean;
  tasksSummary: {
    total: number;
    todo: number;
    inProgress: number;
    codeReview: number;
    done: number;
    completionRate: number;
    totalFocusMinutes: number;
  };
  latencySeries: Array<{
    day: string;
    latencyMs: number;
    errorRate: number;
    tasksCompleted: number;
  }>;
  deploymentsBreakdown: Array<{
    name: string;
    status: DeploymentStatus;
    count: number;
  }>;
  recentLogs: SystemLog[];
  priorityTasks: WorkflowTask[];
  latestAiReport: AiProductivityReport | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
