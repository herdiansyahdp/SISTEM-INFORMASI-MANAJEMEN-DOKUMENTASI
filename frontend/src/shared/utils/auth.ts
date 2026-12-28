import type { Role } from "../types/api";

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function getDefaultRouteForRole(role: Role): string {
  return role === "ADMIN" ? "/admin" : "/";
}

export function getRoleLabel(role: Role): string {
  return role === "ADMIN" ? "Administrator" : "Anggota";
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
