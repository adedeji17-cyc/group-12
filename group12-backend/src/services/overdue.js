const { prisma } = require('../db');
const { notify, notifyMany, log } = require('./audit');

/**
 * Mark overdue collected bookings, apply suspension, notify users.
 * Safe to call on every request (lightweight) or via a cron job.
 */
async function processOverdue() {
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  if (!settings) return;

  const graceMs = (settings.graceMinutes || 30) * 60 * 1000;
  const penaltyDays = settings.overduePenaltyDays || 3;
  const now = new Date();

  const collected = await prisma.booking.findMany({
    where: {
      status: 'COLLECTED',
      overduePenalty: { equals: null },
    },
    include: { user: true, equipment: true },
  });

  const techUsers = await prisma.user.findMany({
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
  const techIds = techUsers.map((u) => u.id);

  for (const b of collected) {
    const end = new Date(`${b.date}T${b.endTime}:00`);
    if (now.getTime() <= end.getTime() + graceMs) continue;

    const suspendUntil = new Date(now.getTime() + penaltyDays * 24 * 60 * 60 * 1000);
    const penalty = {
      type: 'OVERDUE',
      appliedAt: now.toISOString(),
      days: penaltyDays,
      suspendedUntil: suspendUntil.toISOString(),
    };

    await prisma.$transaction([
      prisma.booking.update({
        where: { id: b.id },
        data: { overduePenalty: penalty },
      }),
      prisma.user.update({
        where: { id: b.userId },
        data: { suspendedUntil: suspendUntil },
      }),
    ]);

    await notify(
      b.userId,
      'Overdue equipment',
      `Your booking ${b.ref} for ${b.equipment.name} is overdue. You are suspended from new bookings until ${suspendUntil.toISOString().slice(0, 10)}.`,
      '/app/bookings'
    );
    await notifyMany(
      techIds,
      'Overdue equipment',
      `${b.user.fullName} has not returned ${b.equipment.tag} (${b.ref}).`,
      '/app/bookings'
    );
    await log(null, 'OVERDUE_PENALTY', 'booking', b.id, `${b.ref} — ${b.user.fullName}`);
  }
}

module.exports = { processOverdue };
