const express = require('express');
const { prisma } = require('../db');

const router = express.Router();

router.get('/team', async (req, res, next) => {
  try {
    const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    const members = await prisma.user.findMany({
      where: { showOnTeam: true, active: true },
      orderBy: [{ teamOrder: 'asc' }, { fullName: 'asc' }],
      select: { id: true, fullName: true, matric: true },
    });

    let lecturer = null;
    if (settings && settings.lecturerInChargeId) {
      const lec = await prisma.user.findUnique({
        where: { id: settings.lecturerInChargeId },
        select: { fullName: true, matric: true },
      });
      if (lec) lecturer = { fullName: lec.fullName, matric: lec.matric };
    }
    if (!lecturer) {
      const lec = await prisma.user.findFirst({
        where: { role: 'LECTURER', active: true },
        select: { fullName: true, matric: true },
      });
      if (lec) lecturer = { fullName: lec.fullName, matric: lec.matric };
    }

    res.json({
      project: settings ? settings.projectName : 'Group 12 Project Portal',
      lecturer,
      members,
      rules: [
        'Book only the equipment you need and only for the time you will use it.',
        'Collect and return equipment on time. Late returns attract a temporary suspension.',
        'Report any damage or missing parts immediately.',
        'Follow laboratory safety rules at all times.',
      ],
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
