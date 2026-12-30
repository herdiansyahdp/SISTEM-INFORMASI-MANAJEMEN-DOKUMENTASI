import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { members, seedMembers } from './development-members.js';

const args = process.argv.slice(2);
if (args.length === 0) {
  console.table(members);
  console.log('Pratinjau saja. Gunakan --apply untuk menulis ke simdok_dev.');
} else if (args.length === 1 && args[0] === '--apply') {
  const prisma = new PrismaClient();
  try {
    console.log(await seedMembers(prisma, process.env, bcrypt.hash));
  } finally {
    await prisma.$disconnect();
  }
} else {
  throw new Error('Opsi yang didukung hanya --apply.');
}
