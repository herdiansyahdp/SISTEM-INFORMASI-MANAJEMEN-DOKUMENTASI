import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Division } from '@prisma/client';
import { seedInitialAdmin } from './seed-admin.js';

const prisma = new PrismaClient();

try {
  for (const name of Object.values(Division)) {
    await prisma.service.upsert({ where: { name }, update: {}, create: { name } });
  }

  await seedInitialAdmin({ prisma, env: process.env, hashPassword: bcrypt.hash });

  console.log('Service catalog seeded. Initial administrator handled from environment configuration.');
} finally {
  await prisma.$disconnect();
}
