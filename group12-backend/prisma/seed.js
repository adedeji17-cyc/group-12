/**
 * Seed initial accounts, laboratories, equipment and settings.
 * Run once after migrations: node prisma/seed.js
 * Passwords come from environment variables — never hard-code production secrets.
 */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');

const prisma = new PrismaClient();

async function hash(pw) {
  return argon2.hash(pw, { type: argon2.argon2id });
}

async function main() {
  const existing = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
  if (existing) {
    console.log('Database already seeded (Super Admin exists). Skipping.');
    return;
  }

  const saPw = process.env.SEED_SUPER_ADMIN_PASSWORD || 'Adeshina#2026';
  const lecPw = process.env.SEED_LECTURER_TEMP_PASSWORD || 'Lecturer';
  const techPw = process.env.SEED_TECH_PASSWORD || 'Tech@12345';
  const stuPw = process.env.SEED_STUDENT_PASSWORD || 'Student@123';

  console.log('Seeding database...');

  const sa = await prisma.user.create({
    data: {
      fullName: 'BALOGUN MUSTAPHA ADEDEJI',
      firstName: 'Mustapha',
      matric: '20240204114',
      role: 'SUPER_ADMIN',
      passwordHash: await hash(saPw),
      mustChangePassword: false,
      active: true,
      showOnTeam: true,
      teamOrder: 3,
      permissions: [],
    },
  });

  const lec = await prisma.user.create({
    data: {
      fullName: 'Dr. OMILABU',
      firstName: 'Omilabu',
      matric: 'LEC-001',
      role: 'LECTURER',
      passwordHash: await hash(lecPw),
      mustChangePassword: true,
      active: true,
      showOnTeam: false,
      permissions: [
        'members.view',
        'members.manage',
        'admins.manage',
        'bookings.view',
        'reports.view',
        'audit.view',
      ],
      createdById: sa.id,
    },
  });

  await prisma.user.create({
    data: {
      fullName: 'LAB TECHNOLOGIST',
      firstName: 'Technologist',
      matric: 'TECH-001',
      role: 'TECHNOLOGIST',
      passwordHash: await hash(techPw),
      mustChangePassword: false,
      active: true,
      createdById: sa.id,
    },
  });

  // Official Group 12 members (order on team: Emmanuel, Beatrice, Mustapha, Afolabi)
  await prisma.user.create({
    data: {
      fullName: 'NUMOH EMMANUEL OLUWASEUN',
      firstName: 'Emmanuel',
      matric: '20240214099',
      role: 'STUDENT',
      passwordHash: await hash(stuPw),
      mustChangePassword: true,
      active: true,
      showOnTeam: true,
      teamOrder: 1,
      createdById: sa.id,
    },
  });
  await prisma.user.create({
    data: {
      fullName: 'AJAYI OLUWASEUN BEATRICE',
      firstName: 'Oluwaseun',
      matric: '20240204358',
      role: 'STUDENT',
      passwordHash: await hash(stuPw),
      mustChangePassword: true,
      active: true,
      showOnTeam: true,
      teamOrder: 2,
      createdById: sa.id,
    },
  });
  // Mustapha already on team as Super Admin
  await prisma.user.create({
    data: {
      fullName: 'ARIJE AFOLABI TIJANI',
      firstName: 'Afolabi',
      matric: '20240214077',
      role: 'STUDENT',
      passwordHash: await hash(stuPw),
      mustChangePassword: true,
      active: true,
      showOnTeam: true,
      teamOrder: 4,
      createdById: sa.id,
    },
  });

  await prisma.appSettings.create({
    data: {
      id: 1,
      projectName: 'Group 12 Project Portal',
      lecturerInChargeId: lec.id,
      maxActiveBookings: 3,
      maxAdvanceDays: 14,
      maxSlotsPerBooking: 4,
      graceMinutes: 30,
      damagePenaltyDays: 7,
      overduePenaltyDays: 3,
      strictCollectionDate: false,
      labDays: [1, 2, 3, 4, 5],
    },
  });

  const slotDefs = [
    ['08:00', '09:00'],
    ['09:00', '10:00'],
    ['10:00', '11:00'],
    ['11:00', '12:00'],
    ['12:00', '13:00'],
    ['13:00', '14:00'],
    ['14:00', '15:00'],
    ['15:00', '16:00'],
    ['16:00', '17:00'],
  ];
  let order = 0;
  for (const [start, end] of slotDefs) {
    await prisma.timeSlot.create({
      data: { startTime: start, endTime: end, sortOrder: order++ },
    });
  }

  const lab1 = await prisma.laboratory.create({
    data: {
      code: 'ELE-LAB-1',
      name: 'Electronics Laboratory 1',
      location: 'Engineering Block A, Ground Floor',
      inCharge: 'Lab Technologist',
    },
  });
  const lab2 = await prisma.laboratory.create({
    data: {
      code: 'COM-LAB-1',
      name: 'Computer / Digital Laboratory',
      location: 'Engineering Block B, First Floor',
      inCharge: 'Lab Technologist',
    },
  });

  const equipment = [
    { tag: 'OSC-001', name: 'Digital Oscilloscope 100 MHz', category: 'Measurement', laboratoryId: lab1.id, restriction: 'NONE' },
    { tag: 'OSC-002', name: 'Digital Oscilloscope 50 MHz', category: 'Measurement', laboratoryId: lab1.id, restriction: 'NONE' },
    { tag: 'PSU-001', name: 'Triple Output Power Supply', category: 'Power', laboratoryId: lab1.id, restriction: 'NONE' },
    { tag: 'FG-001', name: 'Function Generator 20 MHz', category: 'Signal', laboratoryId: lab1.id, restriction: 'NONE' },
    { tag: 'DMM-001', name: 'Digital Multimeter', category: 'Measurement', laboratoryId: lab1.id, restriction: 'NONE' },
    { tag: 'PLD-001', name: 'FPGA Development Board', category: 'Digital', laboratoryId: lab2.id, restriction: 'SUPERVISED' },
    { tag: 'MCU-001', name: 'Microcontroller Kit (STM32)', category: 'Digital', laboratoryId: lab2.id, restriction: 'NONE' },
    { tag: 'LOG-001', name: 'Logic Analyser 16-ch', category: 'Digital', laboratoryId: lab2.id, restriction: 'LECTURER_ONLY' },
  ];

  for (const e of equipment) {
    await prisma.equipment.create({
      data: {
        ...e,
        description: e.name,
        status: 'AVAILABLE',
        condition: 'GOOD',
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorId: null,
      actorName: 'System',
      action: 'SYSTEM_SEEDED',
      entity: 'system',
      entityId: '',
      detail: 'Initial seed data created.',
    },
  });

  console.log('Seed complete.');
  console.log('  Super Admin : 20240204114  (password from SEED_SUPER_ADMIN_PASSWORD)');
  console.log('  Lecturer    : LEC-001      (password from SEED_LECTURER_TEMP_PASSWORD, must change)');
  console.log('  Technologist: TECH-001');
  console.log('  Students    : 20240214099, 20240204358, 20240214077');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
