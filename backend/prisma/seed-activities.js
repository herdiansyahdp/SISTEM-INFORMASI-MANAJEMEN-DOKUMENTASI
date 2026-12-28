import 'dotenv/config';
import { checkTarget, insertActivities, planActivities } from './development-activities.js';

const args = process.argv.slice(2);
const plan = planActivities();
if (!args.length) {
  console.table(plan.events.map((e) => ({
    kegiatan: e.name, divisi: e.division,
    mulaiWIB: e.startTime.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
    anggota: e.usernames.join(', '), alat: e.tools.join(', '),
  })));
  console.log('Pratinjau rencana baru. Jadwal tersimpan tidak digeser saat seed ulang.');
} else if (args.length === 1 && args[0] === '--apply') {
  checkTarget(process.env);
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  try {
    console.log(await prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw`SELECT DATABASE() AS dbName`;
      if (row.dbName !== 'simdok_dev') throw new Error('Database tidak sesuai.');
      return insertActivities(tx, plan);
    }, { isolationLevel: 'Serializable', timeout: 30000 }));
  } finally {
    await prisma.$disconnect();
  }
} else {
  throw new Error('Gunakan tanpa argumen untuk pratinjau atau --apply untuk menyimpan.');
}
