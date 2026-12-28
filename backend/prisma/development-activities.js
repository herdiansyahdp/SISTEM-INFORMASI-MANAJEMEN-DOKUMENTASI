import { members } from './development-members.js';

const groups = [
  ['FOTOGRAFI', 'Wisuda', 'Foto Angkatan', 'Kamera Foto', 'Lensa Potret', 'Lampu Kilat'],
  ['VIDEOGRAFI', 'Profil Kampus', 'Festival Seni', 'Kamera Video', 'Gimbal', 'Mikrofon'],
  ['BROADCAST', 'Seminar Nasional', 'Dialog Alumni', 'Mixer Audio', 'Encoder', 'Switcher'],
  ['DRONE', 'Pemetaan Kampus', 'Panorama Lapangan', 'Drone', 'Baterai Drone', 'Filter ND'],
  ['LED', 'Pembukaan Expo', 'Penutupan Expo', 'Panel LED', 'Prosesor LED', 'Kabel HDMI'],
];

export function planActivities(now = new Date()) {
  const events = [];
  const equipment = [];
  const day = 86400000;
  // Pukul 09.00 WIB, mulai besok. Setiap kegiatan berlangsung dua jam.
  const first = Math.floor((now.getTime() + 7 * 3600000) / day) * day + day + 2 * 3600000;
  for (const [division, a, b, ...tools] of groups) {
    const crew = members.filter((m) => m.division === division);
    const names = tools.map((name) => '[DB04] ' + name);
    for (const name of names) equipment.push({ name, totalQuantity: 2 });
    for (const [i, title] of [a, b].entries()) {
      const time = first + events.length * day;
      events.push({
        name: '[DB04] ' + title, division,
        startTime: new Date(time), endTime: new Date(time + 7200000),
        usernames: crew.slice(i, i + 2).map((m) => m.username),
        tools: [names[0], names[i + 1]],
      });
    }
  }
  return { events, equipment };
}

export function checkTarget(env) {
  const url = new URL(env.DATABASE_URL);
  if (env.NODE_ENV !== 'development' || url.protocol !== 'mysql:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/simdok_dev' || url.search || url.hash) {
    throw new Error('DB-04 hanya untuk simdok_dev lokal dalam mode development.');
  }
}

export async function insertActivities(tx, plan) {
  // Hanya mengisi basis data tanpa kegiatan dan alat. Jangan menimpa data manual.
  const existing = await tx.event.findMany({ select: { name: true } });
  const stock = await tx.equipment.findMany({ select: { name: true } });
  if (existing.length || stock.length) {
    const matches = (actual, expected) => actual.length === expected.length &&
      expected.every((item) => actual.some((row) => row.name === item.name));
    if (matches(existing, plan.events) && matches(stock, plan.equipment)) {
      return { created: 0, reason: 'Nama kegiatan dan alat sudah ada. Relasi tidak diubah.' };
    }
    throw new Error('Kegiatan atau alat sudah terisi sebagian atau berbeda. Periksa data tanpa reset.');
  }
  const accounts = await tx.user.findMany({
    where: { username: { in: members.map((m) => m.username) }, role: 'ANGGOTA', isActive: true },
    select: { username: true, email: true, member: { select: { id: true, division: true, fullName: true } } },
  });
  const ids = new Map();
  for (const m of members) {
    const user = accounts.find((u) => u.username === m.username);
    if (!user?.member || user.email !== m.email || user.member.division !== m.division ||
        user.member.fullName !== m.fullName) throw new Error('Periksa akun DB-03 ' + m.username);
    ids.set(m.username, user.member.id);
  }
  const tools = new Map();
  for (const data of plan.equipment) {
    const row = await tx.equipment.create({ data });
    tools.set(row.name, row.id);
  }
  const services = new Map();
  for (const { division, usernames, tools: names, ...data } of plan.events) {
    if (!services.has(division)) {
      const service = await tx.service.upsert({
        where: { name: division }, create: { name: division }, update: {},
      });
      services.set(division, service.id);
    }
    const { id: eventId } = await tx.event.create({ data });
    await tx.eventService.create({ data: { eventId, serviceId: services.get(division) } });
    await tx.assignment.createMany({ data: usernames.map((username) => ({
      eventId, memberId: ids.get(username),
    })) });
    await tx.eventEquipment.createMany({ data: names.map((name) => ({
      eventId, equipmentId: tools.get(name), quantity: 1,
    })) });
  }
  return { events: plan.events.length, equipment: tools.size, services: services.size };
}
