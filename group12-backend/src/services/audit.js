const { prisma } = require('../db');

async function log(actor, action, entity, entityId, detail) {
  await prisma.auditLog.create({
    data: {
      actorId: actor ? actor.id : null,
      actorName: actor ? actor.fullName : 'System',
      action,
      entity: entity || '',
      entityId: entityId || '',
      detail: detail || '',
    },
  });
}

async function notify(userId, title, message, link = '') {
  if (!userId) return;
  await prisma.notification.create({
    data: { userId, title, message, link },
  });
}

async function notifyMany(userIds, title, message, link = '') {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return;
  await prisma.notification.createMany({
    data: ids.map((userId) => ({ userId, title, message, link })),
  });
}

module.exports = { log, notify, notifyMany };
