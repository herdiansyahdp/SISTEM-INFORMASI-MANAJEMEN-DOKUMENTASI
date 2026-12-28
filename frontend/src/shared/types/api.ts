export type Role = "ADMIN" | "ANGGOTA";

export type Division =
  | "FOTOGRAFI"
  | "VIDEOGRAFI"
  | "BROADCAST"
  | "DRONE"
  | "LED";

export type MemberStatus = "BERTUGAS" | "AKAN_BERTUGAS" | "KOSONG";

export type AssignmentStatus =
  | "MENUNGGU_KONFIRMASI"
  | "DITERIMA"
  | "DITOLAK"
  | "BERJALAN"
  | "SELESAI"
  | "DIBATALKAN";

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorDetail {
  path: Array<string | number>;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: ApiErrorDetail[];
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: Pagination;
}

export interface MessageData {
  message: string;
}

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: Role;
  memberId: number | null;
  mustChangePassword: boolean;
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface LoginData {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: string;
  user: AuthUser;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface HealthData {
  status: "ok";
  service: "simdok-api";
  timestamp: string;
}

/* ===== Tahap 2 P0 Contracts ===== */

export interface MemberSummary {
  id: number;
  fullName: string;
  division: Division;
}

export interface EventSummary {
  id: number;
  name: string;
  startTime: string;
  endTime: string;
}

export interface AccountMemberInfo extends MemberSummary {
  status?: MemberStatus;
  hasActiveAccount?: boolean;
  upcomingAssignmentsCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AccountItem {
  id: number;
  username: string;
  email: string;
  role: Role;
  isActive: boolean;
  memberId: number | null;
  member: AccountMemberInfo | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAccountInput {
  memberId: number;
  username: string;
  email: string;
  password: string;
}

export interface UpdateAccountInput {
  isActive?: boolean;
  newPassword?: string;
}

export interface AssignmentItem {
  id: number;
  memberId: number;
  eventId: number;
  createdAt: string;
  updatedAt: string;
  member: MemberSummary;
  event: EventSummary;
}

export interface AssignmentInput {
  memberId: number;
  eventId: number;
}

export interface LowStockEquipmentItem {
  id: number;
  name: string;
  description: string | null;
  totalQuantity: number;
  peakAllocated: number;
  availableQuantity: number;
}

export interface AdminDashboardData {
  upcomingEventsCount: number;
  activeAssignmentsCount: number;
  membersByStatus: Record<MemberStatus, number>;
  lowStockEquipment: LowStockEquipmentItem[];
}

export interface MemberAssignmentEventTask {
  id: number;
  roleNote: string | null;
  status: string;
  service: {
    id: number;
    name: Division;
  };
}

export interface MemberDashboardAssignment {
  id: number;
  eventId: number;
  eventTaskId: number | null;
  memberId: number;
  createdAt: string;
  updatedAt: string;
  event: EventSummary;
  eventTask: MemberAssignmentEventTask | null;
}

export interface MemberDashboardData {
  upcomingAssignments: MemberDashboardAssignment[];
  activeAssignments: MemberDashboardAssignment[];
}

/* ===== Tahap 3 P0 Contracts ===== */

export interface MemberItem {
  id: number;
  fullName: string;
  division: Division;
  status: MemberStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MemberInput {
  fullName: string;
  division: Division;
}

export interface ServiceItem {
  id: number;
  name: Division;
}

export interface EventItem {
  id: number;
  name: string;
  description: string | null;
  startTime: string;
  endTime: string;
  services: ServiceItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateEventInput {
  name: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  serviceIds: number[];
}

export interface UpdateEventInput {
  name: string;
  description: string | null;
  startTime: string;
  endTime: string;
  serviceIds: number[];
}

export interface EquipmentItem {
  id: number;
  name: string;
  description: string | null;
  totalQuantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface EquipmentInput {
  name: string;
  description?: string | null;
  totalQuantity: number;
}

export interface EventEquipmentItem {
  eventId: number;
  equipmentId: number;
  quantity: number;
  createdAt: string;
  equipment: {
    id: number;
    name: string;
    description: string | null;
    totalQuantity: number;
  };
}

export interface AllocateEquipmentInput {
  equipmentId: number;
  quantity: number;
}

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "INVALID_CREDENTIALS"
  | "INVALID_CURRENT_PASSWORD"
  | "MUST_CHANGE_PASSWORD"
  | "AUTHENTICATION_REQUIRED"
  | "INVALID_TOKEN"
  | "TOKEN_REVOKED"
  | "FORBIDDEN"
  | "ACCOUNT_INACTIVE"
  | "ACCOUNT_NOT_FOUND"
  | "MEMBER_NOT_FOUND"
  | "MEMBER_ALREADY_HAS_ACCOUNT"
  | "MEMBER_HAS_ASSIGNMENTS"
  | "MEMBER_HAS_DEPENDENCIES"
  | "MEMBER_CONCURRENT_MODIFICATION"
  | "USERNAME_OR_EMAIL_TAKEN"
  | "SERVICE_NOT_FOUND"
  | "EVENT_NOT_FOUND"
  | "EVENT_SCHEDULE_LOCKED"
  | "EVENT_HAS_DEPENDENCIES"
  | "EVENT_CONCURRENT_MODIFICATION"
  | "EQUIPMENT_NOT_FOUND"
  | "EQUIPMENT_NAME_ALREADY_EXISTS"
  | "EQUIPMENT_QUANTITY_BELOW_ALLOCATED"
  | "EQUIPMENT_HAS_ALLOCATIONS"
  | "EQUIPMENT_CONCURRENT_MODIFICATION"
  | "EQUIPMENT_STOCK_INSUFFICIENT"
  | "EVENT_EQUIPMENT_NOT_FOUND"
  | "EVENT_EQUIPMENT_CONCURRENT_MODIFICATION"
  | "ASSIGNMENT_NOT_FOUND"
  | "ASSIGNMENT_ALREADY_EXISTS"
  | "ASSIGNMENT_SCHEDULE_CONFLICT"
  | "ASSIGNMENT_CONCURRENT_MODIFICATION"
  | "ASSIGNMENT_HAS_HISTORY"
  | "NOT_FOUND"
  | "INTERNAL_SERVER_ERROR"
  | "NETWORK_ERROR"
  | (string & {});
