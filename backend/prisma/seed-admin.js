export async function seedInitialAdmin({ prisma, env, hashPassword }) {
  const adminFields = ['SIMDOK_ADMIN_NAME', 'SIMDOK_ADMIN_USERNAME', 'SIMDOK_ADMIN_EMAIL', 'SIMDOK_ADMIN_PASSWORD'];
  const configured = adminFields.filter((field) => env[field]);

  if (configured.length === 0) return;

  if (configured.length !== adminFields.length) {
    throw new Error('Set all SIMDOK_ADMIN_NAME, SIMDOK_ADMIN_USERNAME, SIMDOK_ADMIN_EMAIL, and SIMDOK_ADMIN_PASSWORD values to create the initial administrator.');
  }

  const username = env.SIMDOK_ADMIN_USERNAME.trim();
  const email = env.SIMDOK_ADMIN_EMAIL.trim().toLowerCase();
  const name = env.SIMDOK_ADMIN_NAME.trim();

  if (!username || !email || !name || !env.SIMDOK_ADMIN_PASSWORD.trim()) {
    throw new Error('Initial administrator configuration must not contain blank values.');
  }

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
    select: { username: true, email: true, role: true, isActive: true },
  });

  if (existing) {
    if (existing.username !== username || existing.email !== email) {
      throw new Error('An account already uses the configured administrator username or email. No administrator account was created.');
    }

    if (existing.role !== 'ADMIN') {
      throw new Error('The configured account is not an administrator. Verify the account identity and resolve its role explicitly; seed will not change existing accounts.');
    }

    if (!existing.isActive) {
      throw new Error('The configured administrator is inactive. Seed will not reactivate existing accounts.');
    }

    return;
  }

  if (Buffer.byteLength(env.SIMDOK_ADMIN_PASSWORD, 'utf8') > 72 || env.SIMDOK_ADMIN_PASSWORD.length < 8) {
    throw new Error('Initial administrator password must contain at least 8 characters and at most 72 UTF-8 bytes.');
  }

  const passwordHash = await hashPassword(env.SIMDOK_ADMIN_PASSWORD, 12);
  await prisma.user.create({
    data: {
      name,
      username,
      email,
      passwordHash,
      role: 'ADMIN',
    },
  });
}
