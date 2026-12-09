import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackfillPreview, runBackfillPreview } from '../prisma/backfill-m2b-preview.js';

describe('M2b backfill preview & audit', () => {
  it('maps unambiguous single-service assignments matching member division without guessing status', () => {
    const report = buildBackfillPreview({
      services: [
        { id: 1, name: 'FOTOGRAFI' },
        { id: 2, name: 'VIDEOGRAFI' },
      ],
      events: [
        {
          id: 10,
          name: 'Seminar Kampus',
          startTime: new Date('2026-10-01T08:00:00.000Z'),
          endTime: new Date('2026-10-01T11:00:00.000Z'),
        },
      ],
      eventServices: [{ eventId: 10, serviceId: 1 }],
      members: [{ id: 5, fullName: 'Budi', division: 'FOTOGRAFI' }],
      assignments: [{ id: 100, eventId: 10, eventTaskId: null, memberId: 5, status: 'MENUNGGU_KONFIRMASI' }],
      eventTasks: [],
      statusHistories: [],
    });

    assert.equal(report.mode, 'READ_ONLY_PREVIEW');
    assert.equal(report.summary.mappableCount, 1);
    assert.equal(report.summary.needsReviewCount, 0);
    assert.equal(report.mappable[0].assignmentId, 100);
    assert.equal(report.mappable[0].targetServiceId, 1);
    assert.equal(report.mappable[0].statusReviewRequired, true);
    assert.equal(report.targetEventTasks.length, 1);
    assert.equal(report.targetEventTasks[0].action, 'CREATE_EVENT_TASK');
    assert.equal(report.targetEventTasks[0].requiredMemberCount, 1);
  });

  it('marks ambiguous, mismatched, or serviceless assignments as needs_review', () => {
    const report = buildBackfillPreview({
      services: [
        { id: 1, name: 'FOTOGRAFI' },
        { id: 2, name: 'VIDEOGRAFI' },
      ],
      events: [
        {
          id: 10,
          name: 'Multi Service',
          startTime: new Date('2026-10-01T08:00:00.000Z'),
          endTime: new Date('2026-10-01T11:00:00.000Z'),
        },
        {
          id: 11,
          name: 'Mismatch Service',
          startTime: new Date('2026-10-02T08:00:00.000Z'),
          endTime: new Date('2026-10-02T11:00:00.000Z'),
        },
        {
          id: 12,
          name: 'No Service',
          startTime: new Date('2026-10-03T08:00:00.000Z'),
          endTime: new Date('2026-10-03T11:00:00.000Z'),
        },
      ],
      eventServices: [
        { eventId: 10, serviceId: 1 },
        { eventId: 10, serviceId: 2 },
        { eventId: 11, serviceId: 2 },
      ],
      members: [{ id: 5, fullName: 'Budi', division: 'FOTOGRAFI' }],
      assignments: [
        { id: 101, eventId: 10, eventTaskId: null, memberId: 5 },
        { id: 102, eventId: 11, eventTaskId: null, memberId: 5 },
        { id: 103, eventId: 12, eventTaskId: null, memberId: 5 },
      ],
      eventTasks: [],
      statusHistories: [],
    });

    assert.equal(report.summary.mappableCount, 0);
    assert.equal(report.summary.needsReviewCount, 3);
    assert.equal(report.needsReview[0].reasons[0].code, 'AMBIGUOUS_MULTI_SERVICE_EVENT');
    assert.equal(report.needsReview[1].reasons[0].code, 'DIVISION_SERVICE_MISMATCH');
    assert.equal(report.needsReview[2].reasons[0].code, 'NO_EVENT_SERVICES');
  });

  it('detects schedule overlaps, duplicate member names, and unassigned event services', () => {
    const report = buildBackfillPreview({
      services: [{ id: 1, name: 'FOTOGRAFI' }],
      events: [
        {
          id: 10,
          name: 'Event A',
          startTime: new Date('2026-10-01T08:00:00.000Z'),
          endTime: new Date('2026-10-01T11:00:00.000Z'),
        },
        {
          id: 11,
          name: 'Event B',
          startTime: new Date('2026-10-01T10:00:00.000Z'),
          endTime: new Date('2026-10-01T12:00:00.000Z'),
        },
      ],
      eventServices: [
        { eventId: 10, serviceId: 1 },
        { eventId: 11, serviceId: 1 },
      ],
      members: [
        { id: 5, fullName: 'Siti Aminah', division: 'FOTOGRAFI' },
        { id: 6, fullName: 'siti aminah', division: 'FOTOGRAFI' },
      ],
      assignments: [
        { id: 101, eventId: 10, eventTaskId: null, memberId: 5 },
        { id: 102, eventId: 11, eventTaskId: null, memberId: 5 },
      ],
      eventTasks: [],
      statusHistories: [],
    });

    const conflictTypes = report.conflicts.map((item) => item.type);
    assert.ok(conflictTypes.includes('MEMBER_SCHEDULE_OVERLAP'));
    assert.ok(conflictTypes.includes('DUPLICATE_MEMBER_NAME'));
    assert.equal(report.unassignedEventServices.length, 0);
  });

  it('queries Prisma using read-only findMany calls only', async () => {
    const findManyCalls = [];
    const mockModel = (name, rows = []) => ({
      findMany: async () => {
        findManyCalls.push(name);
        return rows;
      },
    });

    const prismaMock = {
      event: mockModel('event'),
      service: mockModel('service'),
      eventService: mockModel('eventService'),
      assignment: mockModel('assignment'),
      eventTask: mockModel('eventTask'),
      member: mockModel('member'),
      assignmentStatusHistory: mockModel('assignmentStatusHistory'),
    };

    const report = await runBackfillPreview(prismaMock);
    assert.equal(report.mode, 'READ_ONLY_PREVIEW');
    assert.equal(findManyCalls.length, 7);
  });
});
