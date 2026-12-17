/* Portal views, part 2: faults, reports, members, administrators, contributors, audit, settings, notifications, account. */
(function () {
  'use strict';
  var U = window.UI, P = window.Portal, esc = U.esc, icon = U.icon, $ = U.$, $$ = U.$$;

  function credentialModal(title, name, pw) {
    var m = U.openModal({
      title: title, hideFoot: true,
      body: '<p class="muted" style="margin-bottom:12px">Give this temporary password to <b>' + esc(name) + '</b>. They must choose their own password the first time they sign in. It is shown only once.</p>' +
        '<div class="credential" id="cred">' + esc(pw) + '</div><div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button type="button" class="btn btn-primary" id="copy-cred">' + icon('clipboard') + 'Copy password</button><button type="button" class="btn" data-close>Done</button></div><div style="height:14px"></div>'
    });
    $('#copy-cred', m.el).onclick = function () {
      var done = function () { U.toast('Password copied.'); };
      try { navigator.clipboard.writeText(pw).then(done, function () { selectText($('#cred', m.el)); }); } catch (e) { selectText($('#cred', m.el)); }
    };
    function selectText(el) { var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); U.toast('Press copy to copy the selected password.'); }
  }

  // ================================================================ FAULTS
  P.faultModal = async function (equipmentId) {
    var eqs = (await Api.get('/equipment')).equipment;
    var m = U.openModal({
      title: 'Report a fault', submitLabel: 'Submit report',
      body: '<div class="form-grid">' + U.field({ label: 'Equipment', name: 'equipmentId', type: 'select', value: equipmentId, full: true, options: eqs.map(function (e) { return { value: e.id, label: e.name + ' (' + e.tag + ')' }; }) }) +
        U.field({ label: 'What is wrong?', name: 'description', type: 'textarea', required: true, full: true, placeholder: 'Describe what you saw, and what you were doing when it happened.' }) +
        U.field({ label: 'How serious is it?', name: 'severity', type: 'select', value: 'MEDIUM', full: true, options: [{ value: 'LOW', label: 'Low: works, but something is off' }, { value: 'MEDIUM', label: 'Medium: partly works' }, { value: 'HIGH', label: 'High: does not work properly' }, { value: 'CRITICAL', label: 'Critical: unsafe or completely broken' }], hint: 'Critical faults take the equipment out of service straight away.' }) + '</div>',
      onSubmit: async function (v) { await Api.post('/faults', v); U.toast('Fault reported. The technologist has been told.'); if (P.S.view === 'faults') P.reload(); }
    });
    return m;
  };

  P.views.faults = async function (view, my) {
    var manage = P.has('faults.manage'), st = { status: '', q: '' };
    var list = (await Api.get('/faults')).faults;
    if (P.stale(my)) return;
    var open = list.filter(function (f) { return f.status === 'OPEN' || f.status === 'IN_REVIEW'; }).length;
    view.innerHTML = P.pageHead('Fault reports', manage ? 'Review reports, add remarks and record how each fault was resolved.' : 'Report damaged or faulty equipment and follow its progress.', '<button class="btn btn-primary" id="new-fault">' + icon('plus') + 'Report a fault</button>') +
      '<div class="stats">' + [['OPEN', 'alert', 'i-bad'], ['IN_REVIEW', 'wrench', 'i-warn'], ['RESOLVED', 'check-circle', 'i-ok'], ['CLOSED', 'check', '']].map(function (s) {
        return '<div class="card stat"><span class="ic ' + s[2] + '">' + icon(s[1]) + '</span><div><div class="v">' + list.filter(function (f) { return f.status === s[0]; }).length + '</div><div class="l">' + U.titleCase(s[0]) + '</div></div></div>'; }).join('') + '</div>' +
      '<div class="toolbar"><div class="search"><span aria-hidden="true">' + icon('search') + '</span><input class="input-bare" id="ft-q" type="search" placeholder="Search equipment or description" aria-label="Search faults"></div>' +
      '<select id="ft-status" aria-label="Status"><option value="">All statuses</option><option value="OPEN">Open</option><option value="IN_REVIEW">In review</option><option value="RESOLVED">Resolved</option><option value="CLOSED">Closed</option></select></div><section class="card" id="ft-table"></section>';
    function draw() {
      var q = st.q.toLowerCase(), rows = list.filter(function (f) { return (!st.status || f.status === st.status) && (!q || (f.equipment.name + ' ' + f.description + ' ' + f.ref + ' ' + f.reportedByName).toLowerCase().indexOf(q) >= 0); });
      $('#ft-table').innerHTML = U.table([
        { label: 'Fault', main: true, render: function (f) { return '<div class="name">' + esc(f.equipment.name) + ' <span class="tag-mono">' + esc(f.equipment.tag) + '</span></div><div class="sub">' + esc(f.description.length > 90 ? f.description.slice(0, 90) + '...' : f.description) + '</div>'; } },
        { label: 'Reported by', render: function (f) { return esc(f.reportedByName) + '<div class="sub">' + U.fmtDate(f.dateReported) + '</div>'; } },
        { label: 'Severity', render: function (f) { return U.badge(f.severity); } },
        { label: 'Status', render: function (f) { return U.badge(f.status) + (f.source === 'INSPECTION' ? '<div class="sub" style="margin-top:4px">From return inspection</div>' : ''); } },
        { label: '', actions: true, render: function (f) { return '<button class="btn btn-sm" data-ft="' + f.id + '">' + icon(manage ? 'edit' : 'eye') + (manage ? 'Manage' : 'Details') + '</button>'; } }
      ], rows, { empty: { title: list.length ? 'No faults match' : 'No fault reports', text: list.length ? 'Try a different search.' : 'Reports appear here when someone flags a problem.', icon: 'wrench' } });
    }
    draw();
    $('#new-fault').onclick = function () { P.faultModal(); };
    $('#ft-q').oninput = U.debounce(function (e) { st.q = e.target.value; draw(); }, 120);
    $('#ft-status').onchange = function (e) { st.status = e.target.value; draw(); };
    $('#ft-table').onclick = function (e) { var b = e.target.closest('[data-ft]'); if (b) faultDetail(list.find(function (f) { return f.id === b.dataset.ft; }), manage); };
  };

  function faultDetail(f, manage) {
    var remarks = f.remarks.length ? '<div class="activity">' + f.remarks.map(function (r) { return '<div class="a"><span class="ic">' + icon('clipboard') + '</span><div><b>' + esc(r.byName) + '</b><span>' + esc(r.text) + '</span><span>' + U.fmtDateTime(r.at) + '</span></div></div>'; }).join('') + '</div>' : '<p class="muted small">No technologist remarks yet.</p>';
    var info = P.kv([['Reference', '<span class="mono">' + esc(f.ref) + '</span>'], ['Equipment', esc(f.equipment.name) + ' <span class="tag-mono">' + esc(f.equipment.tag) + '</span>'], ['Fault', esc(f.description)], ['Severity', U.badge(f.severity)], ['Status', U.badge(f.status)],
      ['Reported by', esc(f.reportedByName) + (f.reportedByMatric ? ' <span class="mono muted">' + esc(f.reportedByMatric) + '</span>' : '')], ['Date reported', U.fmtDateTime(f.dateReported)]]);
    var res = f.resolution ? '<div class="divider"></div><h4 style="margin-bottom:8px;font-family:var(--font-display)">Resolution</h4>' + P.kv([['What was done', esc(f.resolution.note)], ['Resolved by', esc(f.resolution.byName)], ['Date', U.fmtDateTime(f.resolution.at)]]) : '';
    var form = manage && f.status !== 'CLOSED' ? '<div class="divider"></div><h4 style="margin-bottom:10px;font-family:var(--font-display)">Update this report</h4><div class="form-grid">' +
      U.field({ label: 'Status', name: 'status', type: 'select', value: f.status, options: [{ value: 'OPEN', label: 'Open' }, { value: 'IN_REVIEW', label: 'In review' }, { value: 'RESOLVED', label: 'Resolved' }, { value: 'CLOSED', label: 'Closed' }] }) +
      '<div class="field"><span class="lbl">Equipment</span><div style="display:grid;gap:8px" id="ft-eq-opts">' + U.checkField({ name: 'takeOffline', label: 'Take equipment out of service' }) + U.checkField({ name: 'restoreEquipment', label: 'Return equipment to service' }) + '</div></div>' +
      U.field({ label: 'Technologist remark', name: 'remark', type: 'textarea', full: true, placeholder: 'Add a note for the record.' }) +
      '<div id="res-box" style="display:contents" hidden>' + U.field({ label: 'How was it resolved?', name: 'resNote', type: 'textarea', full: true }) + U.field({ label: 'Equipment condition afterwards', name: 'eqCond', type: 'select', value: 'GOOD', options: [{ value: 'EXCELLENT', label: 'Excellent' }, { value: 'GOOD', label: 'Good' }, { value: 'FAIR', label: 'Fair' }, { value: 'POOR', label: 'Poor' }] }) + '</div></div>' : '';
    var m = U.openModal({
      title: f.ref + ' · ' + f.equipment.name, wide: true, submitLabel: 'Save update', cancelLabel: 'Close', hideFoot: !form,
      body: info + '<div class="divider"></div><h4 style="margin-bottom:8px;font-family:var(--font-display)">Technologist remarks</h4>' + remarks + res + form + '<div style="height:10px"></div>',
      onOpen: function (mm) {
        if (!form) return;
        var sel = mm.form.status, box = $('#res-box', mm.el);
        function sync() { box.hidden = sel.value !== 'RESOLVED'; box.style.display = sel.value === 'RESOLVED' ? 'contents' : 'none'; }
        sel.onchange = sync; sync();
      },
      onSubmit: async function (v) {
        var body = { remark: v.remark };
        if (v.status !== f.status) { body.status = v.status; body.takeOffline = v.takeOffline; if (v.status === 'RESOLVED') { body.resolution = { note: v.resNote }; body.restoreEquipment = v.restoreEquipment || true; body.equipmentCondition = v.eqCond; } }
        if (!body.remark && !body.status) throw new Error('Change the status or add a remark first.');
        await Api.patch('/faults/' + f.id, body); U.toast('Fault report updated.'); P.reload();
      }
    });
    if (!form) return m;
  }

  // ================================================================ REPORTS
  P.views.reports = async function (view, my) {
    var s = await Api.get('/stats/overview'), res = await Promise.all([Api.get('/equipment'), Api.get('/laboratories')]);
    if (P.stale(my)) return;
    var c = s.counts, eqs = res[0].equipment;
    var byStatus = ['AVAILABLE', 'UNAVAILABLE', 'UNDER_REPAIR', 'RETIRED'].map(function (k) { return { label: U.titleCase(k), value: eqs.filter(function (e) { return e.status === k; }).length, color: { AVAILABLE: 'var(--ok)', UNAVAILABLE: 'var(--warn)', UNDER_REPAIR: 'var(--bad)', RETIRED: 'var(--muted)' }[k] }; });
    var days = s.bookingsByDay.map(function (d) { return { label: U.fmtDate(d.date).slice(0, 3), value: d.count, today: d.date === U.isoToday(), tip: U.fmtDate(d.date) + ': ' + d.count + ' bookings' }; });
    var stat = s.statusBreakdown.map(function (x) { return { label: x.status === 'RETURN_PENDING' ? 'Awaiting inspection' : U.titleCase(x.status), value: x.count, color: U.STATUS_VAR[x.status] || 'var(--muted)' }; });
    var lab = s.labs.map(function (l) { return { label: l.name, value: l.bookings }; });
    view.innerHTML = P.pageHead('Laboratory activity', 'How equipment is being used, and where problems are showing up.') +
      '<div class="stats">' + [['calendar', '', c.total, 'Total bookings'], ['clock', 'i-warn', c.pending, 'Pending'], ['box', 'i-info', c.out, 'Out of the lab'], ['alert', c.overdue ? 'i-bad' : 'i-ok', c.overdue, 'Overdue'], ['wrench', c.openFaults ? 'i-bad' : 'i-ok', c.openFaults, 'Open faults']].map(function (t) { return '<div class="card stat"><span class="ic ' + t[1] + '">' + icon(t[0]) + '</span><div><div class="v">' + t[2] + '</div><div class="l">' + t[3] + '</div></div></div>'; }).join('') + '</div>' +
      '<div class="grid grid-main">' + P.card('Bookings per day, last 7 days', U.barChart(days, { label: 'Bookings per day' })) + P.card('Booking status', U.stackBar(stat, { label: 'Bookings by status' })) + '</div>' +
      '<div class="grid grid-3">' + P.card('Most booked equipment', U.meters(s.utilisation.map(function (x) { return { label: x.name, value: x.count }; }), 'bookings')) +
      P.card('Hours booked', U.meters(s.utilisation.slice().sort(function (a, b) { return b.hours - a.hours; }).map(function (x) { return { label: x.name, value: x.hours }; }), 'h')) +
      P.card('Bookings by laboratory', U.meters(lab, 'bookings')) + '</div>' +
      '<div class="grid grid-2">' + P.card('Equipment availability', U.stackBar(byStatus, { label: 'Equipment by status' })) + P.card('Fault reports', U.stackBar(s.faultsByStatus.map(function (x) { return { label: U.titleCase(x.status), value: x.count, color: U.STATUS_VAR[x.status] }; }), { label: 'Fault reports by status', emptyText: 'No fault reports yet.' })) + '</div>';
  };

  // ================================================================ MEMBERS
  function allowedRoles() {
    var r = P.role(), out = [];
    if (r === 'SUPER_ADMIN') out = ['STUDENT', 'TECHNOLOGIST', 'LECTURER', 'ADMIN'];
    else { if (P.has('members.manage')) out.push('STUDENT', 'TECHNOLOGIST'); if (P.has('admins.manage')) out.push('ADMIN'); }
    return out;
  }
  function permChecks(selected, locked) {
    return '<div class="perm-grid">' + P.S.catalog.map(function (p) {
      var can = P.role() === 'SUPER_ADMIN' || (P.has(p.key) && p.key !== 'admins.manage');
      return '<div class="perm"><label class="check"><input type="checkbox" name="perms" data-multi value="' + p.key + '"' + ((selected || []).indexOf(p.key) >= 0 ? ' checked' : '') + (can && !locked ? '' : ' disabled') + '><span>' + esc(p.label) + '</span></label><small>' + esc(p.description) + (can ? '' : ' (you cannot grant this)') + '</small></div>';
    }).join('') + '</div>';
  }

  P.views.members = async function (view, my) {
    await P.settings();
    var users = (await Api.get('/users')).users;
    if (P.stale(my)) return;
    var me = P.S.user, st = { q: '', role: '' }, manage = P.has('members.manage') || P.has('admins.manage');
    view.innerHTML = P.pageHead('Members', 'Everyone registered to use the portal. Registration is manual, and new members can sign in straight away.', manage ? '<button class="btn btn-primary" id="add-user">' + icon('plus') + 'Register member</button>' : '') +
      '<div class="toolbar"><div class="search"><span aria-hidden="true">' + icon('search') + '</span><input class="input-bare" id="mb-q" type="search" placeholder="Search by name or matric number" aria-label="Search members"></div>' +
      '<select id="mb-role" aria-label="Role"><option value="">All roles</option>' + ['SUPER_ADMIN', 'LECTURER', 'ADMIN', 'TECHNOLOGIST', 'STUDENT'].map(function (r) { return '<option value="' + r + '">' + U.roleLabel(r) + '</option>'; }).join('') + '</select></div><section class="card" id="mb-table"></section>';
    function canEdit(t) {
      if (t.role === 'SUPER_ADMIN') return t.id === me.id;
      if (me.role === 'SUPER_ADMIN') return true;
      if (t.role === 'LECTURER') return false;
      return t.role === 'ADMIN' ? P.has('admins.manage') : P.has('members.manage');
    }
    function draw() {
      var q = st.q.toLowerCase(), rows = users.filter(function (u) { return (!st.role || u.role === st.role) && (!q || (u.fullName + ' ' + u.matric).toLowerCase().indexOf(q) >= 0); });
      $('#mb-table').innerHTML = U.table([
        { label: 'Member', main: true, render: function (u) { return '<div style="display:flex;gap:11px;align-items:center"><div class="avatar" style="width:38px;height:38px;font-size:13px">' + esc(U.initials(u.fullName)) + '</div><div><div class="name">' + esc(u.fullName) + (u.id === me.id ? ' <span class="muted small">(you)</span>' : '') + '</div><div class="sub mono">' + esc(u.matric) + '</div></div></div>'; } },
        { label: 'Role', render: function (u) { return '<span class="badge ' + (u.role === 'SUPER_ADMIN' ? 'b-amber' : u.role === 'STUDENT' ? '' : 'b-info') + '">' + (u.role === 'SUPER_ADMIN' ? icon('shield') : '') + U.roleLabel(u.role) + '</span>'; } },
        { label: 'Status', render: function (u) { return (u.active ? U.badge('ACTIVE') : U.badge('INACTIVE')) + (u.suspendedUntil ? ' ' + U.badge('SUSPENDED', 'Booking suspended') : '') + (u.mustChangePassword ? '<div class="sub" style="margin-top:4px">Has not set own password yet</div>' : ''); } },
        { label: 'On team page', render: function (u) { return u.showOnTeam ? 'Yes' : '<span class="muted">No</span>'; } },
        { label: '', actions: true, render: function (u) {
          if (u.protected && u.id !== me.id) return '<span class="badge b-amber" data-tip="The Super Admin account is protected">' + icon('lock') + 'Protected</span>';
          if (!canEdit(u)) return '<span class="muted small">View only</span>';
          var a = '<button class="btn btn-sm" data-edit="' + u.id + '">' + icon('edit') + 'Edit</button>';
          if (!u.protected) {
            a += '<button class="btn btn-sm" data-reset="' + u.id + '" data-tip="Issue a new temporary password">' + icon('key') + 'Reset</button>';
            a += '<button class="btn btn-sm ' + (u.active ? 'btn-danger' : 'btn-ok') + '" data-toggle="' + u.id + '">' + (u.active ? 'Deactivate' : 'Activate') + '</button>';
            if (me.role === 'SUPER_ADMIN') a += '<button class="btn btn-sm btn-ghost btn-icon" data-del="' + u.id + '" aria-label="Remove ' + esc(u.fullName) + '" data-tip="Remove">' + icon('trash') + '</button>';
          }
          return a; } }
      ], rows, { empty: { title: 'No members match', text: 'Try a different search.', icon: 'users' } });
    }
    draw();
    $('#mb-q').oninput = U.debounce(function (e) { st.q = e.target.value; draw(); }, 120);
    $('#mb-role').onchange = function (e) { st.role = e.target.value; draw(); };
    async function refresh() { users = (await Api.get('/users')).users; draw(); }
    var add = $('#add-user'); if (add) add.onclick = function () { userModal(null, refresh); };
    $('#mb-table').onclick = async function (e) {
      var b = e.target.closest('button[data-edit],button[data-reset],button[data-toggle],button[data-del]'); if (!b) return;
      var key = Object.keys(b.dataset)[0], u = users.find(function (x) { return x.id === b.dataset[key]; });
      if (key === 'edit') return userModal(u, refresh);
      if (key === 'reset') { if (await U.confirmDialog({ title: 'Reset password?', message: 'Issue a new temporary password for <b>' + esc(u.fullName) + '</b>? Their old password stops working.', confirmLabel: 'Reset password' })) { var r = await P.run(null, function () { return Api.post('/users/' + u.id + '/reset-password'); }); if (r) credentialModal('Password reset', u.fullName, r.tempPassword); } return; }
      if (key === 'toggle') {
        var next = !u.active;
        if (await U.confirmDialog({ title: next ? 'Activate account?' : 'Deactivate account?', message: next ? '<b>' + esc(u.fullName) + '</b> will be able to sign in again.' : '<b>' + esc(u.fullName) + '</b> will no longer be able to sign in. Their history is kept.', confirmLabel: next ? 'Activate' : 'Deactivate', danger: !next })) {
          var r2 = await P.run(null, function () { return Api.patch('/users/' + u.id, { active: next }); }, next ? 'Account activated.' : 'Account deactivated.'); if (r2) refresh();
        } return;
      }
      if (key === 'del') { if (await U.confirmDialog({ title: 'Remove member?', message: 'Permanently remove <b>' + esc(u.fullName) + '</b> (' + esc(u.matric) + ')? Booking history stays, but they can no longer sign in. Deactivate instead if you may need them back.', confirmLabel: 'Remove member', danger: true })) { var r3 = await P.run(null, function () { return Api.del('/users/' + u.id); }, 'Member removed.'); if (r3) refresh(); } }
    };
  };

  function userModal(u, done) {
    var isNew = !u, roles = allowedRoles(), isSuper = P.role() === 'SUPER_ADMIN';
    var roleOpts = (isNew ? roles : (u.protected ? ['SUPER_ADMIN'] : roles.indexOf(u.role) >= 0 || isSuper ? roles : [u.role])).map(function (r) { return { value: r, label: U.roleLabel(r) }; });
    if (!isNew && roleOpts.every(function (o) { return o.value !== u.role; })) roleOpts.push({ value: u.role, label: U.roleLabel(u.role) });
    var showPerms = function (r) { return r === 'ADMIN'; };
    var body = '<div class="form-grid">' + U.field({ label: 'Full name', name: 'fullName', value: u && u.fullName, required: true, full: true, hint: 'Use the name exactly as on the matric record.' }) +
      U.field({ label: 'Matric or staff number', name: 'matric', value: u && u.matric, required: true, attrs: (u && !isSuper ? ' disabled' : '') + (u && u.protected ? ' disabled' : '') }) +
      U.field({ label: 'First name for sign in', name: 'firstName', value: u && u.firstName, hint: 'Leave blank to use the second name.' }) +
      U.field({ label: 'Role', name: 'role', type: 'select', value: u ? u.role : roleOpts[0].value, options: roleOpts, attrs: u && u.protected ? ' disabled' : '' }) +
      U.field({ label: 'Email (optional)', name: 'email', type: 'email', value: u && u.email }) +
      '<div class="field full">' + U.checkField({ name: 'showOnTeam', checked: u ? u.showOnTeam : false, label: '<b>Show on the public Group 12 team page.</b> The list updates immediately.' }) + '</div>' +
      '<div class="field full" id="perm-box" hidden><span class="lbl">Permissions</span>' + (P.S.catalog ? permChecks(u && u.permissions) : '') + '<span class="hint">Administrators sign in on the administration page and only get what you tick here.</span></div></div>';
    var m = U.openModal({
      title: isNew ? 'Register member' : 'Edit ' + u.fullName, wide: true, body: body, submitLabel: isNew ? 'Register member' : 'Save changes',
      onOpen: function (mm) { var sel = mm.form.role, box = $('#perm-box', mm.el); function sync() { box.hidden = !showPerms(sel.value) && !(u && u.role === 'LECTURER' && isSuper); } sel.onchange = sync; sync(); },
      onSubmit: async function (v) {
        var payload = { fullName: v.fullName, firstName: v.firstName, email: v.email, showOnTeam: v.showOnTeam };
        if (isNew || !m.form.matric.disabled) payload.matric = v.matric;
        if (!m.form.role.disabled) payload.role = v.role;
        if (v.perms && (v.role === 'ADMIN' || (u && u.role === 'LECTURER'))) payload.permissions = v.perms;
        if (isNew) { var r = await Api.post('/users', payload); U.toast('Member registered. They can sign in now.'); done(); credentialModal('Member registered', r.user.fullName, r.tempPassword); return true; }
        await Api.patch('/users/' + u.id, payload);
        if (payload.permissions && (u.role === 'ADMIN' || u.role === 'LECTURER') && (isSuper || P.has('admins.manage'))) await Api.put('/users/' + u.id + '/permissions', { permissions: payload.permissions });
        U.toast('Member updated.'); done();
      }
    });
  }

  // ================================================================ ADMINISTRATORS
  P.views.admins = async function (view, my) {
    await P.settings();
    var users = (await Api.get('/users')).users.filter(function (u) { return u.role === 'LECTURER' || u.role === 'ADMIN' || u.role === 'SUPER_ADMIN'; });
    if (P.stale(my)) return;
    var isSuper = P.role() === 'SUPER_ADMIN', me = P.S.user;
    view.innerHTML = P.pageHead('Administrators', 'Lecturers and administrators sign in at the administration page. Each one only gets the permissions ticked for them.', '<button class="btn btn-primary" id="add-admin">' + icon('plus') + 'Create administrator</button>') +
      '<div class="banner info">' + icon('shield') + '<span>The Super Admin keeps ultimate control. ' + (isSuper ? 'You can edit every permission.' : 'You can only grant permissions you hold yourself, and only to administrators.') + '</span></div><div class="grid grid-2" id="ad-list"></div>';
    function draw() {
      $('#ad-list').innerHTML = users.map(function (u) {
        var perms = u.role === 'SUPER_ADMIN' ? 'All permissions' : u.permissions.length ? u.permissions.map(function (k) { var p = P.S.catalog.find(function (c) { return c.key === k; }); return '<span class="badge b-info" style="margin:0 6px 6px 0">' + esc(p ? p.label : k) + '</span>'; }).join('') : '<span class="muted small">No permissions yet</span>';
        var editable = isSuper ? u.role !== 'SUPER_ADMIN' : (u.role === 'ADMIN' && P.has('admins.manage'));
        return '<article class="card card-pad"><div style="display:flex;gap:12px;align-items:center;margin-bottom:12px"><div class="avatar">' + esc(U.initials(u.fullName)) + '</div><div style="min-width:0;flex:1"><b style="font-family:var(--font-display);font-size:17px">' + esc(u.fullName) + '</b><div class="small muted"><span class="mono">' + esc(u.matric) + '</span> · ' + U.roleLabel(u.role) + '</div></div>' + (u.active ? U.badge('ACTIVE') : U.badge('INACTIVE')) + '</div>' +
          '<div>' + (u.role === 'SUPER_ADMIN' ? '<span class="badge b-amber">' + icon('shield') + 'All permissions · protected</span>' : perms) + '</div>' +
          (editable ? '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm" data-perm="' + u.id + '">' + icon('sliders') + 'Edit permissions</button><button class="btn btn-sm ' + (u.active ? 'btn-danger' : 'btn-ok') + '" data-act="' + u.id + '">' + (u.active ? 'Deactivate' : 'Activate') + '</button></div>' : '') + '</article>';
      }).join('');
    }
    draw();
    async function refresh() { users = (await Api.get('/users')).users.filter(function (u) { return u.role === 'LECTURER' || u.role === 'ADMIN' || u.role === 'SUPER_ADMIN'; }); draw(); }
    $('#add-admin').onclick = function () {
      var m = U.openModal({ title: 'Create administrator', wide: true, submitLabel: 'Create administrator',
        body: '<div class="form-grid">' + U.field({ label: 'Full name', name: 'fullName', required: true, full: true }) + U.field({ label: 'Matric or staff number', name: 'matric', required: true }) + U.field({ label: 'First name for sign in', name: 'firstName' }) +
          (isSuper ? U.field({ label: 'Role', name: 'role', type: 'select', value: 'ADMIN', options: [{ value: 'ADMIN', label: 'Administrator' }, { value: 'LECTURER', label: 'Lecturer' }] }) : '<input type="hidden" name="role" value="ADMIN">') +
          '<div class="field full"><span class="lbl">Permissions</span>' + permChecks([]) + '</div></div>',
        onSubmit: async function (v) { var r = await Api.post('/users', { fullName: v.fullName, matric: v.matric, firstName: v.firstName, role: v.role, permissions: v.perms || [] }); U.toast('Administrator created.'); refresh(); credentialModal('Administrator created', r.user.fullName, r.tempPassword); return true; } });
    };
    $('#ad-list').onclick = async function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.perm) {
        var u = users.find(function (x) { return x.id === b.dataset.perm; });
        U.openModal({ title: 'Permissions for ' + u.fullName, wide: true, submitLabel: 'Save permissions', body: permChecks(u.permissions), onSubmit: async function (v) { await Api.put('/users/' + u.id + '/permissions', { permissions: v.perms || [] }); U.toast('Permissions saved.'); refresh(); } });
      }
      if (b.dataset.act) { var t = users.find(function (x) { return x.id === b.dataset.act; }); var r = await P.run(b, function () { return Api.patch('/users/' + t.id, { active: !t.active }); }, t.active ? 'Account deactivated.' : 'Account activated.'); if (r) refresh(); }
    };
  };

  // ================================================================ CONTRIBUTORS (REMOVED)
  // Contribution and payment features were removed from this application by design.
  P.views.contributors = async function (view, my) {
    view.innerHTML = P.pageHead('Contributors', 'This feature has been removed.') +
      '<div class="banner info">' + icon('info') + '<span>Contribution and payment tracking are not part of this laboratory equipment booking system. Official Group 12 team members appear on the public landing page.</span></div>';
  };

  // ================================================================ AUDIT
  P.views.audit = async function (view, my) {
    var q = '';
    view.innerHTML = P.pageHead('Audit log', 'Every important action, with who did it and when.') + '<div class="toolbar"><div class="search"><span aria-hidden="true">' + icon('search') + '</span><input class="input-bare" id="au-q" type="search" placeholder="Search actions, people or details" aria-label="Search audit log"></div><button class="btn" id="au-ref">' + icon('refresh') + 'Refresh</button></div><section class="card" id="au-table"></section>';
    async function load() {
      var r = await Api.get('/audit?limit=200&q=' + encodeURIComponent(q)); if (P.stale(my)) return;
      $('#au-table').innerHTML = U.table([
        { label: 'When', render: function (a) { return '<span class="num">' + U.fmtDateTime(a.at) + '</span>'; } },
        { label: 'Who', main: true, render: function (a) { return '<div class="name">' + esc(a.actorName) + '</div>'; } },
        { label: 'Action', render: function (a) { return '<span class="tag-mono">' + esc(a.action) + '</span>'; } },
        { label: 'Details', render: function (a) { return esc(a.detail); } }
      ], r.entries, { empty: { title: 'No matching activity', text: 'Try a different search.', icon: 'file' } });
    }
    await load();
    $('#au-q').oninput = U.debounce(function (e) { q = e.target.value; load(); }, 200);
    $('#au-ref').onclick = load;
  };

  // ================================================================ SETTINGS
  P.views.settings = async function (view, my) {
    P.S.settings = null; var S = await P.settings(), users = (await Api.get('/users')).users.filter(function (u) { return u.role === 'LECTURER'; });
    if (P.stale(my)) return;
    var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    view.innerHTML = P.pageHead('Settings', 'Booking rules and penalties. Changes apply to new bookings straight away.') +
      '<form id="set-form" class="grid" novalidate><div class="grid grid-2">' +
      P.card('Booking limits', '<div class="form-grid">' + U.field({ label: 'Active bookings per person', name: 'maxActiveBookings', type: 'number', value: S.maxActiveBookings, attrs: ' min="1" max="20"' }) + U.field({ label: 'Slots per booking', name: 'maxSlotsPerBooking', type: 'number', value: S.maxSlotsPerBooking, attrs: ' min="1" max="8"' }) +
        U.field({ label: 'Days ahead', name: 'maxAdvanceDays', type: 'number', value: S.maxAdvanceDays, attrs: ' min="1" max="90"', hint: 'How far ahead people can book.' }) + U.field({ label: 'Return grace (minutes)', name: 'graceMinutes', type: 'number', value: S.graceMinutes, attrs: ' min="0" max="600"', hint: 'After this the booking counts as overdue.' }) + '</div>') +
      P.card('Penalties', '<div class="form-grid">' + U.field({ label: 'Damaged or incomplete return (days suspended)', name: 'damagePenaltyDays', type: 'number', value: S.damagePenaltyDays, attrs: ' min="0" max="365"' }) + U.field({ label: 'Unreturned equipment (days suspended)', name: 'overduePenaltyDays', type: 'number', value: S.overduePenaltyDays, attrs: ' min="0" max="365"' }) +
        '<div class="field full">' + U.checkField({ name: 'strictCollectionDate', checked: S.strictCollectionDate, label: '<b>Only allow collection on the booking date.</b>' }) + '</div></div>') + '</div>' +
      '<div class="grid grid-2">' + P.card('Laboratory days and time slots', '<div class="field"><span class="lbl">Open days</span><div class="chips" id="days">' + DAYS.map(function (d, i) { return '<button type="button" class="chip" data-day="' + i + '" aria-pressed="' + (S.labDays.indexOf(i) >= 0) + '">' + d + '</button>'; }).join('') + '</div></div><div class="divider"></div><div class="field"><span class="lbl">Time slots</span><div id="slots-ed" style="display:grid;gap:8px"></div><button type="button" class="btn btn-sm" id="add-slot" style="margin-top:8px;width:fit-content">' + icon('plus') + 'Add slot</button></div>') +
      P.card('Project', '<div class="form-grid">' + U.field({ label: 'Project name', name: 'projectName', value: S.projectName, full: true }) + U.field({ label: 'Lecturer in charge', name: 'lecturerInChargeId', type: 'select', value: S.lecturerInChargeId, full: true, options: users.map(function (u) { return { value: u.id, label: u.fullName }; }), hint: 'Shown on the public landing page.' }) + '</div>') + '</div>' +
      '<div><button class="btn btn-primary btn-lg" type="submit" id="set-save">Save settings</button></div></form>';
    var slots = S.timeSlots.map(function (s) { return { id: s.id, start: s.start, end: s.end }; }), days = S.labDays.slice();
    function drawSlots() {
      $('#slots-ed').innerHTML = slots.map(function (s, i) { return '<div style="display:flex;gap:8px;align-items:center"><input class="input-bare" type="time" value="' + s.start + '" data-s="' + i + '" data-k="start" aria-label="Slot ' + (i + 1) + ' start" style="min-height:40px;width:100%"><span class="muted">to</span><input class="input-bare" type="time" value="' + s.end + '" data-s="' + i + '" data-k="end" aria-label="Slot ' + (i + 1) + ' end" style="min-height:40px;width:100%"><button type="button" class="btn btn-ghost btn-icon" data-rm="' + i + '" aria-label="Remove slot">' + icon('trash') + '</button></div>'; }).join('');
    }
    drawSlots();
    $('#slots-ed').oninput = function (e) { var i = e.target.dataset.s; if (i !== undefined) slots[+i][e.target.dataset.k] = e.target.value; };
    $('#slots-ed').onclick = function (e) { var b = e.target.closest('[data-rm]'); if (b) { slots.splice(+b.dataset.rm, 1); drawSlots(); } };
    $('#add-slot').onclick = function () { var l = slots[slots.length - 1], st = l ? l.end : '08:00', h = +st.slice(0, 2) + 2; slots.push({ id: 'S' + (slots.length + 1) + '-' + Date.now().toString(36), start: st, end: (h < 10 ? '0' : '') + Math.min(h, 23) + ':' + st.slice(3) }); drawSlots(); };
    $('#days').onclick = function (e) { var b = e.target.closest('[data-day]'); if (!b) return; var d = +b.dataset.day, i = days.indexOf(d); if (i >= 0) days.splice(i, 1); else days.push(d); b.setAttribute('aria-pressed', i < 0); };
    $('#set-form').onsubmit = async function (e) {
      e.preventDefault(); var v = U.formValues(e.target); v.timeSlots = slots; v.labDays = days;
      var r = await P.run($('#set-save'), function () { return Api.put('/settings', v); }, 'Settings saved.'); if (r) P.S.settings = null;
    };
  };

  // ================================================================ NOTIFICATIONS
  P.views.notifications = async function (view, my) {
    var r = await Api.get('/notifications'); if (P.stale(my)) return;
    view.innerHTML = P.pageHead('Notifications', r.unread ? r.unread + ' unread' : 'You are all caught up.', r.unread ? '<button class="btn" id="mark-all">' + icon('check') + 'Mark all read</button>' : '') +
      '<section class="card" style="padding:6px">' + (r.notifications.length ? r.notifications.map(function (n) {
        return '<div class="notif ' + (n.read ? '' : 'unread') + '" data-nid="' + n.id + '" data-link="' + esc(n.link) + '"><span class="ic" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--neutral-soft);flex:none">' + icon('bell') + '</span><div style="flex:1;min-width:0"><b>' + esc(n.title) + '</b><span>' + esc(n.message) + '</span><time>' + U.ago(n.createdAt) + '</time></div></div>'; }).join('') : U.empty('Nothing yet', 'Updates about your bookings and faults will show up here.', 'bell')) + '</section>';
    var ma = $('#mark-all'); if (ma) ma.onclick = async function () { await Api.post('/notifications/read', {}); P.refreshBadges(); P.reload(); };
    view.onclick = async function (e) { var n = e.target.closest('[data-nid]'); if (!n) return; await Api.post('/notifications/read', { ids: [n.dataset.nid] }).catch(function () {}); P.refreshBadges(); if (n.dataset.link) P.go(n.dataset.link); else P.reload(); };
  };

  // ================================================================ ACCOUNT
  P.views.account = async function (view) {
    var u = (await Api.get('/auth/me')).user; P.S.user = u;
    view.innerHTML = P.pageHead('Account', 'Your details and password.') + '<div class="grid grid-2">' +
      P.card('Your details', '<div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><div class="avatar" style="width:60px;height:60px;font-size:20px">' + esc(U.initials(u.fullName)) + '</div><div><b style="font-family:var(--font-display);font-size:19px">' + esc(u.fullName) + '</b><div class="muted">' + U.roleLabel(u.role) + '</div></div></div>' + P.kv([['Matric or staff number', '<span class="mono">' + esc(u.matric) + '</span>'], ['Sign-in first name', esc(u.firstName)], ['Email', esc(u.email) || '<span class="muted">Not set</span>'], ['Member since', U.fmtDate(u.createdAt)], ['Permissions', u.role === 'STUDENT' ? '' : u.effectivePermissions.length + ' granted']])) +
      P.card('Change password', '<form id="pw" class="form-grid" novalidate><div class="form-error full" id="pw-e" hidden></div>' + U.pwField({ label: 'Current password', name: 'currentPassword', full: true }) + U.pwField({ label: 'New password', name: 'newPassword', autocomplete: 'new-password', full: true, hint: 'At least 8 characters with letters and a number.' }) + U.pwField({ label: 'Confirm new password', name: 'confirm', autocomplete: 'new-password', full: true }) + '<div class="full"><button class="btn btn-primary" type="submit">Update password</button></div></form>') + '</div>';
    $('#pw').onsubmit = async function (e) {
      e.preventDefault(); var v = U.formValues(e.target), box = $('#pw-e'); box.hidden = true;
      if (v.newPassword !== v.confirm) { box.hidden = false; box.innerHTML = icon('alert') + '<span>The two new passwords do not match.</span>'; return; }
      var r = await P.run(null, function () { return Api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword }); }, 'Password updated.');
      if (r) e.target.reset();
    };
  };
})();
