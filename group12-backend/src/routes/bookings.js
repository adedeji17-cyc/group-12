const express = require('express');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { E } = require('../utils/errors');
const {
  hasPermission,
  isSuspended,
  toMin,
  isoDate,
  ACTIVE_BOOKING_STATUSES,
  pubUser,
} = require('../utils/helpers');
const { log, notify, notifyMany } = require('../services/audit');

const router = express.Router();
router.use(requireAuth);

function mapBooking(b) {
  const now = new Date();
  let overdue = false;
  if (b.status === 'COLLECTED' && b.date && b.endTime) {
    const end = new Date(`${b.date}T${b.endTime}:00`);
    overdue = now > end;
  }
  return {
    id: b.id,
    ref: b.ref,
    equipmentId: b.equipmentId,
    equipment: b.equipment
      ? {
          id: b.equipment.id,
          tag: b.equipment.tag,
          name: b.equipment.name,
          status: b.equipment.status,
          condition: b.equipment.condition,
        }
      : null,
    userId: b.userId,
    user: b.user
      ? { id: b.user.id, fullName: b.user.fullName, matric: b.user.matric, role: b.user.role }
      : null,
    date: b.date,
    startTime: b.startTime,
    endTime: b.endTime,
    slotIds: b.slotIds,
    purpose: b.purpose,
    supervisor: b.supervisor || '',
    status: b.status,
    selfService: b.selfService,
    decidedBy: b.decidedById,
    decidedByName: b.decidedBy ? b.decidedBy.fullName : null,
    decidedAt: b.decidedAt ? b.decidedAt.toISOString() : null,
    decisionNote: b.decisionNote || '',
    collectedAt: b.collectedAt ? b.collectedAt.toISOString() : null,
    collectedBy: b.collectedById,
    returnedAt: b.returnedAt ? b.returnedAt.toISOString() : null,
    inspection: b.inspection,
    penalty: b.penalty,
    overduePenalty: b.overduePenalty,
    overdue,
    createdAt: b.createdAt ? b.createdAt.toISOString() : null,
  };
}

const bookingInclude = {
  equipment: true,
  user: true,
  decidedBy: true,
};

