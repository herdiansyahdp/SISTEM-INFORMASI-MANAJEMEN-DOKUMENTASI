import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient, Division } from '@prisma/client';

const prisma = new PrismaClient();

try {
  for (const name of Object.values(Division)) {
    await prisma.service.upsert({ where: { name }, update: {}, create: { name } });
  }

  const adminFields = ['SIMDOK_ADMIN_NAME', 'SIMDOK_ADMIN_USERNAME', 'SIMDOK_ADMIN_EMAIL', 'SIMDOK_ADMIN_PASSWORD'];
  const configured = adminFields.filter((field) => process.env[field]);
  if (configured.length > 0 && configured.length !== adminFields.length) {
    throw new Error('Set all SIMDOK_ADMIN_NAME, SIMDOK_ADMIN_USERNAME, SIMDOK_ADMIN_EMAIL, and SIMDOK_ADMIN_PASSWORD values to create the initial administrator.');
  }

  if (configured.length === adminFields.length) {
    const username = process.env.SIMDOK_ADMIN_USERNAME.trim();
    const email = process.env.SIMDOK_ADMIN_EMAIL.trim().toLowerCase();
    const existing = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
      select: { username: true, email: true },
    });

    if (!existing) {
      const passwordHash = await bcrypt.hash(process.env.SIMDOK_ADMIN_PASSWORD, 12);
      await prisma.user.create({
        data: {
          name: process.env.SIMDOK_ADMIN_NAME.trim(),
          username,
          email,
          passwordHash,
        },
      });
    } else if (existing.username !== username || existing.email !== email) {
      throw new Error('An account already uses the configured administrator username or email. No administrator account was created.');
    }
  }

  console.log('Service catalog seeded. Initial administrator handled from environment configuration.');
} finally {
  await prisma.$disconnect();
}
