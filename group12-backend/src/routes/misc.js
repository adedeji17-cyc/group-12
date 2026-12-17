const express = require('express');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { E } = require('../utils/errors');
const { hasPermission, PERM_CATALOG, ACTIVE_BOOKING_STATUSES } = require('../utils/helpers');
const { log } = require('../services/audit');

const router = express.Router();

// Health (no auth)
router.get('/health', (req, res) => {
  res.json({ ok: true, service: 'group12-api', time: new Date().toISOString() });
});

// Notifications
router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const list = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      notifications: list.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        link: n.link,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read', requireAuth, async (req, res, next) => {
  try {
    const ids = req.body && Array.isArray(req.body.ids) ? req.body.ids : null;
    if (ids && ids.length) {
      await prisma.notification.updateMany({
        where: { userId: req.user.id, id: { in: ids } },
        data: { read: true },
      });
    } else {
      await prisma.notification.updateMany({
        where: { userId: req.user.id, read: false },
        data: { read: true },
      });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Audit
router.get('/audit', requireAuth, async (req, res, next) => {
  try {
    if (!hasPermission(req.user, 'audit.view') && req.user.role !== 'SUPER_ADMIN') {
      throw E(403, 'You do not have permission to do that.');
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
    let list = await prisma.auditLog.findMany({
      orderBy: { at: 'desc' },
      take: limit * 2,
    });
    if (q) {
      list = list.filter(
        (a) =>
          (a.actorName || '').toLowerCase().includes(q) ||
          (a.action || '').toLowerCase().includes(q) ||
          (a.entity || '').toLowerCase().includes(q) ||
          (a.detail || '').toLowerCase().includes(q)
      );
    }
    list = list.slice(0, limit);
    res.json({
      audit: list.map((a) => ({
        id: a.id,
        at: a.at.toISOString(),
        actorId: a.actorId,
        actorName: a.actorName,
        action: a.action,
        entity: a.entity,
        entityId: a.entityId,
        detail: a.detail,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Settings
router.get('/settings', requireAuth, async (req, res, next) => {
  try {
    let settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    if (!settings) {
      settings = await prisma.appSettings.create({ data: { id: 1 } });
    }
    const slots = await prisma.timeSlot.findMany({ orderBy: { sortOrder: 'asc' } });
    res.json({
      settings: {
        projectName: settings.projectName,
        lecturerInChargeId: settings.lecturerInChargeId,
        maxActiveBookings: settings.maxActiveBookings,
        maxAdvanceDays: settings.maxAdvanceDays,
        maxSlotsPerBooking: settings.maxSlotsPerBooking,
        graceMinutes: settings.graceMinutes,
        damagePenaltyDays: settings.damagePenaltyDays,
        overduePenaltyDays: settings.overduePenaltyDays,
        strictCollectionDate: settings.strictCollectionDate,
        labDays: settings.labDays,
        timeSlots: slots.map((s) => ({
          id: s.id,
          startTime: s.startTime,
          endTime: s.endTime,
        })),
      },
      permissionCatalog: PERM_CATALOG.map(([key, label, description]) => ({
        key,
        label,
        description,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      throw E(403, 'Only the Super Admin can change settings.');
    }
    const b = req.body || {};
    const data = {};
    if (b.projectName !== undefined) data.projectName = String(b.projectName).trim();
    if (b.lecturerInChargeId !== undefined) data.lecturerInChargeId = b.lecturerInChargeId || null;
    if (b.maxActiveBookings !== undefined) data.maxActiveBookings = parseInt(b.maxActiveBookings, 10);
    if (b.maxAdvanceDays !== undefined) data.maxAdvanceDays = parseInt(b.maxAdvanceDays, 10);
    if (b.maxSlotsPerBooking !== undefined) data.maxSlotsPerBooking = parseInt(b.maxSlotsPerBooking, 10);
    if (b.graceMinutes !== undefined) data.graceMinutes = parseInt(b.graceMinutes, 10);
    if (b.damagePenaltyDays !== undefined) data.damagePenaltyDays = parseInt(b.damagePenaltyDays, 10);
    if (b.overduePenaltyDays !== undefined) data.overduePenaltyDays = parseInt(b.overduePenaltyDays, 10);
    if (b.strictCollectionDate !== undefined) data.strictCollectionDate = !!b.strictCollectionDate;
    if (b.labDays !== undefined && Array.isArray(b.labDays)) data.labDays = b.labDays.map(Number);

    const settings = await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, ...data },
      update: data,
    });

    // Optional time slot replacement
    if (Array.isArray(b.timeSlots) && b.timeSlots.length) {
      await prisma.timeSlot.deleteMany({});
      let order = 0;
      for (const s of b.timeSlots) {
        await prisma.timeSlot.create({
          data: {
            startTime: s.startTime,
            endTime: s.endTime,
            sortOrder: order++,
          },
        });
      }
    }

    await log(req.user, 'SETTINGS_UPDATED', 'settings', '1', '');
    const slots = await prisma.timeSlot.findMany({ orderBy: { sortOrder: 'asc' } });
    res.json({
      settings: {
        projectName: settings.projectName,
        lecturerInChargeId: settings.lecturerInChargeId,
        maxActiveBookings: settings.maxActiveBookings,
        maxAdvanceDays: settings.maxAdvanceDays,
        maxSlotsPerBooking: settings.maxSlotsPerBooking,
        graceMinutes: settings.graceMinutes,
        damagePenaltyDays: settings.damagePenaltyDays,
        overduePenaltyDays: settings.overduePenaltyDays,
        strictCollectionDate: settings.strictCollectionDate,
        labDays: settings.labDays,
        timeSlots: slots.map((s) => ({
          id: s.id,
          startTime: s.startTime,
          endTime: s.endTime,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Stats overview — shape matches frontend portal.js expectations
router.get('/stats/overview', requireAuth, async (req, res, next) => {
  try {
    const u = req.user;
    const canAll =
      hasPermission(u, 'bookings.view') || hasPermission(u, 'bookings.decide') || u.role === 'SUPER_ADMIN';
    const bookingWhere = canAll ? {} : { userId: u.id };

    const [bookings, equipment, faults, userCount, labs] = await Promise.all([
      prisma.booking.findMany({
        where: bookingWhere,
        include: { equipment: true },
      }),
      prisma.equipment.findMany(),
      prisma.faultReport.findMany({
        where: canAll || hasPermission(u, 'faults.manage') || hasPermission(u, 'reports.view')
          ? {}
          : { reportedById: u.id },
      }),
      hasPermission(u, 'members.view') || u.role === 'SUPER_ADMIN'
        ? prisma.user.count()
        : Promise.resolve(null),
      prisma.laboratory.findMany(),
    ]);

    const today = new Date();
    const todayStr =
      today.getFullYear() +
      '-' +
      String(today.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(today.getDate()).padStart(2, '0');

    function isOverdue(b) {
      if (b.status !== 'COLLECTED') return false;
      const end = new Date(`${b.date}T${b.endTime}:00`);
      return new Date() > end;
    }

    const byStatus = {};
    bookings.forEach((b) => {
      byStatus[b.status] = (byStatus[b.status] || 0) + 1;
    });

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(
        d.getFullYear() +
          '-' +
          String(d.getMonth() + 1).padStart(2, '0') +
          '-' +
          String(d.getDate()).padStart(2, '0')
      );
    }

    const util = {};
    bookings.forEach((b) => {
      if (b.status === 'REJECTED' || b.status === 'CANCELLED') return;
      const o = util[b.equipmentId] || (util[b.equipmentId] = { count: 0, hours: 0, name: b.equipment ? b.equipment.name : 'Removed' });
      o.count++;
      const [sh, sm] = b.startTime.split(':').map(Number);
      const [eh, em] = b.endTime.split(':').map(Number);
      o.hours += (eh * 60 + em - (sh * 60 + sm)) / 60;
    });

    const labCounts = {};
    bookings.forEach((b) => {
      if (b.status === 'REJECTED' || b.status === 'CANCELLED') return;
      if (b.equipment && b.equipment.laboratoryId) {
        labCounts[b.equipment.laboratoryId] = (labCounts[b.equipment.laboratoryId] || 0) + 1;
      }
    });

    const faultsBy = {};
    faults.forEach((f) => {
      faultsBy[f.status] = (faultsBy[f.status] || 0) + 1;
    });

    let recent = [];
    if (hasPermission(u, 'audit.view') || u.role === 'SUPER_ADMIN') {
      const logs = await prisma.auditLog.findMany({
        where: { NOT: { action: 'LOGIN' } },
        orderBy: { at: 'desc' },
        take: 8,
      });
      recent = logs.map((a) => ({
        id: a.id,
        at: a.at.toISOString(),
        actorId: a.actorId,
        actorName: a.actorName,
        action: a.action,
        entity: a.entity,
        entityId: a.entityId,
        detail: a.detail,
      }));
    }

    const suspendedUntil =
      u.suspendedUntil && new Date(u.suspendedUntil) > new Date()
        ? u.suspendedUntil.toISOString()
        : null;

    res.json({
      role: u.role,
      counts: {
        equipmentTotal: equipment.length,
        equipmentAvailable: equipment.filter((e) => e.status === 'AVAILABLE').length,
        equipmentRepair: equipment.filter((e) => e.status === 'UNDER_REPAIR' || e.status === 'UNAVAILABLE').length,
        pending: bookings.filter((b) => b.status === 'PENDING').length,
        approved: bookings.filter((b) => b.status === 'APPROVED').length,
        out: bookings.filter((b) => b.status === 'COLLECTED').length,
        awaitingInspection: bookings.filter((b) => b.status === 'RETURN_PENDING').length,
        overdue: bookings.filter(isOverdue).length,
        today: bookings.filter(
          (b) =>
            b.date === todayStr &&
            ['PENDING', 'APPROVED', 'COLLECTED', 'RETURN_PENDING', 'RETURNED'].includes(b.status)
        ).length,
        total: bookings.length,
        openFaults: faults.filter((f) => f.status === 'OPEN' || f.status === 'IN_PROGRESS').length,
        users: userCount,
      },
      scope: canAll ? 'all' : 'mine',
      bookingsByDay: days.map((d) => ({
        date: d,
        count: bookings.filter(
          (b) => b.date === d && b.status !== 'REJECTED' && b.status !== 'CANCELLED'
        ).length,
      })),
      statusBreakdown: Object.keys(byStatus).map((k) => ({ status: k, count: byStatus[k] })),
      utilisation: Object.keys(util)
        .map((id) => ({
          equipmentId: id,
          name: util[id].name,
          count: util[id].count,
          hours: util[id].hours,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
      labs: labs.map((l) => ({ labId: l.id, name: l.name, bookings: labCounts[l.id] || 0 })),
      faultsByStatus: Object.keys(faultsBy).map((k) => ({ status: k, count: faultsBy[k] })),
      suspendedUntil,
      recent,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