router.get('/', async (req, res, next) => {
  try {
    const scope = String(req.query.scope || 'mine');
    const canAll =
      hasPermission(req.user, 'bookings.view') || hasPermission(req.user, 'bookings.decide');
    if (scope === 'all' && !canAll) throw E(403, 'You do not have permission to do that.');

    const where = scope === 'all' ? {} : { userId: req.user.id };
    const list = await prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    });
    res.json({ bookings: list.map(mapBooking) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const u = req.user;
    if (!['STUDENT', 'LECTURER'].includes(u.role)) {
      throw E(403, 'Only students and lecturers can request bookings.');
    }
    if (isSuspended(u)) {
      throw E(403, 'Your account is temporarily suspended from making new bookings.');
    }

    const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    const b = req.body || {};
    const equipmentId = b.equipmentId;
    const date = String(b.date || '').trim();
    const slotIds = Array.isArray(b.slotIds) ? b.slotIds : [];
    const purpose = String(b.purpose || '').trim();
    const supervisor = String(b.supervisor || '').trim();

    if (!equipmentId) throw E(400, 'Select equipment.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw E(400, 'Choose a valid date.');
    if (purpose.length < 5) throw E(400, 'Describe the purpose in at least 5 characters.');
    if (!slotIds.length) throw E(400, 'Select at least one time slot.');

    const today = isoDate();
    if (date < today) throw E(400, 'You cannot book a date in the past.');
    const maxDays = settings ? settings.maxAdvanceDays : 14;
    const maxDate = new Date();
    maxDate.setDate(maxDate.getDate() + maxDays);
    if (date > isoDate(maxDate)) {
      throw E(400, `You can book at most ${maxDays} days in advance.`);
    }

    const dayOfWeek = new Date(date + 'T12:00:00').getDay(); // 0=Sun
    const labDays = settings && settings.labDays.length ? settings.labDays : [1, 2, 3, 4, 5];
    if (!labDays.includes(dayOfWeek)) {
      throw E(400, 'Bookings are only allowed on laboratory working days.');
    }

    const maxSlots = settings ? settings.maxSlotsPerBooking : 4;
    if (slotIds.length > maxSlots) {
      throw E(400, `You can select at most ${maxSlots} slots per booking.`);
    }

    const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
    if (!eq) throw E(404, 'Equipment not found.');
    if (eq.status !== 'AVAILABLE') throw E(400, 'This equipment is not available for booking.');
    if (eq.restriction === 'LECTURER_ONLY' && u.role !== 'LECTURER') {
      throw E(403, 'This equipment is reserved for lecturers.');
    }
    if (eq.restriction === 'SUPERVISED' && u.role === 'STUDENT' && !supervisor) {
      throw E(400, 'This equipment requires a supervisor name.');
    }

    // Overdue collected item blocks new bookings
    const overdueHold = await prisma.booking.findFirst({
      where: {
        userId: u.id,
        status: 'COLLECTED',
        overduePenalty: { not: null },
      },
    });
    if (overdueHold) {
      throw E(403, 'Return overdue equipment before making a new booking.');
    }

    const maxActive = settings ? settings.maxActiveBookings : 3;
    const activeCount = await prisma.booking.count({
      where: { userId: u.id, status: { in: ACTIVE_BOOKING_STATUSES } },
    });
    if (activeCount >= maxActive) {
      throw E(400, `You already have ${maxActive} active bookings. Complete or cancel one first.`);
    }

    const slots = await prisma.timeSlot.findMany({
      where: { id: { in: slotIds } },
      orderBy: { sortOrder: 'asc' },
    });
    if (slots.length !== slotIds.length) throw E(400, 'One or more time slots are invalid.');

    // Must be consecutive
    for (let i = 1; i < slots.length; i++) {
      if (toMin(slots[i].startTime) !== toMin(slots[i - 1].endTime)) {
        throw E(400, 'Selected time slots must be consecutive.');
      }
    }

    const startTime = slots[0].startTime;
    const endTime = slots[slots.length - 1].endTime;

    // Slot must not have started
    if (date === today) {
      const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
      if (toMin(startTime) <= nowMin) {
        throw E(400, 'You cannot book a time slot that has already started.');
      }
    }

    // Transaction with overlap check
    const booking = await prisma.$transaction(async (tx) => {
      const overlapping = await tx.booking.findMany({
        where: {
          equipmentId,
          date,
          status: { in: ACTIVE_BOOKING_STATUSES },
        },
      });
      const startM = toMin(startTime);
      const endM = toMin(endTime);
      for (const o of overlapping) {
        if (startM < toMin(o.endTime) && endM > toMin(o.startTime)) {
          throw E(409, 'That time overlaps an existing booking for this equipment.');
        }
      }

      const count = await tx.booking.count();
      const ref = 'BK-' + String(count + 1).padStart(5, '0');

      return tx.booking.create({
        data: {
          ref,
          equipmentId,
          userId: u.id,
          date,
          startTime,
          endTime,
          slotIds: slots.map((s) => s.id),
          purpose,
          supervisor,
          status: 'PENDING',
        },
        include: bookingInclude,
      });
    });

    // Notify technologists
    const techs = await prisma.user.findMany({
      where: {
        active: true,
        OR: [
          { role: 'TECHNOLOGIST' },
          { role: 'SUPER_ADMIN' },
          { permissions: { has: 'bookings.decide' } },
        ],
      },
      select: { id: true },
    });
    await notifyMany(
      techs.map((t) => t.id),
      'New booking request',
      `${u.fullName} requested ${eq.tag} on ${date} (${startTime}–${endTime}).`,
      '/app/bookings'
    );
    await log(u, 'BOOKING_CREATED', 'booking', booking.id, booking.ref);
    res.status(201).json({ booking: mapBooking(booking) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', async (req, res, next) => {
  try {
    if (!hasPermission(req.user, 'bookings.decide')) {
      throw E(403, 'You do not have permission to do that.');
    }
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: bookingInclude,
    });
    if (!booking) throw E(404, 'Booking not found.');
    if (booking.status !== 'PENDING') throw E(400, 'Only pending bookings can be approved.');

    const selfService = !!(req.body && req.body.selfService);
    const note = String((req.body && req.body.note) || '').trim();

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'APPROVED',
        selfService,
        decidedById: req.user.id,
        decidedAt: new Date(),
        decisionNote: note,
      },
      include: bookingInclude,
    });
    await notify(
      booking.userId,
      'Booking approved',
      `Your booking ${booking.ref} has been approved.${selfService ? ' You may collect the equipment yourself.' : ''}`,
      '/app/bookings'
    );
    await log(req.user, 'BOOKING_APPROVED', 'booking', booking.id, booking.ref);
    res.json({ booking: mapBooking(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reject', async (req, res, next) => {
  try {
    if (!hasPermission(req.user, 'bookings.decide')) {
      throw E(403, 'You do not have permission to do that.');
    }
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: bookingInclude,
    });
    if (!booking) throw E(404, 'Booking not found.');
    if (booking.status !== 'PENDING') throw E(400, 'Only pending bookings can be rejected.');
    const reason = String((req.body && req.body.reason) || '').trim();
    if (!reason) throw E(400, 'Provide a reason for rejection.');

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'REJECTED',
        decidedById: req.user.id,
        decidedAt: new Date(),
        decisionNote: reason,
      },
      include: bookingInclude,
    });
    await notify(
      booking.userId,
      'Booking rejected',
      `Your booking ${booking.ref} was rejected: ${reason}`,
      '/app/bookings'
    );
    await log(req.user, 'BOOKING_REJECTED', 'booking', booking.id, booking.ref);
    res.json({ booking: mapBooking(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: bookingInclude,
    });
    if (!booking) throw E(404, 'Booking not found.');
    if (!['PENDING', 'APPROVED'].includes(booking.status)) {
      throw E(400, 'Only pending or approved bookings can be cancelled.');
    }
    const isOwner = booking.userId === req.user.id;
    const canDecide = hasPermission(req.user, 'bookings.decide');
    if (!isOwner && !canDecide) throw E(403, 'You do not have permission to do that.');

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED' },
      include: bookingInclude,
    });
    await log(req.user, 'BOOKING_CANCELLED', 'booking', booking.id, booking.ref);
    res.json({ booking: mapBooking(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/collect', async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: bookingInclude,
    });
    if (!booking) throw E(404, 'Booking not found.');
    if (booking.status !== 'APPROVED') throw E(400, 'Only approved bookings can be collected.');

    const canDecide = hasPermission(req.user, 'bookings.decide');
    const isOwnerSelf =
      booking.userId === req.user.id && booking.selfService;
    if (!canDecide && !isOwnerSelf) {
      throw E(403, 'You do not have permission to record collection.');
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'COLLECTED',
        collectedAt: new Date(),
        collectedById: req.user.id,
      },
      include: bookingInclude,
    });
    await log(req.user, 'BOOKING_COLLECTED', 'booking', booking.id, booking.ref);
    res.json({ booking: mapBooking(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/return', async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: bookingInclude,
    });
    if (!booking) throw E(404, 'Booking not found.');
    if (booking.status !== 'COLLECTED') throw E(400, 'Only collected bookings can be returned.');

    const canDecide = hasPermission(req.user, 'bookings.decide');
    const isOwnerSelf = booking.userId === req.user.id && booking.selfService;
    if (!canDecide && !isOwnerSelf) {
      throw E(403, 'You do not have permission to record a return.');
    }

    // Self-service goes to RETURN_PENDING for inspection; staff can go straight via inspect
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'RETURN_PENDING',
        returnedAt: new Date(),
      },
      include: bookingInclude,
    });
    await log(req.user, 'BOOKING_RETURN_PENDING', 'booking', booking.id, booking.ref);
    res.json({ booking: mapBooking(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/inspect', async (req, res, next) => {
  try {
    if (!hasPermission(req.user, 'bookings.decide')) {
      throw E(403, 'You do not have permission to do that.');
    }
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: bookingInclude,
    });
    if (!booking) throw E(404, 'Booking not found.');
    if (!['COLLECTED', 'RETURN_PENDING'].includes(booking.status)) {
      throw E(400, 'This booking is not ready for inspection.');
    }

    const condition = String((req.body && req.body.condition) || 'GOOD').toUpperCase();
    const remarks = String((req.body && req.body.remarks) || '').trim();
    if (!['GOOD', 'DAMAGED', 'MISSING_PARTS'].includes(condition)) {
      throw E(400, 'Condition must be GOOD, DAMAGED or MISSING_PARTS.');
    }

    const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    const inspection = {
      condition,
      remarks,
      inspectedBy: req.user.id,
      inspectedByName: req.user.fullName,
      at: new Date().toISOString(),
    };

    const result = await prisma.$transaction(async (tx) => {
      let faultId = null;
      let penalty = null;
      let eqStatus = booking.equipment.status;
      let eqCondition = condition;

      if (condition !== 'GOOD') {
        const count = await tx.faultReport.count();
        const ref = 'FT-' + String(count + 1).padStart(5, '0');
        const fault = await tx.faultReport.create({
          data: {
            ref,
            equipmentId: booking.equipmentId,
            description:
              condition === 'DAMAGED'
                ? `Damage found on return of ${booking.ref}. ${remarks}`
                : `Missing parts found on return of ${booking.ref}. ${remarks}`,
            severity: condition === 'DAMAGED' ? 'HIGH' : 'CRITICAL',
            reportedById: req.user.id,
            status: 'OPEN',
            source: 'INSPECTION',
            bookingId: booking.id,
            remarks: [{ at: new Date().toISOString(), by: req.user.fullName, text: remarks }],
          },
        });
        faultId = fault.id;
        eqStatus = condition === 'DAMAGED' ? 'UNDER_REPAIR' : 'UNAVAILABLE';

        const days = settings ? settings.damagePenaltyDays : 7;
        const suspendUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        penalty = {
          type: 'DAMAGE',
          condition,
          days,
          suspendedUntil: suspendUntil.toISOString(),
          appliedAt: new Date().toISOString(),
        };
        await tx.user.update({
          where: { id: booking.userId },
          data: { suspendedUntil: suspendUntil },
        });
      }

      await tx.equipment.update({
        where: { id: booking.equipmentId },
        data: { status: eqStatus, condition: eqCondition },
      });

      await tx.equipmentReturn.create({
        data: {
          bookingId: booking.id,
          equipmentId: booking.equipmentId,
          returnedAt: booking.returnedAt || new Date(),
          receivedBy: req.user.id,
          condition,
          remarks,
          faultId,
        },
      });

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          status: 'RETURNED',
          returnedAt: booking.returnedAt || new Date(),
          inspection,
          penalty,
        },
        include: bookingInclude,
      });
    });

    if (condition !== 'GOOD') {
      await notify(
        booking.userId,
        'Equipment inspection — issue found',
        `Inspection of ${booking.ref} found: ${condition}. A temporary booking suspension may apply.`,
        '/app/bookings'
      );
    } else {
      await notify(
        booking.userId,
        'Equipment returned',
        `Your booking ${booking.ref} has been inspected and closed.`,
        '/app/bookings'
      );
    }
    await log(req.user, 'BOOKING_INSPECTED', 'booking', booking.id, `${booking.ref} — ${condition}`);
    res.json({ booking: mapBooking(result) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
