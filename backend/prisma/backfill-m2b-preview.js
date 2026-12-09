import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

function hasValidTimeRange(event) {
  if (!event?.startTime || !event?.endTime) return false;
  const start = new Date(event.startTime).getTime();
  const end = new Date(event.endTime).getTime();
  return Number.isFinite(start) && Number.isFinite(end) && end > start;
}

function indexBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

export function buildBackfillPreview({
  events = [],
  services = [],
  eventServices = [],
  assignments = [],
  eventTasks = [],
  members = [],
  statusHistories = [],
}) {
  const eventById = new Map(events.map((event) => [event.id, event]));
  const serviceById = new Map(services.map((service) => [service.id, service]));
  const memberById = new Map(members.map((member) => [member.id, member]));
  const eventServicesByEventId = indexBy(eventServices, (row) => row.eventId);
  const existingTasksByPair = indexBy(eventTasks, (task) => `${task.eventId}:${task.serviceId}`);
  const historiesByAssignmentId = indexBy(statusHistories, (row) => row.assignmentId);

  const mappable = [];
  const needsReview = [];
  const alreadyLinked = [];
  const targetTasksByPair = new Map();
  const conflicts = [];

  for (const [pairKey, tasks] of existingTasksByPair.entries()) {
    if (tasks.length > 1) {
      conflicts.push({
        type: 'MULTIPLE_EXISTING_TASKS_FOR_EVENT_SERVICE',
        pairKey,
        eventTaskIds: tasks.map((task) => task.id),
        message: 'Terdapat lebih dari satu EventTask untuk pasangan event dan service yang sama.',
      });
    }
  }

  const membersByName = indexBy(
    members.filter((member) => typeof member.fullName === 'string' && member.fullName.trim() !== ''),
    (member) => member.fullName.trim().toLowerCase(),
  );
  for (const [normalizedName, group] of membersByName.entries()) {
    if (group.length > 1) {
      conflicts.push({
        type: 'DUPLICATE_MEMBER_NAME',
        normalizedName,
        memberIds: group.map((member) => member.id),
        message: 'Terdapat beberapa anggota dengan nama lengkap yang sama.',
      });
    }
  }

  for (const assignment of assignments) {
    if (assignment.eventTaskId !== null && assignment.eventTaskId !== undefined) {
      alreadyLinked.push({
        assignmentId: assignment.id,
        eventId: assignment.eventId,
        eventTaskId: assignment.eventTaskId,
        memberId: assignment.memberId,
      });
      continue;
    }

    const event = eventById.get(assignment.eventId) ?? null;
    const member = memberById.get(assignment.memberId) ?? null;
    const eventServiceRows = eventServicesByEventId.get(assignment.eventId) ?? [];
    const hasHistory = (historiesByAssignmentId.get(assignment.id)?.length ?? 0) > 0;
    const reviewReasons = [];

    if (!event) {
      reviewReasons.push({
        code: 'EVENT_NOT_FOUND',
        detail: 'Event untuk assignment ini tidak ditemukan.',
      });
    } else if (!hasValidTimeRange(event)) {
      reviewReasons.push({
        code: 'INVALID_EVENT_TIME_RANGE',
        detail: 'Jadwal event tidak valid (endTime harus setelah startTime).',
      });
    }

    if (!member) {
      reviewReasons.push({
        code: 'MEMBER_NOT_FOUND',
        detail: 'Anggota untuk assignment ini tidak ditemukan.',
      });
    }

    let resolvedService = null;
    const candidateServices = eventServiceRows
      .map((row) => serviceById.get(row.serviceId))
      .filter(Boolean);

    if (event && member) {
      if (candidateServices.length === 0) {
        reviewReasons.push({
          code: 'NO_EVENT_SERVICES',
          detail: 'Event tidak memiliki layanan di event_services; tidak boleh menebak dari divisi anggota.',
        });
      } else if (candidateServices.length === 1) {
        const soleService = candidateServices[0];
        if (soleService.name === member.division) {
          resolvedService = soleService;
        } else {
          reviewReasons.push({
            code: 'DIVISION_SERVICE_MISMATCH',
            detail: `Layanan tunggal event (${soleService.name}) berbeda dengan divisi anggota (${member.division}).`,
          });
        }
      } else {
        const divisionMatches = candidateServices.filter((service) => service.name === member.division);
        reviewReasons.push({
          code: 'AMBIGUOUS_MULTI_SERVICE_EVENT',
          detail: 'Event memiliki lebih dari satu layanan; penentuan EventTask perlu konfirmasi admin.',
          candidateServiceIds: candidateServices.map((service) => service.id),
          matchingDivisionServiceIds: divisionMatches.map((service) => service.id),
        });
      }
    }

    if (reviewReasons.length > 0 || !resolvedService) {
      needsReview.push({
        assignmentId: assignment.id,
        eventId: assignment.eventId,
        memberId: assignment.memberId,
        memberDivision: member?.division ?? null,
        statusReviewRequired: !hasHistory,
        reasons: reviewReasons,
      });
      continue;
    }

    const pairKey = `${event.id}:${resolvedService.id}`;
    const existingTasks = existingTasksByPair.get(pairKey) ?? [];
    if (existingTasks.length > 1) {
      needsReview.push({
        assignmentId: assignment.id,
        eventId: event.id,
        memberId: member.id,
        memberDivision: member.division,
        statusReviewRequired: !hasHistory,
        reasons: [
          {
            code: 'MULTIPLE_EXISTING_TASKS_FOR_EVENT_SERVICE',
            detail: 'Terdapat lebih dari satu EventTask eksisting untuk pasangan event dan service ini.',
          },
        ],
      });
      continue;
    }

    if (!targetTasksByPair.has(pairKey)) {
      const existingTask = existingTasks[0] ?? null;
      targetTasksByPair.set(pairKey, {
        pairKey,
        action: existingTask ? 'REUSE_EXISTING_TASK' : 'CREATE_EVENT_TASK',
        existingEventTaskId: existingTask?.id ?? null,
        eventId: event.id,
        eventName: event.name,
        serviceId: resolvedService.id,
        serviceName: resolvedService.name,
        initialStatus: existingTask?.status ?? 'BELUM_DIMULAI',
        assignmentIds: [],
        memberIds: [],
      });
    }

    const targetTask = targetTasksByPair.get(pairKey);
    if (targetTask.memberIds.includes(member.id)) {
      conflicts.push({
        type: 'DUPLICATE_MEMBER_IN_TARGET_TASK',
        pairKey,
        memberId: member.id,
        assignmentIds: [...targetTask.assignmentIds, assignment.id],
        message: 'Lebih dari satu assignment memetakan anggota yang sama ke EventTask tujuan.',
      });
    }
    targetTask.assignmentIds.push(assignment.id);
    targetTask.memberIds.push(member.id);

    mappable.push({
      assignmentId: assignment.id,
      eventId: event.id,
      memberId: member.id,
      memberDivision: member.division,
      targetTaskPairKey: pairKey,
      targetExistingEventTaskId: targetTask.existingEventTaskId,
      targetServiceId: resolvedService.id,
      targetServiceName: resolvedService.name,
      statusReviewRequired: !hasHistory,
      statusNote: hasHistory
        ? 'Memiliki histori status terverifikasi.'
        : 'LEGACY_STATUS_UNVERIFIED: status assignment lama tidak ditebak dari tanggal event.',
    });
  }

  const targetEventTasks = Array.from(targetTasksByPair.values()).map((task) => ({
    ...task,
    requiredMemberCount: Math.max(1, task.assignmentIds.length),
  }));

  const unassignedEventServices = [];
  for (const row of eventServices) {
    const pairKey = `${row.eventId}:${row.serviceId}`;
    const hasExistingTask = existingTasksByPair.has(pairKey);
    const hasPlannedTask = targetTasksByPair.has(pairKey);
    if (!hasExistingTask && !hasPlannedTask) {
      const service = serviceById.get(row.serviceId);
      unassignedEventServices.push({
        eventId: row.eventId,
        serviceId: row.serviceId,
        serviceName: service?.name ?? null,
        proposedAction: 'CREATE_EVENT_TASK',
        requiredMemberCount: 1,
        initialStatus: 'BELUM_DIMULAI',
      });
    }
  }

  const assignmentsByMember = indexBy(assignments, (row) => row.memberId);
  for (const [memberId, memberAssignments] of assignmentsByMember.entries()) {
    const withValidEvent = memberAssignments
      .map((assignment) => ({ assignment, event: eventById.get(assignment.eventId) }))
      .filter(({ event }) => hasValidTimeRange(event))
      .sort((left, right) => new Date(left.event.startTime) - new Date(right.event.startTime));

    for (let i = 0; i < withValidEvent.length; i += 1) {
      for (let j = i + 1; j < withValidEvent.length; j += 1) {
        const first = withValidEvent[i];
        const second = withValidEvent[j];
        if (new Date(second.event.startTime) < new Date(first.event.endTime)) {
          conflicts.push({
            type: 'MEMBER_SCHEDULE_OVERLAP',
            memberId,
            assignmentIds: [first.assignment.id, second.assignment.id],
            eventIds: [first.event.id, second.event.id],
            message: 'Anggota memiliki jadwal assignment lama yang saling bertumpukan.',
          });
        }
      }
    }
  }

  return {
    mode: 'READ_ONLY_PREVIEW',
    generatedAt: new Date().toISOString(),
    summary: {
      totalEvents: events.length,
      totalServices: services.length,
      totalEventServices: eventServices.length,
      totalAssignments: assignments.length,
      alreadyLinkedCount: alreadyLinked.length,
      mappableCount: mappable.length,
      needsReviewCount: needsReview.length,
      targetEventTasksCount: targetEventTasks.length,
      unassignedEventServicesCount: unassignedEventServices.length,
      conflictsCount: conflicts.length,
    },
    mappable,
    targetEventTasks,
    unassignedEventServices,
    needsReview,
    alreadyLinked,
    conflicts,
  };
}

export async function runBackfillPreview(prismaClient) {
  const [events, services, eventServices, assignments, eventTasks, members, statusHistories] = await Promise.all([
    prismaClient.event.findMany({
      select: { id: true, name: true, startTime: true, endTime: true },
    }),
    prismaClient.service.findMany({
      select: { id: true, name: true },
    }),
    prismaClient.eventService.findMany({
      select: { eventId: true, serviceId: true },
    }),
    prismaClient.assignment.findMany({
      select: { id: true, eventId: true, eventTaskId: true, memberId: true, status: true },
    }),
    prismaClient.eventTask.findMany({
      select: { id: true, eventId: true, serviceId: true, requiredMemberCount: true, status: true },
    }),
    prismaClient.member.findMany({
      select: { id: true, fullName: true, division: true },
    }),
    prismaClient.assignmentStatusHistory.findMany({
      select: { id: true, assignmentId: true },
    }),
  ]);

  return buildBackfillPreview({
    events,
    services,
    eventServices,
    assignments,
    eventTasks,
    members,
    statusHistories,
  });
}

const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const prisma = new PrismaClient();
  try {
    const report = await runBackfillPreview(prisma);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}
