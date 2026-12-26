function computeStaffing(task) {
  let acceptedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;

  for (const assignment of task.assignments) {
    if (
      assignment.status === 'DITERIMA'
      || assignment.status === 'BERJALAN'
      || assignment.status === 'SELESAI'
    ) {
      acceptedCount += 1;
    } else if (assignment.status === 'MENUNGGU_KONFIRMASI') {
      pendingCount += 1;
    } else if (assignment.status === 'DITOLAK') {
      rejectedCount += 1;
    }
  }

  let staffingStatus;
  if (task.assignments.length === 0) {
    staffingStatus = 'BELUM_DITUGASKAN';
  } else if (acceptedCount >= task.requiredMemberCount) {
    staffingStatus = 'TERPENUHI';
  } else if (acceptedCount + pendingCount < task.requiredMemberCount) {
    staffingStatus = 'KURANG_PERSONEL';
  } else if (pendingCount > 0) {
    staffingStatus = 'MENUNGGU_KONFIRMASI';
  } else {
    staffingStatus = 'KURANG_PERSONEL';
  }

  return {
    staffingStatus,
    acceptedCount,
    pendingCount,
    rejectedCount,
    shortageCount: Math.max(0, task.requiredMemberCount - acceptedCount),
  };
}

function computePeakUsage(allocations) {
  const points = [];
  for (const allocation of allocations) {
    points.push({ time: new Date(allocation.event.startTime).getTime(), delta: allocation.quantity });
    points.push({ time: new Date(allocation.event.endTime).getTime(), delta: -allocation.quantity });
  }
  points.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let current = 0;
  let max = 0;
  for (const point of points) {
    current += point.delta;
    if (current > max) max = current;
  }
  return max;
}

const TERMINAL_ASSIGNMENT_STATUSES = ['DITOLAK', 'DIBATALKAN', 'SELESAI'];

