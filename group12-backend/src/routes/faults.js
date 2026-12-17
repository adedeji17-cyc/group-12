const express = require('express');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { E } = require('../utils/errors');
const { hasPermission } = require('../utils/helpers');
const { log, notify } = require('../services/audit');

const router = express.Router();
router.use(requireAuth);

function mapFault(f) {
  return {
    id: f.id,
    ref: f.ref,
    equipmentId: f.equipmentId,
    equipment: f.equipment
      ? { id: f.equipment.id, tag: f.equipment.tag, name: f.equipment.name }
      : null,
    description: f.description,
    severity: f.severity,
    reportedBy: f.reportedById,
    reportedByName: f.reportedBy ? f.reportedBy.fullName : null,
    dateReported: f.dateReported ? f.dateReported.toISOString() : null,
    status: f.status,
    remarks: f.remarks || [],
    resolution: f.resolution,
    bookingId: f.bookingId,
    source: f.source,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const canAll =
      hasPermission(req.user, 'faults.manage') || hasPermission(req.user, 'reports.view');
    const where = canAll ? {} : { reportedById: req.user.id };
    const list = await prisma.faultReport.findMany({
      where,
      include: { equipment: true, reportedBy: true },
      orderBy: { dateReported: 'desc' },
    });
    res.json({ faults: list.map(mapFault) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const b = req.body || {};
    const equipmentId = b.equipmentId;
    const description = String(b.description || '').trim();
    const severity = String(b.severity || 'MEDIUM').toUpperCase();
    if (!equipmentId) throw E(400, 'Select the equipment.');
    if (description.length < 5) throw E(400, 'Describe the fault in at least 5 characters.');
    if (!['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(severity)) {
      throw E(400, 'Choose a valid severity.');
    }
    const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
    if (!eq) throw E(404, 'Equipment not found.');

    const count = await prisma.faultReport.count();
    const ref = 'FT-' + String(count + 1).padStart(5, '0');

    const fault = await prisma.faultReport.create({
      data: {
        ref,
        equipmentId,
        description,
        severity,
        reportedById: req.user.id,
        status: 'OPEN',
        source: 'USER',
        remarks: [],
      },
      include: { equipment: true, reportedBy: true },
    });

    const staff = await prisma.user.findMany({
      where: {
        active: true,
        OR: [
          { role: 'TECHNOLOGIST' },
          { role: 'SUPER_ADMIN' },
          { permissions: { has: 'faults.manage' } },
        ],
      },
      select: { id: true },
    });
    for (const s of staff) {
      if (s.id === req.user.id) continue;
      await notify(
        s.id,
        'New fault report',
        `${req.user.fullName} reported a fault on ${eq.tag}: ${description.slice(0, 80)}`,
        '/app/faults'
      );
    }
    await log(req.user, 'FAULT_REPORTED', 'fault', fault.id, fault.ref);
    res.status(201).json({ fault: mapFault(fault) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    if (!hasPermission(req.user, 'faults.manage')) {
      throw E(403, 'You do not have permission to do that.');
    }
    const fault = await prisma.faultReport.findUnique({
      where: { id: req.params.id },
      include: { equipment: true, reportedBy: true },
    });
    if (!fault) throw E(404, 'Fault report not found.');

    const b = req.body || {};
    const data = {};
    if (b.status !== undefined) {
      const st = String(b.status).toUpperCase();
      if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(st)) {
        throw E(400, 'Invalid status.');
      }
      data.status = st;
    }
    if (b.severity !== undefined) data.severity = String(b.severity).toUpperCase();
    if (b.remark) {
      const remarks = Array.isArray(fault.remarks) ? [...fault.remarks] : [];
      remarks.push({
        at: new Date().toISOString(),
        by: req.user.fullName,
        text: String(b.remark).trim(),
      });
      data.remarks = remarks;
    }
    if (b.resolution) {
      data.resolution = {
        text: String(b.resolution).trim(),
        by: req.user.fullName,
        at: new Date().toISOString(),
      };
      if (!data.status) data.status = 'RESOLVED';
    }

    // If resolved/closed and equipment was under repair, restore availability optionally
    if (
      (data.status === 'RESOLVED' || data.status === 'CLOSED') &&
      fault.equipment &&
      ['UNDER_REPAIR', 'UNAVAILABLE'].includes(fault.equipment.status)
    ) {
      if (b.restoreEquipment) {
        await prisma.equipment.update({
          where: { id: fault.equipmentId },
          data: { status: 'AVAILABLE', condition: 'GOOD' },
        });
      }
    }

    const updated = await prisma.faultReport.update({
      where: { id: fault.id },
      data,
      include: { equipment: true, reportedBy: true },
    });
    await log(req.user, 'FAULT_UPDATED', 'fault', fault.id, fault.ref);
    res.json({ fault: mapFault(updated) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
