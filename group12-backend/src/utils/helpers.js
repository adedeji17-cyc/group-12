const crypto = require('crypto');

function pad(n, w = 2) {
  n = String(n);
  while (n.length < w) n = '0' + n;
  return n;
}

function isoDate(d = new Date()) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function toMin(t) {
  const p = String(t).split(':');
  return +p[0] * 60 + +p[1];
}

function nowISO() {
  return new Date().toISOString();
}

function norm(s) {
  return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
}

function titleCase(s) {
  return String(s).toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());
}

function guessFirst(name) {
  const t = String(name)
    .replace(/\b(dr|prof|mr|mrs|ms|engr|eng)\.?\s/gi, '')
    .trim()
    .split(/\s+/);
  return (t.length > 1 ? t[1] : t[0]) || '';
}

function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use letters and at least one number.';
  return null;
}

function tempPassword() {
  const words = ['Lab', 'Volt', 'Chip', 'Node', 'Byte', 'Logic'];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = 1000 + Math.floor(Math.random() * 9000);
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  const l = letters.charAt(Math.floor(Math.random() * letters.length));
  return `${w}-${n}-${l}`;
}

function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

function randomCode() {
  return String(100000 + Math.floor(Math.random() * 900000));
}

function bookingRef(seq) {
  return 'BK-' + pad(seq, 5);
}

function faultRef(seq) {
  return 'FT-' + pad(seq, 5);
}

const PERM_CATALOG = [
  ['members.view', 'View members', 'See the list of registered users'],
  ['members.manage', 'Manage members', 'Register, edit and deactivate students and technologists'],
  ['admins.manage', 'Authorize administrators', 'Create administrators and grant permissions within your own limits'],
  ['equipment.manage', 'Manage equipment', 'Add and update equipment and laboratories'],
  ['bookings.view', 'Monitor bookings', 'See every booking and its history'],
  ['bookings.decide', 'Decide bookings', 'Approve, reject, and record collection and return'],
  ['faults.manage', 'Manage faults', 'Update fault status, remarks and resolutions'],
  ['reports.view', 'View reports', 'See charts and laboratory activity'],
  ['audit.view', 'View audit log', 'See system activity'],
];

const PERM_KEYS = PERM_CATALOG.map((p) => p[0]);
const TECH_PERMS = [
  'equipment.manage',
  'bookings.view',
  'bookings.decide',
  'faults.manage',
  'reports.view',
];
const ACTIVE_BOOKING_STATUSES = ['PENDING', 'APPROVED', 'COLLECTED', 'RETURN_PENDING'];
const PORTALS = {
  super: ['SUPER_ADMIN'],
  admin: ['LECTURER', 'ADMIN'],
  member: ['STUDENT', 'TECHNOLOGIST', 'LECTURER'],
};

function effectivePermissions(user) {
  if (user.role === 'SUPER_ADMIN') return [...PERM_KEYS];
  if (user.role === 'TECHNOLOGIST') return [...TECH_PERMS];
  return Array.isArray(user.permissions) ? [...user.permissions] : [];
}

function hasPermission(user, key) {
  return effectivePermissions(user).includes(key);
}

function isSuspended(user) {
  return !!(user.suspendedUntil && new Date(user.suspendedUntil) > new Date());
}

function pubUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    firstName: user.firstName,
    matric: user.matric,
    role: user.role,
    email: user.email || '',
    phone: user.phone || '',
    active: user.active,
    mustChangePassword: user.mustChangePassword,
    showOnTeam: user.showOnTeam,
    permissions:
      user.role === 'SUPER_ADMIN'
        ? [...PERM_KEYS]
        : Array.isArray(user.permissions)
          ? user.permissions
          : [],
    suspendedUntil: isSuspended(user) ? user.suspendedUntil.toISOString() : null,
    createdAt: user.createdAt ? user.createdAt.toISOString() : null,
    protected: user.role === 'SUPER_ADMIN',
  };
}

function meUser(user) {
  const o = pubUser(user);
  o.effectivePermissions = effectivePermissions(user);
  return o;
}

module.exports = {
  pad,
  isoDate,
  toMin,
  nowISO,
  norm,
  titleCase,
  guessFirst,
  checkPassword,
  tempPassword,
  randomToken,
  randomCode,
  bookingRef,
  faultRef,
  PERM_CATALOG,
  PERM_KEYS,
  TECH_PERMS,
  ACTIVE_BOOKING_STATUSES,
  PORTALS,
  effectivePermissions,
  hasPermission,
  isSuspended,
  pubUser,
  meUser,
};
