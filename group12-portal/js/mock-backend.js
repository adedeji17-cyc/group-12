/*
 * Group 12 Project Portal - DEMO BACKEND
 * --------------------------------------------------------------------------
 * A browser-only stand-in for the real API so the interface can be demonstrated
 * before the backend exists. It implements the exact REST contract described in
 * BACKEND_HANDOFF.md (same paths, same request and response shapes), so the real
 * backend only has to match this file's behaviour.
 *
 * Data is stored in this browser's localStorage. Passwords below are DEMO ONLY.
 * For production: set USE_MOCK to false in config.js and delete this file.
 */
(function (root) {
  'use strict';

  var KEY = 'g12.demo.db.v1';
  var SKEY = 'g12.demo.session.v1';
  var memStore = {};
  function pickStore(name) {
    try {
      var s = root[name];
      s.setItem('__g12', '1');
      s.removeItem('__g12');
      return s;
    } catch (e) {
      return {
        getItem: function (k) { return k in memStore ? memStore[k] : null; },
        setItem: function (k, v) { memStore[k] = String(v); },
        removeItem: function (k) { delete memStore[k]; }
      };
    }
  }
  var LS = pickStore('localStorage');
  var SS = pickStore('sessionStorage');

  // ---------------------------------------------------------------- helpers
  function ApiError(status, message, extra) {
    this.name = 'ApiError';
    this.status = status;
    this.message = message;
    this.code = extra && extra.code;
  }
  ApiError.prototype = Object.create(Error.prototype);
  function E(status, message, extra) { return new ApiError(status, message, extra); }

  function hash(s) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + s.length;
  }
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }
  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return isoDate(new Date()); }
  function addDays(dateStr, n) { var d = new Date(dateStr + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDate(d); }
  function toMin(t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }
  function dt(date, time) { return new Date(date + 'T' + time + ':00'); }
  function nowISO() { return new Date().toISOString(); }
  function clone(x) { return x === undefined ? x : JSON.parse(JSON.stringify(x)); }
  function randInt(n) {
    if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; }
    return Math.floor(Math.random() * n);
  }
  function tempPassword() {
    var words = ['Lab', 'Volt', 'Chip', 'Node', 'Byte', 'Logic'];
    return words[randInt(words.length)] + '-' + (1000 + randInt(9000)) + '-' + 'abcdefghjkmnpqrstuvwxyz'.charAt(randInt(23));
  }
  function checkPassword(pw) {
    if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters.';
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use letters and at least one number.';
    return null;
  }
  function guessFirst(name) {
    var t = String(name).replace(/\b(dr|prof|mr|mrs|ms|engr|eng)\.?\s/gi, '').trim().split(/\s+/);
    return (t.length > 1 ? t[1] : t[0]) || '';
  }
  function titleCase(s) { return String(s).toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }); }

  // ---------------------------------------------------------------- constants
  var ROLES = ['SUPER_ADMIN', 'LECTURER', 'ADMIN', 'TECHNOLOGIST', 'STUDENT'];
  var PERMS = [
    ['members.view', 'View members', 'See the list of registered users'],
    ['members.manage', 'Manage members', 'Register, edit and deactivate students and technologists'],
    ['admins.manage', 'Authorize administrators', 'Create administrators and grant permissions within your own limits'],
    ['equipment.manage', 'Manage equipment', 'Add and update equipment and laboratories'],
    ['bookings.view', 'Monitor bookings', 'See every booking and its history'],
    ['bookings.decide', 'Decide bookings', 'Approve, reject, and record collection and return'],
    ['faults.manage', 'Manage faults', 'Update fault status, remarks and resolutions'],
    ['reports.view', 'View reports', 'See charts and laboratory activity'],
    ['audit.view', 'View audit log', 'See system activity']
  ];
  var PERM_KEYS = PERMS.map(function (p) { return p[0]; });
  var TECH_PERMS = ['equipment.manage', 'bookings.view', 'bookings.decide', 'faults.manage', 'reports.view'];
  var ACTIVE = ['PENDING', 'APPROVED', 'COLLECTED', 'RETURN_PENDING'];
  var PORTALS = { super: ['SUPER_ADMIN'], admin: ['LECTURER', 'ADMIN'], member: ['STUDENT', 'TECHNOLOGIST', 'LECTURER'] };

  var DEMO = {
    super: { id: '20240204114', password: 'Adeshina#2026' },
    lecturer: { id: 'LEC-001', password: 'Lecturer' },
    technologist: { id: 'TECH-001', first: 'Technologist', password: 'Tech@12345' },
    student: { id: '20240214099', first: 'Emmanuel', password: 'Student@123' }
  };

  // ---------------------------------------------------------------- seed
  function nextId(db, k) { db.seq[k] = (db.seq[k] || 0) + 1; return db.seq[k]; }

  function seed() {
    var db = { v: 1, seq: {}, lockouts: {}, recovery: {}, users: [], contributors: [], labs: [], equipment: [], bookings: [], returns: [], faults: [], notifications: [], audit: [], settings: null };
    var created = nowISO();
    function user(o) {
      var u = {
        id: 'u' + nextId(db, 'u'), fullName: o.fullName, firstName: o.firstName || guessFirst(o.fullName), matric: o.matric, role: o.role,
        email: o.email || '', phone: o.phone || '', active: true, mustChangePassword: !!o.mustChange, passwordHash: hash(o.password),
        showOnTeam: !!o.team, permissions: o.permissions || [], suspendedUntil: null, createdAt: created, createdBy: o.by || null
      };
      db.users.push(u);
      return u;
    }
    var sa = user({ fullName: 'BALOGUN MUSTAPHA ADEDEJI', firstName: 'Mustapha', matric: '20240204114', role: 'SUPER_ADMIN', password: DEMO.super.password, team: true });
    var lec = user({ fullName: 'Dr. OMILABU', firstName: 'Omilabu', matric: 'LEC-001', role: 'LECTURER', password: DEMO.lecturer.password, mustChange: true, by: sa.id,
      permissions: ['members.view', 'members.manage', 'admins.manage', 'bookings.view', 'reports.view', 'audit.view'] });
    var tech = user({ fullName: 'LAB TECHNOLOGIST (DEMO)', firstName: 'Technologist', matric: 'TECH-001', role: 'TECHNOLOGIST', password: DEMO.technologist.password, by: sa.id });
    var s1 = user({ fullName: 'NUMOH EMMANUEL OLUWASEUN', firstName: 'Emmanuel', matric: '20240214099', role: 'STUDENT', password: DEMO.student.password, team: true, by: sa.id });
    var s2 = user({ fullName: 'AJAYI OLUWASEUN BEATRICE', firstName: 'Oluwaseun', matric: '20240204358', role: 'STUDENT', password: DEMO.student.password, team: true, by: sa.id });
    var s3 = user({ fullName: 'ARIJE AFOLABI TIJANI', firstName: 'Afolabi', matric: '20240214077', role: 'STUDENT', password: DEMO.student.password, team: true, by: sa.id });
    // keep the public team in the order given in the brief
    var teamOrder = { '20240214099': 1, '20240204358': 2, '20240204114': 3, '20240214077': 4 };
    db.users.forEach(function (u, i) { u.order = teamOrder[u.matric] || 100 + i; });

    [sa, s1, s2, s3].forEach(function (u) {
      db.contributors.push({ id: 'c' + nextId(db, 'c'), fullName: u.fullName, matric: u.matric, status: 'PENDING', receiptRef: '', dateAdded: created, confirmedBy: null, confirmedAt: null });
    });

    db.settings = {
      projectName: 'Group 12 Project Portal',
      lecturerInChargeId: lec.id,
      timeSlots: [
        { id: 'S1', start: '08:00', end: '10:00' }, { id: 'S2', start: '10:00', end: '12:00' }, { id: 'S3', start: '12:00', end: '14:00' },
        { id: 'S4', start: '14:00', end: '16:00' }, { id: 'S5', start: '16:00', end: '18:00' }
      ],
      labDays: [1, 2, 3, 4, 5],
      maxActiveBookings: 2, maxAdvanceDays: 14, maxSlotsPerBooking: 2, graceMinutes: 60,
      damagePenaltyDays: 14, overduePenaltyDays: 7, strictCollectionDate: false
    };

    function lab(code, name, location, inCharge) { var l = { id: 'l' + nextId(db, 'l'), code: code, name: name, location: location, inCharge: inCharge }; db.labs.push(l); return l; }
    var L1 = lab('HEL', 'Hardware & Embedded Lab', 'Engineering Block, Room 104', 'Lab Technologist');
    var L2 = lab('NET', 'Networking Lab', 'Engineering Block, Room 112', 'Lab Technologist');
    var L3 = lab('IOT', 'Mobile & IoT Lab', 'ICT Building, Room 21', 'Lab Technologist');

    function eq(o) {
      var e = { id: 'e' + nextId(db, 'e'), tag: 'EQ-' + pad(db.seq.e, 4), name: o.name, category: o.category, labId: o.lab.id, description: o.description, serial: o.serial || '', bench: o.bench || '',
        status: o.status || 'AVAILABLE', condition: o.condition || 'GOOD', restriction: o.restriction || 'NONE', createdAt: created };
      db.equipment.push(e);
      return e;
    }
    var E1 = eq({ name: 'Digital oscilloscope', category: 'Test & Measurement', lab: L1, bench: 'Bench 3', serial: 'TBS1052B', condition: 'EXCELLENT', description: '50 MHz, 2-channel scope with probes and USB capture.' });
    var E2 = eq({ name: 'Digital multimeter', category: 'Test & Measurement', lab: L1, bench: 'Bench 1', serial: 'FL-117', description: 'True-RMS multimeter with leads and carry case.' });
    var E3 = eq({ name: 'Raspberry Pi 4 kit', category: 'Embedded', lab: L3, bench: 'Shelf B', description: 'Pi 4 (4 GB), power supply, SD card and HDMI cable.' });
    var E4 = eq({ name: 'Logic analyser', category: 'Test & Measurement', lab: L1, bench: 'Bench 3', serial: 'LA-8CH', condition: 'FAIR', description: '8-channel USB logic analyser with clip leads.' });
    var E5 = eq({ name: 'Managed switch (24-port)', category: 'Networking', lab: L2, bench: 'Rack 1', restriction: 'SUPERVISED', description: 'Managed switch for VLAN and routing exercises. Use under supervision.' });
    var E6 = eq({ name: 'Arduino Mega starter kit', category: 'Embedded', lab: L3, bench: 'Shelf A', description: 'Mega board with sensors, breadboard and jumper wires.' });
    var E7 = eq({ name: 'Soldering station', category: 'Workshop', lab: L1, bench: 'Bench 5', description: 'Temperature-controlled station with stand and tips.' });
    var E8 = eq({ name: 'Network cable tester', category: 'Networking', lab: L2, bench: 'Drawer 2', description: 'RJ45 and RJ11 continuity tester.' });
    var E9 = eq({ name: 'Bench power supply', category: 'Test & Measurement', lab: L1, bench: 'Bench 2', condition: 'GOOD', description: 'Dual-output adjustable DC supply, 0-30 V.' });
    var E10 = eq({ name: 'Core router', category: 'Networking', lab: L2, bench: 'Rack 1', restriction: 'LECTURER_ONLY', description: 'Reserved for lecturer-led demonstrations.' });
    var E11 = eq({ name: 'ESP32 dev kit set', category: 'Embedded', lab: L3, bench: 'Shelf B', description: 'Set of 5 ESP32 boards with USB cables.' });
    var E12 = eq({ name: 'Thermal camera', category: 'Test & Measurement', lab: L3, bench: 'Cabinet 1', status: 'UNDER_REPAIR', condition: 'DAMAGED', description: 'Handheld thermal imager.' });

    function slot(i) { return db.settings.timeSlots[i]; }
    function workday(off) {
      var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off);
      var step = off < 0 ? -1 : 1;
      while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + step);
      return isoDate(d);
    }
    function overlaps(a, b) { return a.equipmentId === b.equipmentId && a.date === b.date && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end); }
    var plan = [
      [-6, E1, [0], s1, 'RETURNED'], [-6, E3, [1, 2], s2, 'RETURNED'], [-5, E2, [2], s3, 'RETURNED'], [-5, E1, [3], s1, 'RETURNED'],
      [-4, E6, [0, 1], s2, 'RETURNED'], [-4, E9, [2], s3, 'RETURNED'], [-3, E5, [1], s1, 'REJECTED'], [-3, E1, [0], s2, 'RETURNED'],
      [-2, E3, [1, 2], s3, 'RETURNED'], [-2, E7, [3], s1, 'RETURNED'], [-1, E2, [0], s2, 'RETURNED'], [-1, E11, [2], s3, 'RETURNED'],
      [-1, E1, [3], s1, 'RETURNED'], [0, E9, [4], s2, 'APPROVED'], [0, E8, [4], s3, 'PENDING'], [1, E1, [0], s1, 'PENDING']
    ];
    plan.forEach(function (p) {
      var sl = p[2].map(slot);
      var b = { equipmentId: p[1].id, date: workday(p[0]), start: sl[0].start, end: sl[sl.length - 1].end };
      if (db.bookings.some(function (x) { return overlaps(x, b); })) return;
      var id = nextId(db, 'b');
      b.id = 'b' + id; b.ref = 'BK-' + pad(id, 4); b.userId = p[3].id; b.slotIds = p[2].map(function (i) { return slot(i).id; });
      b.purpose = ['SEN 311 lab exercise', 'Project prototyping', 'Circuit debugging', 'Practical revision'][id % 4];
      b.status = p[4]; b.createdAt = new Date(dt(b.date, '08:00').getTime() - 86400000).toISOString(); b.selfService = false; b.supervisor = '';
      if (b.status !== 'PENDING') { b.decidedBy = tech.id; b.decidedAt = b.createdAt; b.decisionNote = b.status === 'REJECTED' ? 'Equipment reserved for a supervised class.' : ''; }
      if (b.status === 'RETURNED') {
        b.collectedAt = dt(b.date, b.start).toISOString(); b.collectedBy = { id: tech.id, name: tech.fullName }; b.returnedAt = dt(b.date, b.end).toISOString();
        b.inspection = { condition: 'GOOD', remarks: 'Returned complete.', by: tech.id, at: b.returnedAt };
        db.returns.push({ id: 'r' + nextId(db, 'r'), bookingId: b.id, equipmentId: b.equipmentId, returnedAt: b.returnedAt, receivedBy: tech.id, condition: 'GOOD', remarks: 'Returned complete.', faultId: null });
      }
      db.bookings.push(b);
    });

    function fault(eqp, by, desc, sev, status, extra) {
      var id = nextId(db, 'f');
      var f = { id: 'f' + id, ref: 'FR-' + pad(id, 4), equipmentId: eqp.id, description: desc, severity: sev, reportedBy: by.id, dateReported: new Date(Date.now() - (extra && extra.ago || 2) * 86400000).toISOString(),
        status: status, remarks: [], resolution: null, bookingId: null, source: 'REPORT' };
      if (extra && extra.remark) f.remarks.push({ by: tech.id, byName: tech.fullName, at: nowISO(), text: extra.remark });
      db.faults.push(f);
      return f;
    }
    fault(E12, s2, 'Lens cracked after a drop. Image is blurred and the display flickers.', 'HIGH', 'IN_REVIEW', { ago: 3, remark: 'Taken out of service. Waiting for a replacement lens.' });
    fault(E4, s3, 'Channel 4 clip does not hold. Signal drops when the lead moves.', 'LOW', 'OPEN', { ago: 1 });

    db.audit.push({ id: 'a' + nextId(db, 'a'), at: created, actorId: null, actorName: 'System', action: 'SYSTEM_SEEDED', entity: 'system', entityId: '', detail: 'Demo data created in this browser.' });
    return db;
  }

  // ---------------------------------------------------------------- storage
  function load() {
    var raw = LS.getItem(KEY), db = null;
    if (raw) { try { db = JSON.parse(raw); } catch (e) { db = null; } }
    if (!db || db.v !== 1) { db = seed(); LS.setItem(KEY, JSON.stringify(db)); }
    return db;
  }
  function save(db) { try { LS.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage full or blocked */ } }
  function readSession() { try { return JSON.parse(SS.getItem(SKEY)); } catch (e) { return null; } }
  function writeSession(s) { if (s) SS.setItem(SKEY, JSON.stringify(s)); else SS.removeItem(SKEY); }

  // ---------------------------------------------------------------- domain helpers
  function perms(u) {
    if (u.role === 'SUPER_ADMIN') return PERM_KEYS.slice();
    if (u.role === 'TECHNOLOGIST') return TECH_PERMS.slice();
    return (u.permissions || []).slice();
  }
  function has(u, p) { return perms(u).indexOf(p) >= 0; }
  function need(c, p) { if (!has(c.user, p)) throw E(403, 'You do not have permission to do that.'); }
  function isSuspended(u) { return !!(u.suspendedUntil && new Date(u.suspendedUntil) > new Date()); }
  function pubUser(u) {
    return { id: u.id, fullName: u.fullName, firstName: u.firstName, matric: u.matric, role: u.role, email: u.email, phone: u.phone, active: u.active,
      mustChangePassword: u.mustChangePassword, showOnTeam: u.showOnTeam, permissions: u.role === 'SUPER_ADMIN' ? PERM_KEYS.slice() : u.permissions || [],
      suspendedUntil: isSuspended(u) ? u.suspendedUntil : null, createdAt: u.createdAt, protected: u.role === 'SUPER_ADMIN' };
  }
  function me(u) { var o = pubUser(u); o.effectivePermissions = perms(u); return o; }
  function userById(db, id) { return db.users.find(function (u) { return u.id === id; }); }
  function eqById(db, id) { return db.equipment.find(function (e) { return e.id === id; }); }
  function log(c, action, entity, entityId, detail) {
    c.db.audit.unshift({ id: 'a' + nextId(c.db, 'a'), at: nowISO(), actorId: c.user ? c.user.id : null, actorName: c.user ? c.user.fullName : 'System', action: action, entity: entity, entityId: entityId || '', detail: detail || '' });
    if (c.db.audit.length > 800) c.db.audit.length = 800;
  }
  function notify(db, userIds, title, message, link) {
    var seen = {};
    userIds.forEach(function (id) {
      if (!id || seen[id]) return; seen[id] = 1;
      db.notifications.unshift({ id: 'n' + nextId(db, 'n'), userId: id, title: title, message: message, link: link || '', read: false, createdAt: nowISO() });
    });
    if (db.notifications.length > 1500) db.notifications.length = 1500;
  }
  function techIds(db) { return db.users.filter(function (u) { return u.role === 'TECHNOLOGIST' && u.active; }).map(function (u) { return u.id; }); }
  function staffWith(db, perm) { return db.users.filter(function (u) { return u.active && u.role !== 'STUDENT' && has(u, perm); }).map(function (u) { return u.id; }); }
  function isOverdue(db, b) {
    if (b.status !== 'COLLECTED') return false;
    return Date.now() > dt(b.date, b.end).getTime() + db.settings.graceMinutes * 60000;
  }
  function joinBooking(db, b) {
    var e = eqById(db, b.equipmentId), u = userById(db, b.userId), d = b.decidedBy && userById(db, b.decidedBy), o = clone(b);
    o.equipment = e ? { id: e.id, tag: e.tag, name: e.name, labId: e.labId } : { id: b.equipmentId, tag: '', name: 'Removed equipment', labId: '' };
    o.user = u ? { id: u.id, fullName: u.fullName, matric: u.matric } : { id: b.userId, fullName: 'Removed user', matric: '' };
    o.decidedByName = d ? d.fullName : '';
    o.overdue = isOverdue(db, b);
    return o;
  }
  function joinFault(db, f) {
    var e = eqById(db, f.equipmentId), u = userById(db, f.reportedBy), o = clone(f);
    o.equipment = e ? { id: e.id, tag: e.tag, name: e.name } : { id: f.equipmentId, tag: '', name: 'Removed equipment' };
    o.reportedByName = u ? u.fullName : 'Removed user';
    o.reportedByMatric = u ? u.matric : '';
    return o;
  }
  function applyPenalty(db, u, days) {
    var until = new Date(Date.now() + days * 86400000).toISOString();
    if (!u.suspendedUntil || new Date(u.suspendedUntil) < new Date(until)) u.suspendedUntil = until;
    return u.suspendedUntil;
  }
  function sweep(db) {
    db.bookings.forEach(function (b) {
      if (b.status === 'COLLECTED' && !b.overduePenalty && isOverdue(db, b)) {
        var u = userById(db, b.userId), e = eqById(db, b.equipmentId), days = db.settings.overduePenaltyDays;
        if (!u) return;
        var until = applyPenalty(db, u, days);
        b.overduePenalty = { days: days, at: nowISO(), until: until };
        notify(db, [u.id], 'Equipment not returned', (e ? e.name : 'Equipment') + ' (' + b.ref + ') is overdue. Booking is suspended for ' + days + ' days.', 'bookings');
        notify(db, techIds(db), 'Unreturned equipment', (e ? e.name : 'Equipment') + ' collected by ' + u.fullName + ' (' + b.ref + ') is overdue.', 'bookings');
        db.audit.unshift({ id: 'a' + nextId(db, 'a'), at: nowISO(), actorId: null, actorName: 'System', action: 'OVERDUE_PENALTY', entity: 'booking', entityId: b.id, detail: b.ref + ' overdue. ' + u.fullName + ' suspended for ' + days + ' days.' });
      }
    });
  }

  function slotView(db, equipmentId, date, userId) {
    var now = new Date(), isToday = date === todayStr();
    return db.settings.timeSlots.map(function (s) {
      var state = 'free', mine = false;
      db.bookings.forEach(function (b) {
        if (b.equipmentId !== equipmentId || b.date !== date || ACTIVE.indexOf(b.status) < 0) return;
        if (toMin(b.start) < toMin(s.end) && toMin(s.start) < toMin(b.end)) {
          state = b.status === 'PENDING' ? (state === 'booked' ? 'booked' : 'pending') : 'booked';
          if (b.userId === userId) mine = true;
        }
      });
      if (state === 'free' && isToday && dt(date, s.start) <= now) state = 'past';
      return { id: s.id, start: s.start, end: s.end, state: state, mine: mine };
    });
  }
  function lastDays(n) { var out = [], t = todayStr(), i; for (i = n - 1; i >= 0; i--) out.push(addDays(t, -i)); return out; }

  // ---------------------------------------------------------------- router
  var routes = [];
  function r(method, pattern, opts, fn) {
    var keys = [], re = new RegExp('^' + pattern.replace(/:(\w+)/g, function (_, k) { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method: method, re: re, keys: keys, opts: opts || {}, fn: fn });
  }

  // ---- public & demo
  r('GET', '/public/team', { auth: false }, function (c) {
    var db = c.db, s = db.settings, lec = userById(db, s.lecturerInChargeId);
    return {
      project: { name: s.projectName },
      lecturer: { fullName: lec ? lec.fullName : 'Dr. Omilabu', title: 'Lecturer in charge' },
      members: db.users.filter(function (u) { return u.showOnTeam && u.active; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt); })
        .map(function (u) { return { id: u.id, fullName: u.fullName, matric: u.matric }; }),
      rules: { maxActiveBookings: s.maxActiveBookings, maxSlotsPerBooking: s.maxSlotsPerBooking, maxAdvanceDays: s.maxAdvanceDays, graceMinutes: s.graceMinutes, damagePenaltyDays: s.damagePenaltyDays, overduePenaltyDays: s.overduePenaltyDays,
        slots: s.timeSlots }
    };
  });
  r('POST', '/demo/reset', { auth: false }, function (c) { var db = seed(); c.replaceDb(db); writeSession(null); return { ok: true }; });
  r('GET', '/demo/credentials', { auth: false }, function () { return clone(DEMO); });

  // ---- auth
  r('POST', '/auth/login', { auth: false }, function (c) {
    var b = c.body, key = norm(b.matric), portal = b.portal || 'member', db = c.db;
    var lk = db.lockouts[key];
    if (lk && lk.until && lk.until > Date.now()) throw E(429, 'Too many failed attempts. Wait 5 minutes and try again.');
    function fail() {
      var l = db.lockouts[key] || { n: 0 }; l.n++; if (l.n >= 5) { l.until = Date.now() + 300000; l.n = 0; } db.lockouts[key] = l;
      c.commit(); throw E(401, 'Those details do not match a registered account.');
    }
    if (!key || !b.password) throw E(400, 'Enter your ID and password.');
    var u = db.users.find(function (x) { return norm(x.matric) === key; });
    if (!u || u.passwordHash !== hash(b.password)) return fail();
    if (portal === 'member') {
      var tokens = norm(u.fullName).replace(/\b(dr|prof|mr|mrs|ms|engr|eng)\.?\s/g, '').split(' ').concat([norm(u.firstName)]);
      if (!norm(b.firstName) || tokens.indexOf(norm(b.firstName)) < 0) return fail();
    }
    if (!(PORTALS[portal] || []).includes(u.role)) {
      if (u.role === 'SUPER_ADMIN') return fail();
      throw E(403, u.role === 'LECTURER' || u.role === 'ADMIN' ? 'Staff and administrators sign in on the administration page.' : 'Use the member sign in page.');
    }
    if (!u.active) throw E(403, 'This account is deactivated. Contact an administrator.');
    delete db.lockouts[key];
    writeSession({ userId: u.id, portal: portal });
    c.user = u; log(c, 'LOGIN', 'user', u.id, 'Signed in through the ' + portal + ' page.');
    return { user: me(u), mustChangePassword: u.mustChangePassword };
  });
  r('POST', '/auth/logout', { auth: false }, function () { writeSession(null); return { ok: true }; });
  r('GET', '/auth/me', {}, function (c) { return { user: me(c.user) }; });
  r('POST', '/auth/change-password', { allowMustChange: true }, function (c) {
    var b = c.body, u = c.user;
    if (u.passwordHash !== hash(b.currentPassword || '')) throw E(400, 'Your current password is not correct.');
    var bad = checkPassword(b.newPassword); if (bad) throw E(400, bad);
    if (b.newPassword === b.currentPassword) throw E(400, 'Choose a password you have not used on this account.');
    u.passwordHash = hash(b.newPassword); u.mustChangePassword = false;
    log(c, 'PASSWORD_CHANGED', 'user', u.id, '');
    return { user: me(u) };
  });
  r('POST', '/auth/recover/request', { auth: false }, function (c) {
    var b = c.body, db = c.db, key = norm(b.matric);
    var u = db.users.find(function (x) { return norm(x.matric) === key && x.role !== 'SUPER_ADMIN'; });
    var tokens = u ? norm(u.fullName).split(' ').concat([norm(u.firstName)]) : [];
    var out = { ok: true, message: 'If those details match an account, a recovery code has been issued. Ask your administrator for the code.' };
    if (u && u.active && tokens.indexOf(norm(b.firstName)) >= 0) {
      var code = String(100000 + randInt(900000));
      db.recovery[key] = { codeHash: hash(code), until: Date.now() + 15 * 60000 };
      notify(db, staffWith(db, 'members.manage'), 'Account recovery requested', u.fullName + ' (' + u.matric + ') asked to recover their account.', 'members');
      out.demoCode = code; // The real backend never returns the code. It delivers it out of band.
    }
    return out;
  });
  r('POST', '/auth/recover/confirm', { auth: false }, function (c) {
    var b = c.body, db = c.db, key = norm(b.matric), rec = db.recovery[key];
    var u = db.users.find(function (x) { return norm(x.matric) === key; });
    if (!rec || !u || rec.until < Date.now() || rec.codeHash !== hash(String(b.code || '').trim())) throw E(400, 'That code is wrong or has expired.');
    var bad = checkPassword(b.newPassword); if (bad) throw E(400, bad);
    u.passwordHash = hash(b.newPassword); u.mustChangePassword = false; delete db.recovery[key];
    c.user = u; log(c, 'PASSWORD_RECOVERED', 'user', u.id, '');
    return { ok: true };
  });

  // ---- users
  function canTouch(actor, target, forRole) {
    if (target.role === 'SUPER_ADMIN') return actor.id === target.id ? 'self' : false;
    if (actor.role === 'SUPER_ADMIN') return true;
    if (target.role === 'LECTURER') return false;
    if (target.role === 'ADMIN') return has(actor, 'admins.manage');
    return has(actor, 'members.manage');
  }
  r('GET', '/users', {}, function (c) {
    if (!has(c.user, 'members.view') && !has(c.user, 'members.manage') && !has(c.user, 'admins.manage')) throw E(403, 'You do not have permission to do that.');
    return { users: c.db.users.map(pubUser) };
  });
  r('POST', '/users', {}, function (c) {
    var b = c.body, a = c.user, db = c.db, role = b.role || 'STUDENT';
    var fullName = String(b.fullName || '').trim().replace(/\s+/g, ' '), matric = String(b.matric || '').trim();
    if (fullName.length < 3) throw E(400, 'Enter the full name.');
    if (!/^[A-Za-z0-9\-\/]{4,24}$/.test(matric)) throw E(400, 'Enter a valid matric or staff number (letters, digits, - and /).');
    if (db.users.some(function (u) { return norm(u.matric) === norm(matric); })) throw E(409, 'That matric number is already registered.');
    if (ROLES.indexOf(role) < 0 || role === 'SUPER_ADMIN') throw E(400, 'Choose a valid role.');
    if (a.role !== 'SUPER_ADMIN') {
      if (role === 'LECTURER') throw E(403, 'Only the Super Admin can register lecturers.');
      if (role === 'ADMIN' && !has(a, 'admins.manage')) throw E(403, 'You cannot create administrators.');
      if ((role === 'STUDENT' || role === 'TECHNOLOGIST') && !has(a, 'members.manage')) throw E(403, 'You cannot register members.');
    }
    var p = [];
    if (role === 'ADMIN' || role === 'LECTURER') {
      p = (b.permissions || []).filter(function (k) { return PERM_KEYS.indexOf(k) >= 0; });
      if (a.role !== 'SUPER_ADMIN') p.forEach(function (k) { if (!has(a, k) || k === 'admins.manage') throw E(403, 'You can only grant permissions you hold yourself.'); });
    }
    var pw = b.password || tempPassword(), bad = b.password && checkPassword(b.password); if (bad) throw E(400, bad);
    var u = { id: 'u' + nextId(db, 'u'), fullName: fullName, firstName: String(b.firstName || '').trim() || guessFirst(fullName), matric: matric, role: role, email: String(b.email || '').trim(), phone: String(b.phone || '').trim(),
      active: true, mustChangePassword: true, passwordHash: hash(pw), showOnTeam: !!b.showOnTeam, permissions: p, suspendedUntil: null, createdAt: nowISO(), createdBy: a.id, order: 1000 + db.seq.u };
    db.users.push(u);
    log(c, 'USER_CREATED', 'user', u.id, fullName + ' (' + matric + ') registered as ' + role + '.');
    return { user: pubUser(u), tempPassword: pw };
  });
  r('PATCH', '/users/:id', {}, function (c) {
    var db = c.db, a = c.user, t = userById(db, c.params.id), b = c.body;
    if (!t) throw E(404, 'User not found.');
    var ok = canTouch(a, t);
    if (!ok) throw E(403, t.role === 'SUPER_ADMIN' ? 'The Super Admin account is protected and cannot be changed by others.' : 'You do not have permission to change this account.');
    if (t.role === 'SUPER_ADMIN') {
      ['role', 'active', 'matric', 'permissions'].forEach(function (k) { if (b[k] !== undefined && b[k] !== t[k] && JSON.stringify(b[k]) !== JSON.stringify(t[k])) throw E(403, 'The Super Admin role, status and ID cannot be changed.'); });
    }
    if (b.fullName !== undefined) { if (String(b.fullName).trim().length < 3) throw E(400, 'Enter the full name.'); t.fullName = String(b.fullName).trim().replace(/\s+/g, ' '); }
    if (b.firstName !== undefined) t.firstName = String(b.firstName).trim();
    if (b.email !== undefined) t.email = String(b.email).trim();
    if (b.phone !== undefined) t.phone = String(b.phone).trim();
    if (b.showOnTeam !== undefined) { if (a.role !== 'SUPER_ADMIN' && !has(a, 'members.manage')) throw E(403, 'You cannot change the public team list.'); t.showOnTeam = !!b.showOnTeam; }
    if (b.matric !== undefined && b.matric !== t.matric) {
      if (a.role !== 'SUPER_ADMIN') throw E(403, 'Only the Super Admin can change a matric number.');
      if (db.users.some(function (u) { return u.id !== t.id && norm(u.matric) === norm(b.matric); })) throw E(409, 'That matric number is already registered.');
      t.matric = String(b.matric).trim();
    }
    if (b.active !== undefined && b.active !== t.active) {
      if (t.id === a.id) throw E(400, 'You cannot deactivate your own account.');
      t.active = !!b.active;
      log(c, t.active ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', 'user', t.id, t.fullName);
    }
    if (b.role !== undefined && b.role !== t.role) {
      if (b.role === 'SUPER_ADMIN' || ROLES.indexOf(b.role) < 0) throw E(400, 'Choose a valid role.');
      var viaAdmins = a.role !== 'SUPER_ADMIN' && has(a, 'admins.manage') && ['STUDENT', 'TECHNOLOGIST', 'ADMIN'].indexOf(b.role) >= 0 && ['STUDENT', 'TECHNOLOGIST', 'ADMIN'].indexOf(t.role) >= 0;
      if (a.role !== 'SUPER_ADMIN' && !viaAdmins) throw E(403, 'You cannot assign that role.');
      var old = t.role; t.role = b.role;
      if (b.role === 'ADMIN' && a.role !== 'SUPER_ADMIN') t.permissions = (b.permissions || []).filter(function (k) { return has(a, k) && k !== 'admins.manage'; });
      if (b.role === 'STUDENT' || b.role === 'TECHNOLOGIST') t.permissions = [];
      log(c, 'ROLE_CHANGED', 'user', t.id, t.fullName + ': ' + old + ' to ' + b.role);
      notify(db, [t.id], 'Your role changed', 'You are now registered as ' + b.role.replace('_', ' ').toLowerCase() + '.', '');
    }
    log(c, 'USER_UPDATED', 'user', t.id, t.fullName);
    return { user: pubUser(t) };
  });
  r('DELETE', '/users/:id', {}, function (c) {
    var db = c.db, t = userById(db, c.params.id);
    if (!t) throw E(404, 'User not found.');
    if (t.role === 'SUPER_ADMIN') throw E(403, 'The Super Admin account cannot be removed.');
    if (c.user.role !== 'SUPER_ADMIN') throw E(403, 'Only the Super Admin can remove accounts. You can deactivate this account instead.');
    if (t.id === c.user.id) throw E(400, 'You cannot remove your own account.');
    if (db.bookings.some(function (b) { return b.userId === t.id && b.status === 'COLLECTED'; })) throw E(409, 'This user still holds collected equipment. Record the return first.');
    db.users = db.users.filter(function (u) { return u.id !== t.id; });
    log(c, 'USER_REMOVED', 'user', t.id, t.fullName + ' (' + t.matric + ')');
    return { ok: true };
  });
  r('POST', '/users/:id/reset-password', {}, function (c) {
    var t = userById(c.db, c.params.id);
    if (!t) throw E(404, 'User not found.');
    if (!canTouch(c.user, t) || t.role === 'SUPER_ADMIN') throw E(403, 'You do not have permission to reset this password.');
    var pw = tempPassword(); t.passwordHash = hash(pw); t.mustChangePassword = true;
    log(c, 'PASSWORD_RESET', 'user', t.id, t.fullName);
    return { tempPassword: pw };
  });
  r('PUT', '/users/:id/permissions', {}, function (c) {
    var a = c.user, t = userById(c.db, c.params.id), want = (c.body.permissions || []).filter(function (k) { return PERM_KEYS.indexOf(k) >= 0; });
    if (!t) throw E(404, 'User not found.');
    if (t.role !== 'LECTURER' && t.role !== 'ADMIN') throw E(400, 'Permissions apply to lecturers and administrators only.');
    if (a.role !== 'SUPER_ADMIN') {
      if (!has(a, 'admins.manage') || t.role !== 'ADMIN') throw E(403, 'You can only manage the permissions of administrators you authorize.');
      want.forEach(function (k) { if (!has(a, k) || k === 'admins.manage') throw E(403, 'You can only grant permissions you hold yourself.'); });
    }
    t.permissions = want;
    log(c, 'PERMISSIONS_CHANGED', 'user', t.id, t.fullName + ': ' + (want.join(', ') || 'none'));
    notify(c.db, [t.id], 'Your permissions changed', 'An administrator updated what you can do in the portal.', '');
    return { user: pubUser(t) };
  });

  // ---- contributors (Super Admin only)
  function superOnly(c) { if (c.user.role !== 'SUPER_ADMIN') throw E(403, 'Only the Super Admin can manage contributors.'); }
  r('GET', '/contributors', {}, function (c) { superOnly(c); return { contributors: clone(c.db.contributors) }; });
  r('POST', '/contributors', {}, function (c) {
    superOnly(c);
    var b = c.body, name = String(b.fullName || '').trim(), m = String(b.matric || '').trim();
    if (name.length < 3 || m.length < 4) throw E(400, 'Enter the full name and matric number.');
    if (c.db.contributors.some(function (x) { return norm(x.matric) === norm(m); })) throw E(409, 'That contributor is already listed.');
    var o = { id: 'c' + nextId(c.db, 'c'), fullName: name, matric: m, status: 'PENDING', receiptRef: '', dateAdded: nowISO(), confirmedBy: null, confirmedAt: null };
    c.db.contributors.push(o);
    log(c, 'CONTRIBUTOR_ADDED', 'contributor', o.id, name);
    return { contributor: o };
  });
  r('PATCH', '/contributors/:id', {}, function (c) {
    superOnly(c);
    var o = c.db.contributors.find(function (x) { return x.id === c.params.id; });
    if (!o) throw E(404, 'Contributor not found.');
    if (c.body.fullName) o.fullName = String(c.body.fullName).trim();
    if (c.body.matric) o.matric = String(c.body.matric).trim();
    log(c, 'CONTRIBUTOR_UPDATED', 'contributor', o.id, o.fullName);
    return { contributor: o };
  });
  r('DELETE', '/contributors/:id', {}, function (c) {
    superOnly(c);
    var o = c.db.contributors.find(function (x) { return x.id === c.params.id; });
    if (!o) throw E(404, 'Contributor not found.');
    c.db.contributors = c.db.contributors.filter(function (x) { return x.id !== o.id; });
    log(c, 'CONTRIBUTOR_REMOVED', 'contributor', o.id, o.fullName);
    return { ok: true };
  });
  r('POST', '/contributors/:id/confirm', {}, function (c) {
    superOnly(c);
    var o = c.db.contributors.find(function (x) { return x.id === c.params.id; }), ref = String(c.body.receiptRef || '').trim();
    if (!o) throw E(404, 'Contributor not found.');
    if (ref.length < 3) throw E(400, 'Enter the receipt reference from the WhatsApp group.');
    o.status = 'PAID'; o.receiptRef = ref; o.confirmedBy = c.user.id; o.confirmedAt = nowISO();
    log(c, 'PAYMENT_CONFIRMED', 'contributor', o.id, o.fullName + ' - ' + ref);
    return { contributor: o };
  });
  r('POST', '/contributors/:id/unconfirm', {}, function (c) {
    superOnly(c);
    var o = c.db.contributors.find(function (x) { return x.id === c.params.id; });
    if (!o) throw E(404, 'Contributor not found.');
    o.status = 'PENDING'; o.receiptRef = ''; o.confirmedBy = null; o.confirmedAt = null;
    log(c, 'PAYMENT_REVOKED', 'contributor', o.id, o.fullName);
    return { contributor: o };
  });

  // ---- laboratories and equipment
  r('GET', '/laboratories', {}, function (c) { return { laboratories: clone(c.db.labs) }; });
  r('POST', '/laboratories', {}, function (c) {
    need(c, 'equipment.manage');
    var b = c.body; if (!String(b.name || '').trim()) throw E(400, 'Enter the laboratory name.');
    var l = { id: 'l' + nextId(c.db, 'l'), code: String(b.code || '').trim().toUpperCase() || b.name.slice(0, 3).toUpperCase(), name: b.name.trim(), location: String(b.location || '').trim(), inCharge: String(b.inCharge || '').trim() };
    c.db.labs.push(l); log(c, 'LAB_ADDED', 'laboratory', l.id, l.name);
    return { laboratory: l };
  });
  r('PATCH', '/laboratories/:id', {}, function (c) {
    need(c, 'equipment.manage');
    var l = c.db.labs.find(function (x) { return x.id === c.params.id; });
    if (!l) throw E(404, 'Laboratory not found.');
    ['name', 'code', 'location', 'inCharge'].forEach(function (k) { if (c.body[k] !== undefined) l[k] = String(c.body[k]).trim(); });
    log(c, 'LAB_UPDATED', 'laboratory', l.id, l.name);
    return { laboratory: l };
  });
  r('GET', '/equipment', {}, function (c) { return { equipment: clone(c.db.equipment) }; });
  r('POST', '/equipment', {}, function (c) {
    need(c, 'equipment.manage');
    var b = c.body, db = c.db;
    if (String(b.name || '').trim().length < 2) throw E(400, 'Enter the equipment name.');
    if (!db.labs.some(function (l) { return l.id === b.labId; })) throw E(400, 'Choose a laboratory.');
    var id = nextId(db, 'e');
    var e = { id: 'e' + id, tag: 'EQ-' + pad(id, 4), name: b.name.trim(), category: String(b.category || 'General').trim(), labId: b.labId, description: String(b.description || '').trim(), serial: String(b.serial || '').trim(), bench: String(b.bench || '').trim(),
      status: b.status || 'AVAILABLE', condition: b.condition || 'GOOD', restriction: b.restriction || 'NONE', createdAt: nowISO() };
    db.equipment.push(e); log(c, 'EQUIPMENT_ADDED', 'equipment', e.id, e.tag + ' ' + e.name);
    return { equipment: e };
  });
  r('PATCH', '/equipment/:id', {}, function (c) {
    need(c, 'equipment.manage');
    var e = eqById(c.db, c.params.id), b = c.body;
    if (!e) throw E(404, 'Equipment not found.');
    ['name', 'category', 'labId', 'description', 'serial', 'bench', 'status', 'condition', 'restriction'].forEach(function (k) { if (b[k] !== undefined) e[k] = typeof b[k] === 'string' ? b[k].trim() : b[k]; });
    log(c, 'EQUIPMENT_UPDATED', 'equipment', e.id, e.tag + ' ' + e.name + ' (' + e.status + ', ' + e.condition + ')');
    return { equipment: e };
  });
  r('DELETE', '/equipment/:id', {}, function (c) {
    need(c, 'equipment.manage');
    var e = eqById(c.db, c.params.id);
    if (!e) throw E(404, 'Equipment not found.');
    if (c.db.bookings.some(function (b) { return b.equipmentId === e.id; })) throw E(409, 'This equipment has booking history. Mark it as retired instead of deleting it.');
    c.db.equipment = c.db.equipment.filter(function (x) { return x.id !== e.id; });
    log(c, 'EQUIPMENT_REMOVED', 'equipment', e.id, e.tag + ' ' + e.name);
    return { ok: true };
  });
  r('GET', '/equipment/:id/availability', {}, function (c) {
    var e = eqById(c.db, c.params.id), date = c.query.date || todayStr();
    if (!e) throw E(404, 'Equipment not found.');
    var wd = new Date(date + 'T00:00:00').getDay(), open = c.db.settings.labDays.indexOf(wd) >= 0;
    return { date: date, open: open, slots: open ? slotView(c.db, e.id, date, c.user.id) : [] };
  });

  // ---- bookings
  r('GET', '/bookings', {}, function (c) {
    var db = c.db, all = c.query.scope === 'all';
    if (all && !has(c.user, 'bookings.view') && !has(c.user, 'bookings.decide')) throw E(403, 'You do not have permission to do that.');
    var list = db.bookings.filter(function (b) { return all || b.userId === c.user.id; });
    list.sort(function (a, b) { return (b.date + b.start).localeCompare(a.date + a.start) || b.id.localeCompare(a.id); });
    return { bookings: list.map(function (b) { return joinBooking(db, b); }) };
  });
  r('POST', '/bookings', {}, function (c) {
    var u = c.user, db = c.db, S = db.settings, b = c.body, today = todayStr();
    if (u.role !== 'STUDENT' && u.role !== 'LECTURER') throw E(403, 'Only students and lecturers can request equipment.');
    if (isSuspended(u)) throw E(403, 'Booking is suspended until ' + isoDate(new Date(u.suspendedUntil)) + ' because of an earlier penalty.');
    var e = eqById(db, b.equipmentId);
    if (!e) throw E(404, 'Choose the equipment to book.');
    if (e.status !== 'AVAILABLE') throw E(409, 'This equipment is not open for booking right now.');
    if (e.restriction === 'LECTURER_ONLY' && u.role !== 'LECTURER') throw E(403, 'This equipment is reserved for lecturers.');
    if (e.restriction === 'SUPERVISED' && u.role === 'STUDENT' && String(b.supervisor || '').trim().length < 3) throw E(400, 'Enter the lecturer or technologist who will supervise you.');
    if (String(b.purpose || '').trim().length < 5) throw E(400, 'Describe what you will use it for.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) throw E(400, 'Choose a booking date.');
    if (b.date < today) throw E(400, 'You cannot book a date that has passed.');
    if (b.date > addDays(today, S.maxAdvanceDays)) throw E(400, 'You can book up to ' + S.maxAdvanceDays + ' days ahead.');
    if (S.labDays.indexOf(new Date(b.date + 'T00:00:00').getDay()) < 0) throw E(400, 'The laboratory is closed on that day.');
    var ids = Array.isArray(b.slotIds) ? b.slotIds : [];
    var sl = S.timeSlots.filter(function (s) { return ids.indexOf(s.id) >= 0; }).sort(function (x, y) { return toMin(x.start) - toMin(y.start); });
    if (!sl.length || sl.length !== ids.length) throw E(400, 'Select at least one time slot.');
    if (sl.length > S.maxSlotsPerBooking) throw E(400, 'You can book up to ' + S.maxSlotsPerBooking + ' consecutive slots at a time.');
    for (var i = 1; i < sl.length; i++) if (sl[i].start !== sl[i - 1].end) throw E(400, 'Selected slots must follow each other.');
    var start = sl[0].start, end = sl[sl.length - 1].end;
    if (b.date === today && dt(b.date, start) <= new Date()) throw E(409, 'That time slot has already started.');
    var clash = db.bookings.find(function (x) { return x.equipmentId === e.id && x.date === b.date && ACTIVE.indexOf(x.status) >= 0 && toMin(x.start) < toMin(end) && toMin(start) < toMin(x.end); });
    if (clash) throw E(409, 'That time overlaps another booking for this equipment (' + clash.start + ' to ' + clash.end + '). Pick a free slot.');
    var active = db.bookings.filter(function (x) { return x.userId === u.id && ACTIVE.indexOf(x.status) >= 0; });
    if (active.length >= S.maxActiveBookings) throw E(409, 'You already have ' + S.maxActiveBookings + ' active bookings. Finish or cancel one first.');
    if (db.bookings.some(function (x) { return x.userId === u.id && isOverdue(db, x); })) throw E(403, 'Return your overdue equipment before booking again.');
    var id = nextId(db, 'b');
    var bk = { id: 'b' + id, ref: 'BK-' + pad(id, 4), equipmentId: e.id, userId: u.id, date: b.date, start: start, end: end, slotIds: sl.map(function (s) { return s.id; }), purpose: String(b.purpose).trim(),
      supervisor: String(b.supervisor || '').trim(), status: 'PENDING', createdAt: nowISO(), selfService: false };
    db.bookings.push(bk);
    log(c, 'BOOKING_REQUESTED', 'booking', bk.id, bk.ref + ' ' + e.name + ' ' + bk.date + ' ' + start + '-' + end);
    notify(db, techIds(db), 'New booking request', u.fullName + ' requested ' + e.name + ' on ' + bk.date + ' (' + start + ' to ' + end + ').', 'bookings');
    notify(db, [u.id], 'Request sent', bk.ref + ' for ' + e.name + ' is waiting for the technologist.', 'bookings');
    return { booking: joinBooking(db, bk) };
  });
  function getBooking(c) { var b = c.db.bookings.find(function (x) { return x.id === c.params.id; }); if (!b) throw E(404, 'Booking not found.'); return b; }
  r('POST', '/bookings/:id/approve', {}, function (c) {
    need(c, 'bookings.decide');
    var b = getBooking(c), e = eqById(c.db, b.equipmentId);
    if (b.status !== 'PENDING') throw E(409, 'Only pending requests can be approved.');
    if (!e || e.status !== 'AVAILABLE') throw E(409, 'This equipment is not available. Update its status first.');
    b.status = 'APPROVED'; b.decidedBy = c.user.id; b.decidedAt = nowISO(); b.decisionNote = String(c.body.note || '').trim(); b.selfService = !!c.body.selfService;
    log(c, 'BOOKING_APPROVED', 'booking', b.id, b.ref + (b.selfService ? ' (self-service collection and return allowed)' : ''));
    notify(c.db, [b.userId], 'Booking approved', e.name + ' on ' + b.date + ' (' + b.start + ' to ' + b.end + ') is approved. ' + (b.selfService ? 'You can record collection and return yourself.' : 'Collect it from the technologist.'), 'bookings');
    return { booking: joinBooking(c.db, b) };
  });
  r('POST', '/bookings/:id/reject', {}, function (c) {
    need(c, 'bookings.decide');
    var b = getBooking(c), reason = String(c.body.reason || '').trim();
    if (b.status !== 'PENDING') throw E(409, 'Only pending requests can be rejected.');
    if (reason.length < 3) throw E(400, 'Give a short reason so the requester knows why.');
    b.status = 'REJECTED'; b.decidedBy = c.user.id; b.decidedAt = nowISO(); b.decisionNote = reason;
    log(c, 'BOOKING_REJECTED', 'booking', b.id, b.ref + ': ' + reason);
    notify(c.db, [b.userId], 'Booking rejected', b.ref + ' was rejected: ' + reason, 'bookings');
    return { booking: joinBooking(c.db, b) };
  });
  r('POST', '/bookings/:id/cancel', {}, function (c) {
    var b = getBooking(c);
    if (b.userId !== c.user.id && !has(c.user, 'bookings.decide')) throw E(403, 'You can only cancel your own bookings.');
    if (b.status !== 'PENDING' && b.status !== 'APPROVED') throw E(409, 'This booking can no longer be cancelled.');
    b.status = 'CANCELLED';
    log(c, 'BOOKING_CANCELLED', 'booking', b.id, b.ref);
    if (b.userId !== c.user.id) notify(c.db, [b.userId], 'Booking cancelled', b.ref + ' was cancelled by the laboratory.', 'bookings');
    return { booking: joinBooking(c.db, b) };
  });
  r('POST', '/bookings/:id/collect', {}, function (c) {
    var b = getBooking(c), e = eqById(c.db, b.equipmentId), own = b.userId === c.user.id, staff = has(c.user, 'bookings.decide');
    if (!staff && !(own && b.selfService)) throw E(403, own ? 'The technologist has not authorised self-service collection for this booking.' : 'You do not have permission to do that.');
    if (b.status !== 'APPROVED') throw E(409, 'Only approved bookings can be collected.');
    if (c.db.settings.strictCollectionDate && b.date !== todayStr()) throw E(409, 'Equipment can only be collected on the booking date.');
    if (!e || e.status !== 'AVAILABLE') throw E(409, 'This equipment is currently ' + (e ? e.status.replace('_', ' ').toLowerCase() : 'unavailable') + '.');
    b.status = 'COLLECTED'; b.collectedAt = nowISO(); b.collectedBy = { id: c.user.id, name: c.user.fullName }; b.collectedVia = staff && !own ? 'TECHNOLOGIST' : 'SELF';
    log(c, 'EQUIPMENT_COLLECTED', 'booking', b.id, b.ref + ' ' + e.name + ' (' + b.collectedVia.toLowerCase() + ')');
    if (!own) notify(c.db, [b.userId], 'Collection recorded', 'You collected ' + e.name + '. Return it by ' + b.end + ' on ' + b.date + '.', 'bookings');
    return { booking: joinBooking(c.db, b) };
  });
  r('POST', '/bookings/:id/return', {}, function (c) {
    var b = getBooking(c), e = eqById(c.db, b.equipmentId), own = b.userId === c.user.id, staff = has(c.user, 'bookings.decide');
    if (!staff && !(own && b.selfService)) throw E(403, own ? 'The technologist has not authorised self-service return for this booking.' : 'You do not have permission to do that.');
    if (b.status !== 'COLLECTED') throw E(409, 'Only collected equipment can be returned.');
    b.status = 'RETURN_PENDING'; b.returnedAt = nowISO();
    log(c, 'RETURN_RECORDED', 'booking', b.id, b.ref + ' ' + (e ? e.name : '') + ' is waiting for inspection.');
    if (own) notify(c.db, techIds(c.db), 'Return waiting for inspection', c.user.fullName + ' returned ' + (e ? e.name : 'equipment') + ' (' + b.ref + ').', 'bookings');
    return { booking: joinBooking(c.db, b) };
  });
  r('POST', '/bookings/:id/inspect', {}, function (c) {
    need(c, 'bookings.decide');
    var db = c.db, b = getBooking(c), e = eqById(db, b.equipmentId), u = userById(db, b.userId), cond = c.body.condition, rem = String(c.body.remarks || '').trim();
    if (b.status !== 'COLLECTED' && b.status !== 'RETURN_PENDING') throw E(409, 'This booking is not waiting for a return.');
    if (['GOOD', 'DAMAGED', 'MISSING_PARTS'].indexOf(cond) < 0) throw E(400, 'Choose the condition of the returned equipment.');
    if (cond !== 'GOOD' && rem.length < 5) throw E(400, 'Describe the damage or missing parts.');
    if (!b.returnedAt) b.returnedAt = nowISO();
    b.status = 'RETURNED'; b.inspection = { condition: cond, remarks: rem, by: c.user.id, byName: c.user.fullName, at: nowISO() };
    var rec = { id: 'r' + nextId(db, 'r'), bookingId: b.id, equipmentId: b.equipmentId, returnedAt: b.returnedAt, receivedBy: c.user.id, condition: cond, remarks: rem, faultId: null };
    if (cond !== 'GOOD' && e) {
      var fid = nextId(db, 'f');
      var f = { id: 'f' + fid, ref: 'FR-' + pad(fid, 4), equipmentId: e.id, description: (cond === 'DAMAGED' ? 'Damaged on return: ' : 'Parts missing on return: ') + rem, severity: cond === 'DAMAGED' ? 'HIGH' : 'MEDIUM', reportedBy: c.user.id,
        dateReported: nowISO(), status: 'OPEN', remarks: [], resolution: null, bookingId: b.id, source: 'INSPECTION' };
      db.faults.push(f); rec.faultId = f.id;
      if (cond === 'DAMAGED') { e.status = 'UNDER_REPAIR'; e.condition = 'DAMAGED'; } else { e.status = 'UNAVAILABLE'; e.condition = 'POOR'; }
      if (u) {
        var days = db.settings.damagePenaltyDays, until = applyPenalty(db, u, days);
        b.penalty = { type: cond, days: days, until: until };
        notify(db, [u.id], 'Penalty applied', 'Returned equipment was ' + (cond === 'DAMAGED' ? 'damaged' : 'incomplete') + '. Booking is suspended for ' + days + ' days.', 'bookings');
      }
      log(c, 'FAULT_FROM_INSPECTION', 'fault', f.id, f.ref + ' ' + e.name);
    } else if (u) {
      notify(db, [u.id], 'Return confirmed', (e ? e.name : 'Equipment') + ' was inspected and accepted. Thank you.', 'bookings');
    }
    db.returns.push(rec);
    log(c, 'RETURN_INSPECTED', 'booking', b.id, b.ref + ' - ' + cond);
    return { booking: joinBooking(db, b) };
  });

  // ---- faults
  r('GET', '/faults', {}, function (c) {
    var db = c.db, all = has(c.user, 'faults.manage') || has(c.user, 'reports.view');
    var list = db.faults.filter(function (f) { return all || f.reportedBy === c.user.id; }).sort(function (a, b) { return b.dateReported.localeCompare(a.dateReported); });
    return { faults: list.map(function (f) { return joinFault(db, f); }) };
  });
  r('POST', '/faults', {}, function (c) {
    var db = c.db, b = c.body, e = eqById(db, b.equipmentId);
    if (!e) throw E(400, 'Choose the equipment that has a fault.');
    if (String(b.description || '').trim().length < 8) throw E(400, 'Describe the fault in a few words.');
    var sev = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].indexOf(b.severity) >= 0 ? b.severity : 'MEDIUM', id = nextId(db, 'f');
    var f = { id: 'f' + id, ref: 'FR-' + pad(id, 4), equipmentId: e.id, description: String(b.description).trim(), severity: sev, reportedBy: c.user.id, dateReported: nowISO(), status: 'OPEN', remarks: [], resolution: null, bookingId: b.bookingId || null, source: 'REPORT' };
    db.faults.push(f);
    if (sev === 'CRITICAL' && e.status === 'AVAILABLE') { e.status = 'UNDER_REPAIR'; }
    log(c, 'FAULT_REPORTED', 'fault', f.id, f.ref + ' ' + e.name + ' (' + sev + ')');
    notify(db, techIds(db).concat(staffWith(db, 'faults.manage')), 'Fault reported', c.user.fullName + ' reported a ' + sev.toLowerCase() + ' fault on ' + e.name + '.', 'faults');
    return { fault: joinFault(db, f) };
  });
  r('PATCH', '/faults/:id', {}, function (c) {
    need(c, 'faults.manage');
    var db = c.db, f = db.faults.find(function (x) { return x.id === c.params.id; }), b = c.body;
    if (!f) throw E(404, 'Fault report not found.');
    var e = eqById(db, f.equipmentId);
    if (b.remark && String(b.remark).trim()) f.remarks.push({ by: c.user.id, byName: c.user.fullName, at: nowISO(), text: String(b.remark).trim() });
    if (b.status && b.status !== f.status) {
      if (['OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED'].indexOf(b.status) < 0) throw E(400, 'Choose a valid status.');
      if (b.status === 'RESOLVED') {
        var note = String((b.resolution && b.resolution.note) || '').trim();
        if (note.length < 5) throw E(400, 'Describe how the fault was resolved.');
        f.resolution = { note: note, by: c.user.id, byName: c.user.fullName, at: nowISO(), cost: (b.resolution && b.resolution.cost) || '' };
        if (b.restoreEquipment && e) { e.status = 'AVAILABLE'; e.condition = b.equipmentCondition || 'GOOD'; }
      }
      if (b.status === 'IN_REVIEW' && b.takeOffline && e && e.status === 'AVAILABLE') e.status = 'UNDER_REPAIR';
      f.status = b.status;
      log(c, 'FAULT_' + b.status, 'fault', f.id, f.ref + ' ' + (e ? e.name : ''));
      notify(db, [f.reportedBy], 'Fault update', f.ref + ' is now ' + b.status.replace('_', ' ').toLowerCase() + '.', 'faults');
    } else if (b.remark) {
      log(c, 'FAULT_REMARK', 'fault', f.id, f.ref);
    }
    return { fault: joinFault(db, f) };
  });

  // ---- notifications
  r('GET', '/notifications', {}, function (c) {
    var list = c.db.notifications.filter(function (n) { return n.userId === c.user.id; });
    return { notifications: clone(list.slice(0, 80)), unread: list.filter(function (n) { return !n.read; }).length };
  });
  r('POST', '/notifications/read', {}, function (c) {
    var ids = c.body.ids;
    c.db.notifications.forEach(function (n) { if (n.userId === c.user.id && (!ids || ids.indexOf(n.id) >= 0)) n.read = true; });
    return { ok: true };
  });

  // ---- audit, settings, stats
  r('GET', '/audit', {}, function (c) {
    need(c, 'audit.view');
    var q = norm(c.query.q), list = c.db.audit.filter(function (a) { return !q || norm(a.actorName + ' ' + a.action + ' ' + a.detail).indexOf(q) >= 0; });
    return { entries: clone(list.slice(0, +c.query.limit || 150)) };
  });
  r('GET', '/settings', {}, function (c) {
    return { settings: clone(c.db.settings), permissionCatalog: PERMS.map(function (p) { return { key: p[0], label: p[1], description: p[2] }; }) };
  });
  r('PUT', '/settings', {}, function (c) {
    if (c.user.role !== 'SUPER_ADMIN') throw E(403, 'Only the Super Admin can change settings.');
    var S = c.db.settings, b = c.body;
    ['maxActiveBookings', 'maxAdvanceDays', 'maxSlotsPerBooking', 'graceMinutes', 'damagePenaltyDays', 'overduePenaltyDays'].forEach(function (k) {
      if (b[k] !== undefined) { var n = Math.round(+b[k]); if (!(n >= 0 && n <= 365)) throw E(400, 'Enter a number between 0 and 365 for ' + k + '.'); S[k] = n; }
    });
    if (b.maxActiveBookings !== undefined && S.maxActiveBookings < 1) throw E(400, 'Allow at least one active booking.');
    if (b.projectName !== undefined && String(b.projectName).trim()) S.projectName = String(b.projectName).trim();
    if (b.strictCollectionDate !== undefined) S.strictCollectionDate = !!b.strictCollectionDate;
    if (b.lecturerInChargeId !== undefined && userById(c.db, b.lecturerInChargeId)) S.lecturerInChargeId = b.lecturerInChargeId;
    if (Array.isArray(b.timeSlots)) {
      var slots = b.timeSlots.map(function (s, i) { return { id: s.id || 'S' + (i + 1), start: s.start, end: s.end }; });
      slots.forEach(function (s) { if (!/^\d{2}:\d{2}$/.test(s.start) || !/^\d{2}:\d{2}$/.test(s.end) || toMin(s.start) >= toMin(s.end)) throw E(400, 'Each slot needs a start time before its end time.'); });
      slots.sort(function (a, b2) { return toMin(a.start) - toMin(b2.start); });
      for (var i = 1; i < slots.length; i++) if (toMin(slots[i].start) < toMin(slots[i - 1].end)) throw E(400, 'Time slots cannot overlap.');
      S.timeSlots = slots;
    }
    if (Array.isArray(b.labDays)) S.labDays = b.labDays.map(Number).filter(function (n) { return n >= 0 && n <= 6; });
    log(c, 'SETTINGS_CHANGED', 'settings', '', 'Application settings updated.');
    return { settings: clone(S) };
  });
  r('GET', '/stats/overview', {}, function (c) {
    var db = c.db, u = c.user, all = has(u, 'bookings.view') || has(u, 'bookings.decide');
    var bs = db.bookings.filter(function (b) { return all || b.userId === u.id; });
    var days = lastDays(7), today = todayStr();
    var byStatus = {};
    bs.forEach(function (b) { byStatus[b.status] = (byStatus[b.status] || 0) + 1; });
    var util = {};
    bs.forEach(function (b) { if (b.status !== 'REJECTED' && b.status !== 'CANCELLED') { var o = util[b.equipmentId] || (util[b.equipmentId] = { count: 0, hours: 0 }); o.count++; o.hours += (toMin(b.end) - toMin(b.start)) / 60; } });
    var labs = {};
    bs.forEach(function (b) { var e = eqById(db, b.equipmentId); if (e && b.status !== 'REJECTED' && b.status !== 'CANCELLED') labs[e.labId] = (labs[e.labId] || 0) + 1; });
    var faultsBy = {};
    db.faults.filter(function (f) { return has(u, 'faults.manage') || has(u, 'reports.view') || f.reportedBy === u.id; }).forEach(function (f) { faultsBy[f.status] = (faultsBy[f.status] || 0) + 1; });
    var out = {
      role: u.role,
      counts: {
        equipmentTotal: db.equipment.length,
        equipmentAvailable: db.equipment.filter(function (e) { return e.status === 'AVAILABLE'; }).length,
        equipmentRepair: db.equipment.filter(function (e) { return e.status === 'UNDER_REPAIR' || e.status === 'UNAVAILABLE'; }).length,
        pending: bs.filter(function (b) { return b.status === 'PENDING'; }).length,
        approved: bs.filter(function (b) { return b.status === 'APPROVED'; }).length,
        out: bs.filter(function (b) { return b.status === 'COLLECTED'; }).length,
        awaitingInspection: bs.filter(function (b) { return b.status === 'RETURN_PENDING'; }).length,
        overdue: bs.filter(function (b) { return isOverdue(db, b); }).length,
        today: bs.filter(function (b) { return b.date === today && ACTIVE.concat(['RETURNED']).indexOf(b.status) >= 0; }).length,
        total: bs.length,
        openFaults: db.faults.filter(function (f) { return (f.status === 'OPEN' || f.status === 'IN_REVIEW') && (all || f.reportedBy === u.id); }).length,
        users: has(u, 'members.view') || u.role === 'SUPER_ADMIN' ? db.users.length : null,
        contributorsPaid: u.role === 'SUPER_ADMIN' ? db.contributors.filter(function (x) { return x.status === 'PAID'; }).length : null,
        contributorsTotal: u.role === 'SUPER_ADMIN' ? db.contributors.length : null
      },
      scope: all ? 'all' : 'mine',
      bookingsByDay: days.map(function (d) { return { date: d, count: bs.filter(function (b) { return b.date === d && b.status !== 'REJECTED' && b.status !== 'CANCELLED'; }).length }; }),
      statusBreakdown: Object.keys(byStatus).map(function (k) { return { status: k, count: byStatus[k] }; }),
      utilisation: Object.keys(util).map(function (id) { var e = eqById(db, id); return { equipmentId: id, name: e ? e.name : 'Removed', count: util[id].count, hours: util[id].hours }; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 6),
      labs: db.labs.map(function (l) { return { labId: l.id, name: l.name, bookings: labs[l.id] || 0 }; }),
      faultsByStatus: Object.keys(faultsBy).map(function (k) { return { status: k, count: faultsBy[k] }; }),
      suspendedUntil: isSuspended(u) ? u.suspendedUntil : null,
      recent: has(u, 'audit.view') ? clone(db.audit.filter(function (a) { return a.action !== 'LOGIN'; }).slice(0, 8)) : []
    };
    return out;
  });

  // ---------------------------------------------------------------- dispatcher
  function match(method, path) {
    for (var i = 0; i < routes.length; i++) {
      var rt = routes[i];
      if (rt.method !== method) continue;
      var m = rt.re.exec(path);
      if (m) { var params = {}; rt.keys.forEach(function (k, j) { params[k] = decodeURIComponent(m[j + 1]); }); return { rt: rt, params: params }; }
    }
    return null;
  }
  function run(method, path, body) {
    var parts = String(path).split('?'), p = parts[0], query = {};
    (parts[1] || '').split('&').forEach(function (kv) { if (!kv) return; var s = kv.split('='); query[decodeURIComponent(s[0])] = decodeURIComponent(s[1] || ''); });
    var db = load();
    sweep(db);
    var m = match(method, p);
    if (!m) throw E(404, 'Not found.');
    var s = readSession();
    var user = s && db.users.find(function (u) { return u.id === s.userId && u.active; });
    var ctx = { db: db, user: user || null, body: body || {}, query: query, params: m.params,
      commit: function () { save(db); }, replaceDb: function (n) { db = n; ctx.db = n; } };
    if (m.rt.opts.auth !== false) {
      if (!user) { if (s) writeSession(null); throw E(401, 'Please sign in.'); }
      if (user.mustChangePassword && !m.rt.opts.allowMustChange) throw E(403, 'Choose a new password to continue.', { code: 'PASSWORD_CHANGE_REQUIRED' });
    }
    var out = m.rt.fn(ctx);
    save(ctx.db);
    return clone(out);
  }
  function request(method, path, body, opts) {
    return new Promise(function (resolve, reject) {
      function go() { try { resolve(run(method, path, body)); } catch (e) { reject(e); } }
      if (opts && opts.instant) go(); else setTimeout(go, 90 + Math.random() * 120);
    });
  }

  root.G12_MOCK = { request: request, ApiError: ApiError, demoCredentials: DEMO, _hash: hash, _reset: function () { LS.removeItem(KEY); SS.removeItem(SKEY); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.G12_MOCK;
})(typeof window !== 'undefined' ? window : globalThis);
