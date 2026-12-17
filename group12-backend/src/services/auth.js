const argon2 = require('argon2');
const { prisma } = require('../db');
const { E } = require('../utils/errors');
const {
  randomToken,
  randomCode,
  checkPassword,
  norm,
  PORTALS,
  meUser,
  isSuspended,
} = require('../utils/helpers');

const SESSION_DAYS = 7;
const LOCKOUT_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 5;
const RECOVERY_MINUTES = 15;

async function hashPassword(plain) {
  return argon2.hash(plain, { type: argon2.argon2id });
}

async function verifyPassword(hash, plain) {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

async function createSession(userId, req) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: {
      userId,
      token,
      expiresAt,
      userAgent: req.get('user-agent') || null,
      ip: req.ip || null,
    },
  });
  return { token, expiresAt };
}

async function destroySession(token) {
  if (!token) return;
  await prisma.session.deleteMany({ where: { token } });
}

async function getUserFromSession(token) {
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (!session.user.active) return null;
  return session.user;
}

async function checkLockout(matric) {
  const key = norm(matric);
  const row = await prisma.loginAttempt.findUnique({ where: { matric: key } });
  if (row && row.lockedUntil && row.lockedUntil > new Date()) {
    const mins = Math.ceil((row.lockedUntil - new Date()) / 60000);
    throw E(429, `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
  }
}

async function recordFailedLogin(matric) {
  const key = norm(matric);
  const row = await prisma.loginAttempt.findUnique({ where: { matric: key } });
  const attempts = (row ? row.attempts : 0) + 1;
  const data = { attempts, updatedAt: new Date() };
  if (attempts >= LOCKOUT_ATTEMPTS) {
    data.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
    data.attempts = 0;
  }
  await prisma.loginAttempt.upsert({
    where: { matric: key },
    create: { matric: key, ...data },
    update: data,
  });
}

async function clearLoginAttempts(matric) {
  const key = norm(matric);
  await prisma.loginAttempt.deleteMany({ where: { matric: key } });
}

async function login({ portal, matric, firstName, password }, req) {
  if (!matric || !password) throw E(401, 'Invalid credentials.');
  await checkLockout(matric);

  const user = await prisma.user.findUnique({ where: { matric: String(matric).trim() } });
  if (!user || !user.active) {
    await recordFailedLogin(matric);
    throw E(401, 'Invalid credentials.');
  }

  const allowed = PORTALS[portal];
  if (!allowed || !allowed.includes(user.role)) {
    await recordFailedLogin(matric);
    throw E(401, 'Invalid credentials.');
  }

  if (portal === 'member') {
    if (!firstName || norm(firstName) !== norm(user.firstName)) {
      await recordFailedLogin(matric);
      throw E(401, 'Invalid credentials.');
    }
  }

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    await recordFailedLogin(matric);
    throw E(401, 'Invalid credentials.');
  }

  await clearLoginAttempts(matric);
  const session = await createSession(user.id, req);
  return { user: meUser(user), mustChangePassword: user.mustChangePassword, session };
}

async function changePassword(user, { currentPassword, newPassword }) {
  const err = checkPassword(newPassword);
  if (err) throw E(400, err);
  const ok = await verifyPassword(user.passwordHash, currentPassword);
  if (!ok) throw E(400, 'Current password is incorrect.');
  const passwordHash = await hashPassword(newPassword);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false },
  });
  return meUser(updated);
}

async function requestRecovery({ matric, firstName }) {
  // Always same response to avoid enumeration
  const generic = {
    message: 'If an account matches those details, a recovery code has been issued. Contact a laboratory administrator to receive it.',
  };
  if (!matric || !firstName) return generic;

  const user = await prisma.user.findUnique({ where: { matric: String(matric).trim() } });
  if (!user || !user.active || norm(user.firstName) !== norm(firstName)) {
    return generic;
  }

  const code = randomCode();
  const codeHash = await hashPassword(code);
  const expiresAt = new Date(Date.now() + RECOVERY_MINUTES * 60 * 1000);

  await prisma.recoveryCode.create({
    data: { userId: user.id, codeHash, expiresAt },
  });

  // Notify staff with members.manage
  const staff = await prisma.user.findMany({
    where: {
      active: true,
      OR: [
        { role: 'SUPER_ADMIN' },
        { role: 'LECTURER' },
        { permissions: { has: 'members.manage' } },
      ],
    },
  });

  const title = 'Password recovery requested';
  const message = `${user.fullName} (${user.matric}) requested a password recovery code. Code: ${code} (valid ${RECOVERY_MINUTES} minutes). Share it securely with the student.`;
  for (const s of staff) {
    if (s.id === user.id) continue;
    await prisma.notification.create({
      data: { userId: s.id, title, message, link: '/app/members' },
    });
  }

  // In non-production, log for testing only
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[recovery] code for ${user.matric}: ${code}`);
  }

  return generic;
}

async function confirmRecovery({ matric, code, newPassword }) {
  if (!matric || !code || !newPassword) throw E(400, 'Provide matric, code and new password.');
  const err = checkPassword(newPassword);
  if (err) throw E(400, err);

  const user = await prisma.user.findUnique({ where: { matric: String(matric).trim() } });
  if (!user || !user.active) throw E(400, 'Invalid recovery code or it has expired.');

  const codes = await prisma.recoveryCode.findMany({
    where: { userId: user.id, used: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  let matched = null;
  for (const c of codes) {
    if (await verifyPassword(c.codeHash, String(code).trim())) {
      matched = c;
      break;
    }
  }
  if (!matched) throw E(400, 'Invalid recovery code or it has expired.');

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    }),
    prisma.recoveryCode.update({
      where: { id: matched.id },
      data: { used: true },
    }),
  ]);

  return { ok: true, message: 'Password updated. You can sign in now.' };
}

module.exports = {
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  getUserFromSession,
  login,
  changePassword,
  requestRecovery,
  confirmRecovery,
};
