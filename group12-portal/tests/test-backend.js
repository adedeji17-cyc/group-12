// Node test for the demo backend. Run: node test-backend.js
const store = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
globalThis.localStorage = store(); globalThis.sessionStorage = store();
const api = require('../js/mock-backend.js');
const call = (m, p, b) => api.request(m, p, b, { instant: true });
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) { pass++; console.log('  ok  ', msg); } else { fail++; console.log('  FAIL', msg); } };
async function throws(fn, status, msg) { try { await fn(); ok(false, msg + ' (did not throw)'); } catch (e) { ok(e.status === status, msg + ' [' + e.status + ': ' + e.message + ']'); } }
const login = (portal, matric, firstName, password) => call('POST', '/auth/login', { portal, matric, firstName, password });
const logout = () => call('POST', '/auth/logout');
const D = api.demoCredentials;
function nextWorkday(n) { const d = new Date(); d.setHours(0,0,0,0); let c = 0; while (c < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) c++; } const p = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }

(async () => {
  console.log('Public team');
  let t = await call('GET', '/public/team');
  ok(t.members.length === 4 && t.members[0].matric === '20240214099', 'four team members in the brief order');
  ok(t.lecturer.fullName.includes('OMILABU'), 'lecturer shown');

  console.log('Auth');
  await throws(() => call('GET', '/equipment'), 401, 'equipment needs sign in');
  await throws(() => login('member', '99999999', 'x', 'x'), 401, 'unregistered member refused');
  await throws(() => login('member', D.student.id, 'WrongName', D.student.password), 401, 'wrong first name refused');
  await throws(() => login('member', D.student.id, 'Emmanuel', 'bad'), 401, 'wrong password refused');
  await throws(() => login('super', D.student.id, '', D.student.password), 403, 'student cannot use super portal');
  await throws(() => login('super', D.lecturer.id, '', D.lecturer.password), 403, 'lecturer cannot use super portal');
  await throws(() => login('admin', D.super.id, '', D.super.password), 401, 'super admin credentials give no hint on admin page');
  let r = await login('member', D.student.id, 'emmanuel', D.student.password);
  ok(r.user.role === 'STUDENT' && !r.mustChangePassword, 'student signs in (first name case-insensitive)');
  await logout();

  console.log('Lecturer first login');
  await throws(() => login('member', D.lecturer.id, 'Omilabu', D.lecturer.password).then(x => { if (x.user.role !== 'LECTURER') throw 0; return call('GET', '/equipment').catch(e => { throw e; }); }), 403, 'lecturer must change password before anything else');
  await call('POST', '/auth/change-password', { currentPassword: 'Lecturer', newPassword: 'short' }).catch(e => ok(e.status === 400, 'weak new password refused'));
  await call('POST', '/auth/change-password', { currentPassword: 'Lecturer', newPassword: 'OmilabuNew26' });
  ok((await call('GET', '/equipment')).equipment.length >= 12, 'lecturer can use portal after changing password');
  await logout();
  r = await login('admin', D.lecturer.id, '', 'OmilabuNew26');
  ok(r.user.role === 'LECTURER' && !r.mustChangePassword, 'lecturer signs in on admin portal with new password');

  console.log('Lecturer limits');
  await throws(() => call('GET', '/contributors'), 403, 'lecturer cannot see contributors');
  await throws(() => call('PUT', '/settings', { maxActiveBookings: 3 }), 403, 'lecturer cannot change settings');
  const su = (await call('GET', '/users')).users;
  const sa = su.find(u => u.role === 'SUPER_ADMIN');
  await throws(() => call('PATCH', '/users/' + sa.id, { active: false }), 403, 'lecturer cannot deactivate super admin');
  await throws(() => call('DELETE', '/users/' + sa.id), 403, 'lecturer cannot delete super admin');
  await throws(() => call('POST', '/users', { fullName: 'NEW LECTURER', matric: 'LEC-002', role: 'LECTURER' }), 403, 'lecturer cannot create lecturers');
  const created = await call('POST', '/users', { fullName: 'OKAFOR CHIDI JOHN', matric: '20240200001', role: 'STUDENT', showOnTeam: true });
  ok(created.tempPassword && created.user.mustChangePassword, 'lecturer registers a student with a temporary password');
  const adm = await call('POST', '/users', { fullName: 'YUSUF IBRAHIM ADE', matric: 'ADM-001', role: 'ADMIN', permissions: ['members.view', 'bookings.view'] });
  ok(adm.user.role === 'ADMIN' && adm.user.permissions.length === 2, 'lecturer authorises an administrator within limits');
  await throws(() => call('POST', '/users', { fullName: 'ZED ADMIN BIG', matric: 'ADM-002', role: 'ADMIN', permissions: ['admins.manage'] }), 403, 'lecturer cannot hand out admins.manage');
  await throws(() => call('PUT', '/users/' + adm.user.id + '/permissions', { permissions: ['audit.view', 'faults.manage'] }), 403, 'lecturer cannot grant a permission they lack (faults.manage)');
  t = await call('GET', '/public/team');
  ok(t.members.length === 5 && t.members[4].fullName === 'OKAFOR CHIDI JOHN', 'new member appears on public team list at once');
  await logout();

  console.log('New member login');
  r = await login('member', '20240200001', 'Chidi', created.tempPassword);
  ok(r.mustChangePassword === true, 'new member can sign in immediately and must change password');
  await call('POST', '/auth/change-password', { currentPassword: created.tempPassword, newPassword: 'Chidi2026ok' });
  await logout();

  console.log('Additional administrator');
  r = await login('admin', 'ADM-001', '', adm.tempPassword);
  await call('POST', '/auth/change-password', { currentPassword: adm.tempPassword, newPassword: 'Yusuf2026ok' });
  ok((await call('GET', '/bookings?scope=all')).bookings.length > 5, 'admin with bookings.view monitors all bookings');
  ok((await call('GET', '/users')).users.length > 5, 'admin with members.view lists users');
  await throws(() => call('GET', '/audit'), 403, 'admin without audit.view is refused');
  await throws(() => call('POST', '/users', { fullName: 'TEST PERSON ONE', matric: 'T-0001', role: 'STUDENT' }), 403, 'admin without members.manage cannot register');
  await logout();

  console.log('Super admin');
  r = await login('super', D.super.id, '', D.super.password);
  ok(r.user.role === 'SUPER_ADMIN' && r.user.effectivePermissions.length === 9, 'super admin signs in with all permissions');
  await throws(() => call('PATCH', '/users/' + sa.id, { role: 'STUDENT' }), 403, 'super admin cannot be demoted (not even by himself)');
  await throws(() => call('DELETE', '/users/' + sa.id), 403, 'super admin cannot be removed');
  const lec = su.find(u => u.role === 'LECTURER');
  await call('PUT', '/users/' + lec.id + '/permissions', { permissions: ['members.view', 'members.manage', 'admins.manage', 'bookings.view', 'reports.view', 'audit.view', 'faults.manage'] });
  ok(true, 'super admin edits lecturer permissions');
  const tech = await call('POST', '/users', { fullName: 'ADEBAYO SECOND TECH', matric: 'TECH-002', role: 'TECHNOLOGIST' });
  ok(tech.user.role === 'TECHNOLOGIST', 'super admin registers a technologist');
  await call('PATCH', '/users/' + created.user.id, { active: false });
  await logout();
  await throws(() => login('member', '20240200001', 'Chidi', 'Chidi2026ok'), 403, 'deactivated account cannot sign in');
  await login('super', D.super.id, '', D.super.password);
  await call('PATCH', '/users/' + created.user.id, { active: true });
  const c = await call('POST', '/contributors', { fullName: 'OKAFOR CHIDI JOHN', matric: '20240200001' });
  ok(c.contributor.status === 'PENDING', 'contributor added as pending');
  await throws(() => call('POST', '/contributors/' + c.contributor.id + '/confirm', { receiptRef: '' }), 400, 'payment needs a receipt reference');
  const paid = await call('POST', '/contributors/' + c.contributor.id + '/confirm', { receiptRef: 'WA-0007' });
  ok(paid.contributor.status === 'PAID' && paid.contributor.receiptRef === 'WA-0007', 'payment confirmed manually');
  ok((await call('GET', '/users')).users.find(u => u.matric === '20240200001').active, 'payment never touched login eligibility (still active)');
  ok((await call('GET', '/audit')).entries.length > 10, 'audit log has entries');
  await logout();

  console.log('Booking flow');
  const day = nextWorkday(3);
  await login('member', D.student.id, 'Emmanuel', D.student.password);
  const eqs = (await call('GET', '/equipment')).equipment;
  const scope = eqs.find(x => x.name === 'Digital oscilloscope'), core = eqs.find(x => x.name === 'Core router'), sw = eqs.find(x => x.name === 'Managed switch (24-port)'), cam = eqs.find(x => x.name === 'Thermal camera'), fl = eqs.find(x => x.name === 'Raspberry Pi 4 kit');
  const av = await call('GET', '/equipment/' + scope.id + '/availability?date=' + day);
  ok(av.slots.length === 5 && av.slots.every(s => s.state === 'free'), 'five free slots on a future day');
  await throws(() => call('POST', '/bookings', { equipmentId: core.id, date: day, slotIds: ['S1'], purpose: 'Demo of routing' }), 403, 'student cannot book lecturer-only equipment');
  await throws(() => call('POST', '/bookings', { equipmentId: sw.id, date: day, slotIds: ['S1'], purpose: 'VLAN practical' }), 400, 'supervised equipment needs a supervisor');
  await throws(() => call('POST', '/bookings', { equipmentId: cam.id, date: day, slotIds: ['S1'], purpose: 'Thermal tests' }), 409, 'equipment under repair cannot be booked');
  await throws(() => call('POST', '/bookings', { equipmentId: scope.id, date: day, slotIds: ['S1', 'S3'], purpose: 'Scope practical' }), 400, 'non-consecutive slots refused');
  await throws(() => call('POST', '/bookings', { equipmentId: scope.id, date: day, slotIds: ['S1', 'S2', 'S3'], purpose: 'Scope practical' }), 400, 'too many slots refused');
  await throws(() => call('POST', '/bookings', { equipmentId: scope.id, date: '2020-01-06', slotIds: ['S1'], purpose: 'Scope practical' }), 400, 'past date refused');
  const wk = (() => { const d = new Date(); d.setDate(d.getDate() + 1); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); const p = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })();
  await throws(() => call('POST', '/bookings', { equipmentId: scope.id, date: wk, slotIds: ['S1'], purpose: 'Scope practical' }), 400, 'weekend refused');
  const b1 = (await call('POST', '/bookings', { equipmentId: scope.id, date: day, slotIds: ['S2', 'S3'], purpose: 'Scope practical for SEN 311' })).booking;
  ok(b1.status === 'PENDING' && b1.start === '10:00' && b1.end === '14:00', 'request submitted for 10:00 to 14:00');
  await logout();
  await login('member', '20240204358', 'Beatrice', D.student.password);
  await throws(() => call('POST', '/bookings', { equipmentId: scope.id, date: day, slotIds: ['S3', 'S4'], purpose: 'Another scope practical' }), 409, 'DOUBLE BOOKING: overlapping slot is refused');
  const av2 = await call('GET', '/equipment/' + scope.id + '/availability?date=' + day);
  ok(av2.slots[1].state === 'pending' && av2.slots[2].state === 'pending' && av2.slots[3].state === 'free', 'availability shows requested slots as pending');
  const b2 = (await call('POST', '/bookings', { equipmentId: scope.id, date: day, slotIds: ['S4'], purpose: 'Another scope practical' })).booking;
  ok(b2.status === 'PENDING', 'adjacent slot is accepted');
  await throws(() => call('POST', '/bookings/' + b1.id + '/approve', {}), 403, 'student cannot approve');
  await logout();
  // active-booking limit
  await login('member', D.student.id, 'Emmanuel', D.student.password);
  const my = (await call('GET', '/bookings')).bookings.filter(b => ['PENDING','APPROVED'].includes(b.status));
  ok(my.length >= 1, 'student sees own bookings');
  await throws(async () => { for (let i = 0; i < 4; i++) await call('POST', '/bookings', { equipmentId: fl.id, date: nextWorkday(5 + i), slotIds: ['S1'], purpose: 'Pi project work ' + i }); }, 409, 'active-booking limit enforced');
  await logout();

  console.log('Technologist');
  await login('member', 'TECH-001', 'Technologist', D.technologist.password);
  await throws(() => call('POST', '/bookings/' + b1.id + '/reject', {}), 400, 'rejection needs a reason');
  await call('POST', '/bookings/' + b2.id + '/reject', { reason: 'Reserved for a class session' });
  const ap = (await call('POST', '/bookings/' + b1.id + '/approve', { selfService: true })).booking;
  ok(ap.status === 'APPROVED' && ap.selfService, 'approved with self-service');
  ok((await call('GET', '/bookings?scope=all')).bookings.find(b => b.id === b2.id).status === 'REJECTED', 'rejection recorded');
  await logout();

  console.log('Collection, return, inspection');
  await login('member', D.student.id, 'Emmanuel', D.student.password);
  await call('POST', '/bookings/' + b1.id + '/collect');
  const ret = (await call('POST', '/bookings/' + b1.id + '/return')).booking;
  ok(ret.status === 'RETURN_PENDING', 'student self-records collection and return');
  await throws(() => call('POST', '/bookings/' + b1.id + '/inspect', { condition: 'GOOD' }), 403, 'student cannot inspect');
  await logout();
  await login('member', 'TECH-001', 'Technologist', D.technologist.password);
  await throws(() => call('POST', '/bookings/' + b1.id + '/inspect', { condition: 'DAMAGED', remarks: '' }), 400, 'damage needs a description');
  const insp = (await call('POST', '/bookings/' + b1.id + '/inspect', { condition: 'DAMAGED', remarks: 'Probe cable torn at the BNC end' })).booking;
  ok(insp.status === 'RETURNED' && insp.penalty && insp.penalty.type === 'DAMAGED', 'damaged return recorded with a penalty');
  const eq2 = (await call('GET', '/equipment')).equipment.find(e => e.id === scope.id);
  ok(eq2.status === 'UNDER_REPAIR' && eq2.condition === 'DAMAGED', 'equipment moved to under repair');
  const faults = (await call('GET', '/faults')).faults;
  const autoFault = faults.find(f => f.bookingId === b1.id);
  ok(autoFault && autoFault.source === 'INSPECTION' && autoFault.status === 'OPEN', 'fault record opened from inspection');
  await throws(() => call('PATCH', '/faults/' + autoFault.id, { status: 'RESOLVED' }), 400, 'resolution needs a note');
  await call('PATCH', '/faults/' + autoFault.id, { status: 'IN_REVIEW', remark: 'Ordering a replacement probe', takeOffline: true });
  const res = (await call('PATCH', '/faults/' + autoFault.id, { status: 'RESOLVED', resolution: { note: 'Replaced probe cable' }, restoreEquipment: true, equipmentCondition: 'GOOD' })).fault;
  ok(res.status === 'RESOLVED' && res.resolution.note && res.remarks.length === 1, 'fault resolved with remark and resolution');
  ok((await call('GET', '/equipment')).equipment.find(e => e.id === scope.id).status === 'AVAILABLE', 'equipment restored to available');
  await logout();

  console.log('Penalty blocks booking');
  await login('member', D.student.id, 'Emmanuel', D.student.password);
  await throws(() => call('POST', '/bookings', { equipmentId: scope.id, date: nextWorkday(6), slotIds: ['S1'], purpose: 'Another scope practical' }), 403, 'penalised student cannot book');
  const note = (await call('GET', '/notifications'));
  ok(note.unread > 0 && note.notifications.some(n => n.title === 'Penalty applied'), 'student was notified of the penalty');
  // fault report by student
  const fr = (await call('POST', '/faults', { equipmentId: fl.id, description: 'HDMI port is loose on the board', severity: 'MEDIUM' })).fault;
  ok(fr.status === 'OPEN' && fr.reportedByName, 'student reports a fault');
  await throws(() => call('PATCH', '/faults/' + fr.id, { status: 'CLOSED' }), 403, 'student cannot manage faults');
  await logout();

  console.log('Recovery');
  const rq = await call('POST', '/auth/recover/request', { matric: '20240214077', firstName: 'Afolabi' });
  ok(!!rq.demoCode, 'recovery code issued for matching details');
  const rq2 = await call('POST', '/auth/recover/request', { matric: '20240214077', firstName: 'Nobody' });
  ok(rq2.ok && !rq2.demoCode && rq2.message === rq.message, 'same response for wrong details (no account hints)');
  await throws(() => call('POST', '/auth/recover/confirm', { matric: '20240214077', code: '000000', newPassword: 'Whatever123' }), 400, 'wrong code refused');
  await call('POST', '/auth/recover/confirm', { matric: '20240214077', code: rq.demoCode, newPassword: 'Recovered2026' });
  await login('member', '20240214077', 'Afolabi', 'Recovered2026');
  ok(true, 'member signs in with recovered password');
  await logout();

  console.log('Lockout');
  for (let i = 0; i < 5; i++) await login('member', '20240204358', 'Beatrice', 'nope' + i).catch(() => {});
  await throws(() => login('member', '20240204358', 'Beatrice', D.student.password), 429, 'five failures lock the account for a while');

  console.log('Stats');
  await call('POST', '/demo/reset');
  await login('super', D.super.id, '', D.super.password);
  const st = await call('GET', '/stats/overview');
  ok(st.counts.equipmentTotal === 12 && st.bookingsByDay.length === 7 && st.recent.length > 0, 'overview stats shape');
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
