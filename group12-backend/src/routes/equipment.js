const express = require('express');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { E } = require('../utils/errors');
const { hasPermission, toMin, ACTIVE_BOOKING_STATUSES } = require('../utils/helpers');
const { log } = require('../services/audit');

const router = express.Router();
router.use(requireAuth);

function needEquipManage(user) {
  if (!hasPermission(user, 'equipment.manage')) {
    throw E(403, 'You do not have permission to do that.');
  }
}

// ---- Laboratories
router.get('/laboratories', async (req, res, next) => {
  try {
    const laboratories = await prisma.laboratory.findMany({ orderBy: { code: 'asc' } });
    res.json({ laboratories });
  } catch (err) {
    next(err);
  }
});

router.post('/laboratories', async (req, res, next) => {
  try {
    needEquipManage(req.user);
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    const name = String(b.name || '').trim();
    if (!code || !name) throw E(400, 'Code and name are required.');
    const existing = await prisma.laboratory.findUnique({ where: { code } });
    if (existing) throw E(409, 'A laboratory with that code already exists.');
    const lab = await prisma.laboratory.create({
      data: {
        code,
        name,
        location: String(b.location || '').trim(),
        inCharge: String(b.inCharge || '').trim(),
      },
    });
    await log(req.user, 'LAB_CREATED', 'laboratory', lab.id, lab.name);
    res.status(201).json({ laboratory: lab });
  } catch (err) {
    next(err);
  }
});

router.patch('/laboratories/:id', async (req, res, next) => {
  try {
    needEquipManage(req.user);
    const lab = await prisma.laboratory.findUnique({ where: { id: req.params.id } });
    if (!lab) throw E(404, 'Laboratory not found.');
    const b = req.body || {};
    const data = {};
    if (b.name !== undefined) data.name = String(b.name).trim();
    if (b.location !== undefined) data.location = String(b.location).trim();
    if (b.inCharge !== undefined) data.inCharge = String(b.inCharge).trim();
    if (b.code !== undefined) {
      const code = String(b.code).trim().toUpperCase();
      const clash = await prisma.laboratory.findFirst({ where: { code, NOT: { id: lab.id } } });
      if (clash) throw E(409, 'A laboratory with that code already exists.');
      data.code = code;
    }
    const updated = await prisma.laboratory.update({ where: { id: lab.id }, data });
    await log(req.user, 'LAB_UPDATED', 'laboratory', updated.id, updated.name);
    res.json({ laboratory: updated });
  } catch (err) {
    next(err);
  }
});

// ---- Equipment
function mapEquipment(e) {
  return {
    id: e.id,
    tag: e.tag,
    name: e.name,
    category: e.category,
    laboratoryId: e.laboratoryId,
    laboratory: e.laboratory || null,
    description: e.description,
    serial: e.serial,
    bench: e.bench,
    status: e.status,
    condition: e.condition,
    restriction: e.restriction,
    createdAt: e.createdAt ? e.createdAt.toISOString() : null,
  };
}

router.get('/equipment', async (req, res, next) => {
  try {
    const list = await prisma.equipment.findMany({
      include: { laboratory: true },
      orderBy: { tag: 'asc' },
    });
    res.json({ equipment: list.map(mapEquipment) });
  } catch (err) {
    next(err);
  }
});

router.post('/equipment', async (req, res, next) => {
  try {
    needEquipManage(req.user);
    const b = req.body || {};
    const tag = String(b.tag || '').trim().toUpperCase();
    const name = String(b.name || '').trim();
    if (!tag || !name) throw E(400, 'Tag and name are required.');
    const existing = await prisma.equipment.findUnique({ where: { tag } });
    if (existing) throw E(409, 'Equipment with that tag already exists.');

    const eq = await prisma.equipment.create({
      data: {
        tag,
        name,
        category: String(b.category || '').trim(),
        laboratoryId: b.laboratoryId || null,
        description: String(b.description || '').trim(),
        serial: String(b.serial || '').trim(),
        bench: String(b.bench || '').trim(),
        status: b.status || 'AVAILABLE',
        condition: b.condition || 'GOOD',
        restriction: b.restriction || 'NONE',
      },
      include: { laboratory: true },
    });
    await log(req.user, 'EQUIPMENT_CREATED', 'equipment', eq.id, `${eq.tag} — ${eq.name}`);
    res.status(201).json({ equipment: mapEquipment(eq) });
  } catch (err) {
    next(err);
  }
});

router.patch('/equipment/:id', async (req, res, next) => {
  try {
    needEquipManage(req.user);
    const eq = await prisma.equipment.findUnique({ where: { id: req.params.id } });
    if (!eq) throw E(404, 'Equipment not found.');
    const b = req.body || {};
    const data = {};
    if (b.name !== undefined) data.name = String(b.name).trim();
    if (b.category !== undefined) data.category = String(b.category).trim();
    if (b.laboratoryId !== undefined) data.laboratoryId = b.laboratoryId || null;
    if (b.description !== undefined) data.description = String(b.description).trim();
    if (b.serial !== undefined) data.serial = String(b.serial).trim();
    if (b.bench !== undefined) data.bench = String(b.bench).trim();
    if (b.status !== undefined) data.status = b.status;
    if (b.condition !== undefined) data.condition = b.condition;
    if (b.restriction !== undefined) data.restriction = b.restriction;
    if (b.tag !== undefined) {
      const tag = String(b.tag).trim().toUpperCase();
      const clash = await prisma.equipment.findFirst({ where: { tag, NOT: { id: eq.id } } });
      if (clash) throw E(409, 'Equipment with that tag already exists.');
      data.tag = tag;
    }
    const updated = await prisma.equipment.update({
      where: { id: eq.id },
      data,
      include: { laboratory: true },
    });
    await log(req.user, 'EQUIPMENT_UPDATED', 'equipment', updated.id, updated.tag);
    res.json({ equipment: mapEquipment(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/equipment/:id', async (req, res, next) => {
  try {
    needEquipManage(req.user);
    const eq = await prisma.equipment.findUnique({ where: { id: req.params.id } });
    if (!eq) throw E(404, 'Equipment not found.');
    const hasBookings = await prisma.booking.findFirst({ where: { equipmentId: eq.id } });
    if (hasBookings) throw E(409, 'This equipment has bookings and cannot be deleted.');
    await prisma.equipment.delete({ where: { id: eq.id } });
    await log(req.user, 'EQUIPMENT_DELETED', 'equipment', eq.id, eq.tag);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/equipment/:id/availability', async (req, res, next) => {
  try {
    const eq = await prisma.equipment.findUnique({ where: { id: req.params.id } });
    if (!eq) throw E(404, 'Equipment not found.');
    const date = String(req.query.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw E(400, 'Provide a date as YYYY-MM-DD.');

    const slots = await prisma.timeSlot.findMany({ orderBy: { sortOrder: 'asc' } });
    const bookings = await prisma.booking.findMany({
      where: {
        equipmentId: eq.id,
        date,
        status: { in: ACTIVE_BOOKING_STATUSES },
      },
    });

    const availability = slots.map((s) => {
      const start = toMin(s.startTime);
      const end = toMin(s.endTime);
      const blocked = bookings.some((b) => {
        const bs = toMin(b.startTime);
        const be = toMin(b.endTime);
        return start < be && end > bs;
      });
      return {
        id: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        available: !blocked && eq.status === 'AVAILABLE',
      };
    });

    res.json({
      equipment: mapEquipment(eq),
      date,
      slots: availability,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
