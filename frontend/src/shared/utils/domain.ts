import type { Division, EventSummary, MemberStatus } from "../types/api";
import type { BadgeVariant } from "../components/StatusBadge";

export const PRISMA_INT_MAX = 2_147_483_647;

export const DIVISION_OPTIONS: Division[] = [
  "FOTOGRAFI",
  "VIDEOGRAFI",
  "BROADCAST",
  "DRONE",
  "LED",
];

export function parsePositiveInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num > PRISMA_INT_MAX) return null;
  return num;
}

export function getDivisionLabel(division: Division): string {
  const map: Record<Division, string> = {
    FOTOGRAFI: "Fotografi",
    VIDEOGRAFI: "Videografi",
    BROADCAST: "Broadcast",
    DRONE: "Drone",
    LED: "LED",
  };
  return map[division] ?? division;
}

export function getMemberStatusMeta(status: MemberStatus): {
  label: string;
  variant: BadgeVariant;
} {
  switch (status) {
    case "BERTUGAS":
      return { label: "Bertugas", variant: "warning" };
    case "AKAN_BERTUGAS":
      return { label: "Akan Bertugas", variant: "cream" };
    case "KOSONG":
      return { label: "Tersedia", variant: "success" };
  }
}

export type SchedulePhase = "berlangsung" | "mendatang" | "selesai";

export function getEventSchedulePhase(
  event: Pick<EventSummary, "startTime" | "endTime">,
  nowMs: number = Date.now(),
): SchedulePhase {
  const start = new Date(event.startTime).getTime();
  const end = new Date(event.endTime).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return "mendatang";
  if (nowMs >= end) return "selesai";
  if (nowMs >= start) return "berlangsung";
  return "mendatang";
}
