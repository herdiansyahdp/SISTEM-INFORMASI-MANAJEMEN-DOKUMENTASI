import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createDashboardService } from '../src/services/dashboard.service.js';

const now = new Date('2026-12-25T12:00:00Z');
const event = (start, end) => ({
  startTime: new Date(now.getTime() + start * 60_000),
  endTime: new Date(now.getTime() + end * 60_000),
});
const rows = [
  { id: 1, memberId: 1, status: 'MENUNGGU_KONFIRMASI', event: event(0, 30) },
  { id: 2, memberId: 1, status: 'DITERIMA', event: event(30, 60) },
  { id: 3, memberId: 1, status: 'BERJALAN', event: event(-30, 0) },
  { id: 4, memberId: 1, status: 'DITOLAK', event: event(-10, 10) },
  { id: 5, memberId: 1, status: 'DIBATALKAN', event: event(-10, 10) },
  { id: 6, memberId: 1, status: 'SELESAI', event: event(-10, 10) },
  { id: 7, memberId: 2, status: 'MENUNGGU_KONFIRMASI', event: event(-10, 10) },
];

function service() {
  return createDashboardService({
    clock: () => now,
    prisma: {
      event: { count: async () => 0 },
      assignment: {
        count: async ({ where }) => {
          if (typeof where.status === 'string') {
            return rows.filter((row) => row.status === where.status).length;
          }
          assert.deepEqual(where.event, { is: { startTime: { lte: now }, endTime: { gt: now } } });
          assert.deepEqual(where.status.notIn, ['DITOLAK', 'DIBATALKAN', 'SELESAI']);
          return rows.filter((row) =>
            !where.status.notIn.includes(row.status)
            && row.event.startTime <= where.event.is.startTime.lte
            && row.event.endTime > where.event.is.endTime.gt).length;
        },
        findMany: async ({ where }) => rows.filter((row) => row.memberId === where.memberId),
      },
      eventTask: { findMany: async () => [] },
      member: { findMany: async () => [] },
      equipment: { findMany: async () => [
        { id: 1, name: 'Camera', totalQuantity: 3, events: [
          { quantity: 2, event: event(-15, 15) },
          { quantity: 1, event: event(0, 15) },
          { quantity: 3, event: event(15, 30) },
        ] },
      ] },
    },
  });
}

it('uses half-open event intervals and excludes terminal assignments for both roles', async () => {
  const dashboard = service();
  const admin = await dashboard.getAdminDashboard();
  const first = await dashboard.getMemberDashboard(1);
  const second = await dashboard.getMemberDashboard(2);
  assert.deepEqual(first.activeAssignments.map(({ id }) => id), [1]);
  assert.deepEqual(first.upcomingAssignments.map(({ id }) => id), [1, 2]);
  assert.deepEqual(second.activeAssignments.map(({ id }) => id), [7]);
  assert.deepEqual(second.upcomingAssignments.map(({ id }) => id), [7]);
  assert.equal(admin.activeAssignmentsCount, first.activeAssignments.length + second.activeAssignments.length);
});

it('treats adjacent equipment allocations as non-overlapping', async () => {
  const admin = await service().getAdminDashboard();
  assert.equal(admin.lowStockEquipment.length, 1);
  assert.equal(admin.lowStockEquipment[0].peakAllocated, 3);
  assert.equal(admin.lowStockEquipment[0].availableQuantity, 0);
});
