const divisions = ['FOTOGRAFI', 'VIDEOGRAFI', 'BROADCAST', 'DRONE', 'LED'];

export const members = divisions.flatMap((division) =>
  [1, 2, 3].map((number) => {
    const username = 'demo_' + division.toLowerCase() + '_' + number;
    return {
      fullName: 'Demo ' + division + ' ' + number,
      division,
      username,
      email: username + '@example.com',
    };
  }),
);

export function checkEnvironment(env) {
  const url = new URL(env.DATABASE_URL);
  if (env.NODE_ENV !== 'development' || url.protocol !== 'mysql:' ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/simdok_dev' || url.search || url.hash) {
    throw new Error('Gunakan database lokal simdok_dev dalam mode development.');
  }
  const password = env.SIMDOK_DEMO_PASSWORD;
  if (!password?.trim() || password.length < 8 || Buffer.byteLength(password) > 72 ||
      password === env.SIMDOK_ADMIN_PASSWORD) {
    throw new Error('Gunakan sandi demo tersendiri, minimal 8 karakter dan maksimal 72 byte.');
  }
  return password;
}

export async function seedMembers(prisma, env, hash) {
  const password = checkEnvironment(env);
  // Hitung hash sebelum transaksi agar koneksi tidak menunggu proses bcrypt.
  const hashes = new Map();
  for (const { username } of members) {
    hashes.set(username, await hash(password, 12));
  }
  return prisma.$transaction(async (tx) => {
    let created = 0;
    for (const { username, email, fullName, division } of members) {
      const account = await tx.user.findFirst({
        where: { OR: [{ username }, { email }] },
        select: {
          username: true, email: true, role: true,
          member: { select: { fullName: true, division: true } },
        },
      });
      if (account) {
        if (account.username !== username || account.email !== email ||
            account.role !== 'ANGGOTA' || account.member?.fullName !== fullName ||
            account.member?.division !== division) {
          throw new Error('Konflik identitas akun demo ' + username);
        }
        continue;
      }
      await tx.user.create({
        data: {
          username, email, name: fullName, role: 'ANGGOTA',
          passwordHash: hashes.get(username), mustChangePassword: true,
          member: { create: { fullName, division } },
        },
      });
      created++;
    }
    return { created, skipped: members.length - created };
  }, { isolationLevel: 'Serializable', timeout: 15000 });
}