export function createDashboardService({ prisma, clock = () => new Date() }) {
  return {
    async getAdminDashboard() {
      const now = clock();

      const [
        upcomingEventsCount,
        activeAssignmentsCount,
        pendingConfirmationsCount,
        rejectedAssignmentsCount,
        openTasks,
        members,
        equipmentRows,
      ] = await Promise.all([
        prisma.event.count({ where: { endTime: { gt: now } } }),
        prisma.assignment.count({
          where: {
            status: { notIn: TERMINAL_ASSIGNMENT_STATUSES },
            event: { is: { startTime: { lte: now }, endTime: { gt: now } } },
          },
        }),
        prisma.assignment.count({ where: { status: 'MENUNGGU_KONFIRMASI' } }),
        prisma.assignment.count({ where: { status: 'DITOLAK' } }),
        prisma.eventTask.findMany({
          where: { status: { notIn: ['SELESAI', 'DIBATALKAN'] } },
          orderBy: [{ staffingDeadline: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            eventId: true,
            serviceId: true,
            requiredMemberCount: true,
            roleNote: true,
            staffingDeadline: true,
            status: true,
            event: { select: { id: true, name: true, startTime: true, endTime: true } },
            service: { select: { id: true, name: true } },
            assignments: { select: { id: true, status: true } },
          },
        }),
        prisma.member.findMany({
          select: {
            id: true,
            assignments: {
              where: { event: { is: { endTime: { gt: now } } } },
              select: { event: { select: { startTime: true, endTime: true } } },
            },
          },
        }),
        prisma.equipment.findMany({
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            description: true,
            totalQuantity: true,
            events: {
              where: { event: { is: { endTime: { gt: now } } } },
              select: {
                quantity: true,
                event: { select: { startTime: true, endTime: true } },
              },
            },
          },
        }),
      ]);

      let tasksNeedingReplacementCount = 0;
      let tasksUnassignedCount = 0;
      let tasksUnderstaffedCount = 0;
      let overdueStaffingCount = 0;
      const tasksNeedingReplacement = [];

      for (const task of openTasks) {
        const metrics = computeStaffing(task);
        if (metrics.staffingStatus === 'KURANG_PERSONEL') {
          tasksNeedingReplacementCount += 1;
          if (tasksNeedingReplacement.length < 10) {
            const { assignments: _assignments, ...taskData } = task;
            tasksNeedingReplacement.push({ ...taskData, ...metrics });
          }
        }
        if (metrics.staffingStatus === 'BELUM_DITUGASKAN') {
          tasksUnassignedCount += 1;
        }
        if (metrics.shortageCount > 0) {
          tasksUnderstaffedCount += 1;
          if (task.staffingDeadline && new Date(task.staffingDeadline) < now) {
            overdueStaffingCount += 1;
          }
        }
      }

      const membersByStatus = { BERTUGAS: 0, AKAN_BERTUGAS: 0, KOSONG: 0 };
      for (const member of members) {
        const events = member.assignments.map(({ event }) => event);
        if (events.some(({ startTime, endTime }) => startTime <= now && now < endTime)) {
          membersByStatus.BERTUGAS += 1;
        } else if (events.some(({ startTime }) => startTime > now)) {
          membersByStatus.AKAN_BERTUGAS += 1;
        } else {
          membersByStatus.KOSONG += 1;
        }
      }

      const lowStockEquipment = [];
      for (const eq of equipmentRows) {
        const peakAllocated = computePeakUsage(eq.events);
        const availableQuantity = Math.max(0, eq.totalQuantity - peakAllocated);
        if (availableQuantity <= 1) {
          lowStockEquipment.push({
            id: eq.id,
            name: eq.name,
            description: eq.description,
            totalQuantity: eq.totalQuantity,
            peakAllocated,
            availableQuantity,
          });
        }
      }

      return {
        upcomingEventsCount,
        activeAssignmentsCount,
        pendingConfirmationsCount,
        rejectedAssignmentsCount,
        tasksNeedingReplacementCount,
        tasksUnassignedCount,
        tasksUnderstaffedCount,
        overdueStaffingCount,
        tasksNeedingReplacement,
        membersByStatus,
        lowStockEquipment,
      };
    },

    async getMemberDashboard(memberId) {
      if (!memberId) {
        return {
          upcomingAssignments: [],
          pendingConfirmations: [],
          activeAssignments: [],
          recentNotifications: [],
          unreadCount: 0,
        };
      }

      const now = clock();
      const assignments = await prisma.assignment.findMany({
        where: { memberId },
        orderBy: [{ event: { startTime: 'asc' } }, { id: 'asc' }],
        select: {
          id: true,
          eventId: true,
          eventTaskId: true,
          memberId: true,
          status: true,
          rejectionReason: true,
          confirmationDeadline: true,
          createdAt: true,
          updatedAt: true,
          event: { select: { id: true, name: true, startTime: true, endTime: true } },
          eventTask: {
            select: {
              id: true,
              roleNote: true,
              status: true,
              service: { select: { id: true, name: true } },
            },
          },
        },
      });

      const pendingConfirmations = [];
      const activeAssignments = [];
      const upcomingAssignments = [];

      for (const assignment of assignments) {
        if (assignment.status === 'MENUNGGU_KONFIRMASI') {
          pendingConfirmations.push(assignment);
        }
        const isTerminal = TERMINAL_ASSIGNMENT_STATUSES.includes(assignment.status);
        if (!isTerminal && assignment.event && new Date(assignment.event.endTime) > now) {
          upcomingAssignments.push(assignment);
          if (new Date(assignment.event.startTime) <= now) {
            activeAssignments.push(assignment);
          }
        }
      }

      return {
        upcomingAssignments,
        pendingConfirmations,
        activeAssignments,
        // Notification module/table is not yet in schema.prisma; safe empty fallback.
        recentNotifications: [],
        unreadCount: 0,
      };
    },
  };
}
