import { z } from 'zod';

const PRISMA_INT_MAX = 2_147_483_647;

export const eventIdParamSchema = z.object({
  eventId: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const eventEquipmentParamsSchema = z.object({
  eventId: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
  equipmentId: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const allocateEquipmentSchema = z.object({
  equipmentId: z.number().int().min(1).max(PRISMA_INT_MAX),
  quantity: z.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();
