const express = require('express');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { E } = require('../utils/errors');
const {
  hasPermission,
  pubUser,
  tempPassword,
  checkPassword,
  guessFirst,
  PERM_KEYS,
} = require('../utils/helpers');
const { hashPassword } = require('../services/auth');
const { log, notify } = require('../services/audit');

const router = express.Router();
router.use(requireAuth);

function canViewMembers(actor) {
  return actor.role === 'SUPER_ADMIN' || hasPermission(actor, 'members.view') || hasPermission(actor, 'members.manage') || hasPermission(actor, 'admins.manage');
}

function canTouch(actor, target) {
  if (target.role === 'SUPER_ADMIN') return actor.id === target.id ? 'self' : false;
  if (actor.role === 'SUPER_ADMIN') return true;
  if (target.role === 'LECTURER') return false;
  if (hasPermission(actor, 'members.manage') && ['STUDENT', 'TECHNOLOGIST'].includes(target.role)) return true;
  if (hasPermission(actor, 'admins.manage') && target.role === 'ADMIN') return true;
  return false;
}

router.get('/', async (req, res, next) => {
  try {
    if (!canViewMembers(req.user)) throw E(403, 'You do not have permission to do that.');
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
    res.json({ users: users.map(pubUser) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const a = req.user;
    const b = req.body || {};
    const role = String(b.role || 'STUDENT').toUpperCase();

    if (!['STUDENT', 'TECHNOLOGIST', 'ADMIN', 'LECTURER'].includes(role) || role === 'SUPER_ADMIN') {
      throw E(400, 'Choose a valid role.');
    }
    if (role === 'LECTURER' && a.role !== 'SUPER_ADMIN') {
      throw E(403, 'Only the Super Admin can register a lecturer.');
    }
    if (role === 'ADMIN') {
      if (a.role !== 'SUPER_ADMIN' && !hasPermission(a, 'admins.manage')) {
        throw E(403, 'You do not have permission to create administrators.');
      }
    } else if (['STUDENT', 'TECHNOLOGIST'].includes(role)) {
      if (a.role !== 'SUPER_ADMIN' && !hasPermission(a, 'members.manage')) {
        throw E(403, 'You do not have permission to register members.');
      }
    }

    const fullName = String(b.fullName || '').trim();
    const matric = String(b.matric || '').trim();
    if (!fullName || fullName.length < 3) throw E(400, 'Enter the full name.');
    if (!matric || matric.length < 3) throw E(400, 'Enter a matriculation or staff number.');

    const existing = await prisma.user.findUnique({ where: { matric } });
    if (existing) throw E(409, 'An account with that matriculation number already exists.');

    let permissions = [];
    if (role === 'ADMIN') {
      const requested = Array.isArray(b.permissions) ? b.permissions : [];
      if (a.role === 'SUPER_ADMIN') {
        permissions = requested.filter((k) => PERM_KEYS.includes(k));
      } else {
        permissions = requested.filter((k) => hasPermission(a, k) && k !== 'admins.manage');
      }
    } else if (role === 'LECTURER') {
      permissions = Array.isArray(b.permissions) && b.permissions.length
        ? b.permissions.filter((k) => PERM_KEYS.includes(k))
        : ['members.view', 'members.manage', 'admins.manage', 'bookings.view', 'reports.view', 'audit.view'];
    }

    const pw = tempPassword();
    const passwordHash = await hashPassword(pw);
    const firstName = String(b.firstName || '').trim() || guessFirst(fullName);
    const showOnTeam = role === 'STUDENT' ? !!b.showOnTeam : false;
    let teamOrder = 0;
    if (showOnTeam) {
      const max = await prisma.user.aggregate({ _max: { teamOrder: true } });
      teamOrder = (max._max.teamOrder || 0) + 1;
    }

    const user = await prisma.user.create({
      data: {
        fullName,
        firstName,
        matric,
        role,
        email: String(b.email || '').trim(),
        phone: String(b.phone || '').trim(),
        passwordHash,
        mustChangePassword: true,
        active: true,
        showOnTeam,
        teamOrder,
        permissions,
        createdById: a.id,
      },
    });

    await log(a, 'USER_CREATED', 'user', user.id, `${user.fullName} (${user.role})`);
    res.status(201).json({ user: pubUser(user), tempPassword: pw });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const a = req.user;
    const t = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!t) throw E(404, 'User not found.');

    const ok = canTouch(a, t);
    if (!ok) {
      throw E(
        403,
        t.role === 'SUPER_ADMIN'
          ? 'The Super Admin account is protected and cannot be changed by others.'
          : 'You do not have permission to change this account.'
      );
    }

    const b = req.body || {};
    const data = {};

    if (t.role === 'SUPER_ADMIN') {
      // Only self can edit name/email/phone
      if (a.id !== t.id) throw E(403, 'The Super Admin account is protected and cannot be changed by others.');
      if (b.fullName !== undefined) data.fullName = String(b.fullName).trim();
      if (b.firstName !== undefined) data.firstName = String(b.firstName).trim();
      if (b.email !== undefined) data.email = String(b.email).trim();
      if (b.phone !== undefined) data.phone = String(b.phone).trim();
    } else {
      if (b.fullName !== undefined) data.fullName = String(b.fullName).trim();
      if (b.firstName !== undefined) data.firstName = String(b.firstName).trim();
      if (b.email !== undefined) data.email = String(b.email).trim();
      if (b.phone !== undefined) data.phone = String(b.phone).trim();

      if (b.active !== undefined) {
        if (t.role === 'LECTURER' && a.role !== 'SUPER_ADMIN') {
          throw E(403, 'Only the Super Admin can change a lecturer account.');
        }
        data.active = !!b.active;
      }

      if (b.showOnTeam !== undefined) {
        if (a.role !== 'SUPER_ADMIN' && !hasPermission(a, 'members.manage')) {
          throw E(403, 'You cannot change the public team list.');
        }
        data.showOnTeam = !!b.showOnTeam;
      }

      if (b.matric !== undefined) {
        if (a.role !== 'SUPER_ADMIN') throw E(403, 'Only the Super Admin can change a matric number.');
        const m = String(b.matric).trim();
        const clash = await prisma.user.findFirst({ where: { matric: m, NOT: { id: t.id } } });
        if (clash) throw E(409, 'An account with that matriculation number already exists.');
        data.matric = m;
      }

      if (b.role !== undefined) {
        const newRole = String(b.role).toUpperCase();
        if (newRole === 'SUPER_ADMIN' || !['STUDENT', 'TECHNOLOGIST', 'ADMIN', 'LECTURER'].includes(newRole)) {
          throw E(400, 'Choose a valid role.');
        }
        if (newRole === 'LECTURER' && a.role !== 'SUPER_ADMIN') {
          throw E(403, 'You cannot assign that role.');
        }
        const viaAdmins =
          a.role !== 'SUPER_ADMIN' &&
          hasPermission(a, 'admins.manage') &&
          ['STUDENT', 'TECHNOLOGIST', 'ADMIN'].includes(newRole) &&
          ['STUDENT', 'TECHNOLOGIST', 'ADMIN'].includes(t.role);
        if (a.role !== 'SUPER_ADMIN' && !viaAdmins) throw E(403, 'You cannot assign that role.');
        data.role = newRole;
        if (newRole === 'ADMIN' && a.role !== 'SUPER_ADMIN') {
          data.permissions = (b.permissions || []).filter(
            (k) => hasPermission(a, k) && k !== 'admins.manage'
          );
        }
      }

      if (b.suspendedUntil !== undefined && a.role === 'SUPER_ADMIN') {
        data.suspendedUntil = b.suspendedUntil ? new Date(b.suspendedUntil) : null;
      }
    }

    const updated = await prisma.user.update({ where: { id: t.id }, data });
    await log(a, 'USER_UPDATED', 'user', updated.id, updated.fullName);
    res.json({ user: pubUser(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const t = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!t) throw E(404, 'User not found.');
    if (t.role === 'SUPER_ADMIN') throw E(403, 'The Super Admin account cannot be removed.');
    if (req.user.role !== 'SUPER_ADMIN') {
      throw E(403, 'Only the Super Admin can remove accounts. You can deactivate this account instead.');
    }

    const activeHold = await prisma.booking.findFirst({
      where: { userId: t.id, status: { in: ['COLLECTED', 'RETURN_PENDING'] } },
    });
    if (activeHold) {
      throw E(409, 'This user still holds collected equipment. Record the return first.');
    }

    await prisma.user.delete({ where: { id: t.id } });
    await log(req.user, 'USER_DELETED', 'user', t.id, t.fullName);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reset-password', async (req, res, next) => {
  try {
    const t = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!t) throw E(404, 'User not found.');
    if (!canTouch(req.user, t) || t.role === 'SUPER_ADMIN') {
      throw E(403, 'You do not have permission to reset this password.');
    }
    const pw = tempPassword();
    const passwordHash = await hashPassword(pw);
    await prisma.user.update({
      where: { id: t.id },
      data: { passwordHash, mustChangePassword: true },
    });
    await log(req.user, 'PASSWORD_RESET', 'user', t.id, t.fullName);
    await notify(t.id, 'Password reset', 'An administrator reset your password. Sign in with the temporary password you were given and change it.', '/login');
    res.json({ tempPassword: pw });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/permissions', async (req, res, next) => {
  try {
    const a = req.user;
    const t = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!t) throw E(404, 'User not found.');
    if (t.role === 'SUPER_ADMIN') throw E(403, 'The Super Admin account cannot be changed.');
    if (t.role !== 'ADMIN' && t.role !== 'LECTURER') {
      throw E(400, 'Permissions apply only to administrators and lecturers.');
    }

    if (a.role !== 'SUPER_ADMIN' && !hasPermission(a, 'admins.manage')) {
      throw E(403, 'You do not have permission to do that.');
    }

    let perms = Array.isArray(req.body.permissions) ? req.body.permissions : [];
    perms = perms.filter((k) => PERM_KEYS.includes(k));
    if (a.role !== 'SUPER_ADMIN') {
      perms = perms.filter((k) => hasPermission(a, k) && k !== 'admins.manage');
    }

    const updated = await prisma.user.update({
      where: { id: t.id },
      data: { permissions: perms },
    });
    await log(a, 'PERMISSIONS_UPDATED', 'user', t.id, t.fullName);
    res.json({ user: pubUser(updated) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
