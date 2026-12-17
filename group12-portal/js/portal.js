/* Portal shell (navigation, topbar, notifications) and the views: overview, equipment, bookings. */
(function () {
  'use strict';
  var U = window.UI, esc = U.esc, icon = U.icon, $ = U.$, $$ = U.$$;
  var P = { views: {}, S: { user: null, portal: null, key: '', settings: null, catalog: null, timer: null, token: 0 } };
  window.Portal = P;

  P.has = function (p) { return (P.S.user.effectivePermissions || []).indexOf(p) >= 0; };
  P.role = function () { return P.S.user.role; };
  P.canBook = function () { return P.role() === 'STUDENT' || P.role() === 'LECTURER'; };
  P.monitors = function () { return P.has('bookings.view') || P.has('bookings.decide'); };
  P.settings = async function () {
    if (!P.S.settings) { var r = await Api.get('/settings'); P.S.settings = r.settings; P.S.catalog = r.permissionCatalog; }
    return P.S.settings;
  };
  P.run = async function (btn, fn, okMsg) {
    if (btn) btn.disabled = true;
    try { var r = await fn(); if (okMsg) U.toast(okMsg); return r === undefined ? {} : r; }
    catch (e) { U.toast(e.message || 'Something went wrong.', 'error'); return null; }
    finally { if (btn && btn.isConnected) btn.disabled = false; }
  };
  P.reload = function () { return P.render(P.S.view, true); };
  P.go = function (view) { window.App.go(window.App.homeFor(P.role()) + '/' + view); };
  P.card = function (title, body, extra, cls) {
    return '<section class="card ' + (cls || '') + '"><div class="card-head"><h3>' + title + '</h3>' + (extra || '') + '</div><div class="card-body">' + body + '</div></section>';
  };
  P.kv = function (pairs) {
    return '<dl class="kv">' + pairs.filter(function (p) { return p && p[1] !== '' && p[1] != null; }).map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>'; }).join('') + '</dl>';
  };
  P.pageHead = function (title, sub, actions) {
    return '<div class="page-head"><div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (actions ? '<div class="toolbar">' + actions + '</div>' : '') + '</div>';
  };

  // ---------------------------------------------------------------- navigation
  function navFor(u) {
    var has = P.has, items = [], role = u.role;
    function add(key, label, ic, group) { items.push({ key: key, label: label, icon: ic, group: group }); }
    add('overview', 'Overview', 'dash');
    if (role === 'STUDENT') {
      add('equipment', 'Equipment & booking', 'box'); add('bookings', 'My bookings', 'calendar'); add('faults', 'Fault reports', 'alert');
    } else if (role === 'TECHNOLOGIST') {
      add('bookings', 'Booking requests', 'calendar'); add('equipment', 'Equipment', 'box'); add('faults', 'Fault reports', 'wrench'); add('reports', 'Laboratory activity', 'chart');
    } else {
      add('equipment', P.canBook() ? 'Equipment & booking' : 'Equipment', 'box');
      if (P.canBook() || P.monitors()) add('bookings', P.monitors() ? 'Bookings' : 'My bookings', 'calendar');
      add('faults', 'Fault reports', 'alert');
      if (has('reports.view')) add('reports', 'Reports', 'chart');
      if (has('members.view') || has('members.manage') || has('admins.manage')) add('members', 'Members', 'users', 'Administration');
      if (role === 'SUPER_ADMIN' || has('admins.manage')) add('admins', 'Administrators', 'shield', 'Administration');
      if (has('audit.view')) add('audit', 'Audit log', 'file', 'Administration');
      if (role === 'SUPER_ADMIN') add('settings', 'Settings', 'sliders', 'Administration');
    }
    add('notifications', 'Notifications', 'bell', 'You');
    add('account', 'Account', 'user', 'You');
    return items;
  }

  function buildShell() {
    var S = P.S, u = S.user, nav = navFor(u), base = window.App.homeFor(u.role), html = '', last = '';
    nav.forEach(function (n) {
      if (n.group && n.group !== last) { html += '<div class="nav-label">' + n.group + '</div>'; last = n.group; }
      html += '<a href="' + window.App.href(base + '/' + n.key) + '" data-nav="' + base + '/' + n.key + '" data-key="' + n.key + '">' + icon(n.icon) + '<span>' + n.label + '</span><span class="count" data-count="' + n.key + '" hidden></span></a>';
    });
    window.App.root.innerHTML =
      '<div class="shell"><aside class="side" id="side"><a class="brand" href="' + window.App.href('/') + '" data-nav="/"><span class="mark">' + icon('flask') + '</span><span><b>Group 12</b><small>' + (u.role === 'SUPER_ADMIN' ? 'Super Admin' : u.role === 'TECHNOLOGIST' ? 'Laboratory' : u.role === 'STUDENT' ? 'Booking portal' : 'Administration') + '</small></span></a>' +
      '<nav class="nav" aria-label="Main">' + html + '</nav>' +
      '<div class="side-user"><div class="avatar">' + esc(U.initials(u.fullName)) + '</div><div style="min-width:0;flex:1"><b>' + esc(u.fullName) + '</b><small>' + U.roleLabel(u.role) + '</small></div>' +
      '<button class="btn btn-ghost btn-icon" type="button" id="signout" aria-label="Sign out" data-tip="Sign out">' + icon('logout') + '</button></div></aside>' +
      '<div class="scrim" id="scrim"></div>' +
      '<div class="main"><header class="top"><div class="in"><button class="btn btn-ghost btn-icon menu-btn" type="button" id="menu" aria-label="Open menu" aria-expanded="false">' + icon('menu') + '</button><h1 id="page-title"></h1>' +
      U.Theme.button() + '<div class="bell"><button class="btn btn-ghost btn-icon" type="button" id="bell" aria-label="Notifications" aria-expanded="false">' + icon('bell') + '</button><span class="dot" id="bell-dot" hidden>0</span></div></div></header>' +
      '<main class="view" id="view"></main></div></div>';
    var side = $('#side'), scrim = $('#scrim');
    function drawer(open) { side.classList.toggle('open', open); scrim.classList.toggle('show', open); $('#menu').setAttribute('aria-expanded', open); }
    $('#menu').onclick = function () { drawer(!side.classList.contains('open')); };
    scrim.onclick = function () { drawer(false); };
    side.addEventListener('click', function (e) { if (e.target.closest('.nav a')) drawer(false); });
    $('#signout').onclick = function () { clearInterval(P.S.timer); window.App.logout(); };
    $('#bell').onclick = toggleNotifs;
    document.addEventListener('keydown', function esc2(e) { if (!$('#side')) { document.removeEventListener('keydown', esc2); return; } if (e.key === 'Escape') { drawer(false); var np = $('#notif-panel'); if (np) np.remove(); } });
    clearInterval(S.timer); S.timer = setInterval(refreshBadges, 30000); refreshBadges();
  }

  async function refreshBadges() {
    if (!$('#bell-dot')) { clearInterval(P.S.timer); return; }
    try {
      var n = await Api.get('/notifications'), d = $('#bell-dot');
      d.hidden = !n.unread; d.textContent = n.unread > 99 ? '99+' : n.unread;
      if (P.has('bookings.decide')) {
        var st = await Api.get('/stats/overview'), c = $('[data-count="bookings"]'), total = st.counts.pending + st.counts.awaitingInspection;
        if (c) { c.hidden = !total; c.textContent = total; }
      }
      var cn = $('[data-count="notifications"]'); if (cn) { cn.hidden = !n.unread; cn.textContent = n.unread; }
    } catch (e) { /* ignore polling errors */ }
  }
  P.refreshBadges = refreshBadges;

  async function toggleNotifs() {
    var ex = $('#notif-panel'); if (ex) { ex.remove(); $('#bell').setAttribute('aria-expanded', 'false'); return; }
    var p = document.createElement('div'); p.className = 'card notif-panel'; p.id = 'notif-panel'; p.innerHTML = '<div class="empty" style="padding:24px">Loading...</div>'; document.body.appendChild(p);
    $('#bell').setAttribute('aria-expanded', 'true');
    setTimeout(function () { document.addEventListener('click', function off(e) { if (!p.isConnected) { document.removeEventListener('click', off); return; } if (!e.target.closest('#notif-panel') && !e.target.closest('#bell')) { p.remove(); document.removeEventListener('click', off); var b = $('#bell'); if (b) b.setAttribute('aria-expanded', 'false'); } }); }, 0);
    try {
      var r = await Api.get('/notifications'), list = r.notifications.slice(0, 7);
      p.innerHTML = '<div class="row-between" style="padding:10px 12px"><b style="font-family:var(--font-display)">Notifications</b>' + (r.unread ? '<button class="btn btn-ghost btn-sm" id="np-read">Mark all read</button>' : '') + '</div>' +
        (list.length ? list.map(function (n) { return '<div class="notif ' + (n.read ? '' : 'unread') + '" data-nid="' + n.id + '" data-link="' + esc(n.link) + '"><div><b>' + esc(n.title) + '</b><span>' + esc(n.message) + '</span><time>' + U.ago(n.createdAt) + '</time></div></div>'; }).join('') : U.empty('You are all caught up', 'New notifications appear here.', 'bell')) +
        '<div style="padding:8px"><a class="btn btn-block btn-sm" href="#" data-nav="' + window.App.homeFor(P.role()) + '/notifications">See all notifications</a></div>';
      var rb = $('#np-read', p); if (rb) rb.onclick = async function () { await Api.post('/notifications/read', {}); p.remove(); refreshBadges(); };
      p.onclick = async function (e) {
        var n = e.target.closest('[data-nid]'); if (n) { await Api.post('/notifications/read', { ids: [n.dataset.nid] }).catch(function () {}); p.remove(); refreshBadges(); if (n.dataset.link) P.go(n.dataset.link); }
        else if (e.target.closest('[data-nav]')) p.remove();
      };
    } catch (e) { p.innerHTML = U.empty('Could not load', e.message, 'alert'); }
  }

  P.mount = function (user, portal, viewKey) {
    var S = P.S, key = user.id + '|' + portal;
    S.user = user;
    if (S.key !== key || !$('.shell')) { S.key = key; S.portal = portal; S.settings = null; buildShell(); }
    var nav = navFor(user), item = nav.find(function (n) { return n.key === viewKey; });
    if (!item) return window.App.go(window.App.homeFor(user.role) + '/overview', { replace: true });
    $$('.nav a').forEach(function (a) { if (a.dataset.key === viewKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#page-title').textContent = item.label; window.App.title(item.label);
    P.render(viewKey, false);
  };
  P.render = async function (key, keepScroll) {
    var S = P.S, view = $('#view'), my = ++S.token, v = P.views[key];
    S.view = key;
    if (!view || !v) return;
    if (!keepScroll || !view.children.length) view.innerHTML = U.skeleton(3);
    try { await v(view, my); } catch (e) {
      if (my !== S.token || !view.isConnected) return;
      if (e && e.status === 401) return;
      view.innerHTML = '<div class="card card-pad">' + U.empty('Something went wrong', e.message || 'Try again in a moment.', 'alert') + '<div style="text-align:center"><button class="btn" id="retry">Try again</button></div></div>';
      var rt = $('#retry'); if (rt) rt.onclick = function () { P.render(key, false); };
    }
  };
  P.stale = function (my) { return my !== P.S.token; };

  // ================================================================ OVERVIEW
  function greeting() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function tile(ic, cls, value, label) { return '<div class="card stat"><span class="ic ' + (cls || '') + '">' + icon(ic) + '</span><div><div class="v">' + value + '</div><div class="l">' + label + '</div></div></div>'; }

  P.views.overview = async function (view, my) {
    var u = P.S.user, s = await Api.get('/stats/overview'), c = s.counts, role = u.role, mine = s.scope === 'mine';
    var bookings = P.canBook() ? (await Api.get('/bookings')).bookings : [];
    if (P.stale(my)) return;
    var today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    var sub = role === 'STUDENT' ? 'Here is where your equipment requests stand.' : role === 'TECHNOLOGIST' ? 'Requests and returns that need you today.' : role === 'SUPER_ADMIN' ? 'You have full control of the portal.' : 'A summary of laboratory activity within your permissions.';
    var banners = '';
    if (s.suspendedUntil) banners += '<div class="banner bad">' + icon('alert') + '<span><b>Booking suspended until ' + U.fmtDate(s.suspendedUntil) + '.</b> This is a penalty for equipment that was returned damaged or late. You can still report faults and view your history.</span></div>';
    if (mine && c.overdue) banners += '<div class="banner warn">' + icon('clock') + '<span><b>You have equipment that is overdue.</b> Return it to the laboratory as soon as possible to avoid further penalties.</span></div>';

    var tiles = '';
    if (role === 'STUDENT' || (mine && role === 'LECTURER')) {
      tiles = tile('clock', 'i-warn', c.pending, 'Waiting for approval') + tile('check-circle', 'i-info', c.approved, 'Approved, ready to collect') + tile('box', '', c.out, 'Currently with you') + tile('alert', c.openFaults ? 'i-bad' : 'i-ok', c.openFaults, 'Open fault reports');
    } else if (role === 'TECHNOLOGIST') {
      tiles = tile('clock', 'i-warn', c.pending, 'Awaiting your decision') + tile('check-circle', 'i-info', c.approved, 'Ready for collection') + tile('box', '', c.out, 'Out of the lab now') + tile('undo', 'i-warn', c.awaitingInspection, 'Awaiting inspection') +
        tile('alert', c.overdue ? 'i-bad' : 'i-ok', c.overdue, 'Overdue returns') + tile('wrench', c.openFaults ? 'i-bad' : 'i-ok', c.openFaults, 'Open faults');
    } else {
      tiles = tile('box', 'i-ok', c.equipmentAvailable + ' / ' + c.equipmentTotal, 'Equipment available') + tile('calendar', '', c.today, 'Bookings today') + tile('clock', 'i-warn', c.pending, 'Pending requests') + tile('undo', 'i-info', c.out + c.awaitingInspection, 'Out or awaiting return') +
        tile('alert', c.overdue ? 'i-bad' : 'i-ok', c.overdue, 'Overdue') + tile('wrench', c.openFaults ? 'i-bad' : 'i-ok', c.openFaults, 'Open faults');
      if (role === 'SUPER_ADMIN') tiles += tile('users', '', c.users, 'Registered users');
    }

    var actions = '';
    if (P.canBook()) actions += '<button class="btn btn-primary" data-go="equipment">' + icon('plus') + 'Book equipment</button>';
    if (P.has('bookings.decide')) actions += '<button class="btn btn-primary" data-go="bookings">' + icon('check-circle') + 'Review requests</button>';
    actions += '<button class="btn" data-go="faults">' + icon('alert') + 'Report a fault</button>';

    var days = s.bookingsByDay.map(function (d) { var dt = new Date(d.date + 'T00:00:00'); return { label: U.fmtDate(d.date).slice(0, 3), value: d.count, today: d.date === U.isoToday(), tip: U.fmtDate(d.date) + ': ' + d.count + (d.count === 1 ? ' booking' : ' bookings') }; });
    var statusItems = s.statusBreakdown.map(function (x) { return { label: U.titleCase(x.status === 'RETURN_PENDING' ? 'Awaiting inspection' : x.status), value: x.count, color: U.STATUS_VAR[x.status] || 'var(--muted)' }; });
    var faultItems = s.faultsByStatus.map(function (x) { return { label: U.titleCase(x.status), value: x.count, color: U.STATUS_VAR[x.status] || 'var(--muted)' }; });

    var upcoming = '';
    if (P.canBook()) {
      var up = bookings.filter(function (b) { return ['PENDING', 'APPROVED', 'COLLECTED', 'RETURN_PENDING'].indexOf(b.status) >= 0; }).sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); }).slice(0, 4);
      upcoming = P.card('Your active bookings', up.length ? '<div class="activity">' + up.map(function (b) {
        return '<div class="a"><span class="ic">' + icon('calendar') + '</span><div style="flex:1;min-width:0"><b>' + esc(b.equipment.name) + '</b><span>' + U.fmtDate(b.date) + ', ' + b.start + ' to ' + b.end + '</span></div>' + U.badge(b.overdue ? 'OVERDUE' : b.status) + '</div>';
      }).join('') + '</div>' : U.empty('No active bookings', 'Pick equipment and a time slot to make your first request.', 'calendar'), '<button class="btn btn-sm" data-go="bookings">View all</button>');
    }

    var recent = '';
    if (s.recent && s.recent.length) {
      recent = P.card('Recent activity', '<div class="activity">' + s.recent.map(function (a) {
        return '<div class="a"><span class="ic">' + icon('activity') + '</span><div style="min-width:0"><b>' + esc(U.titleCase(a.action)) + '</b><span>' + esc(a.detail || '') + '</span><span>' + esc(a.actorName) + ' · ' + U.ago(a.at) + '</span></div></div>';
      }).join('') + '</div>', P.has('audit.view') ? '<button class="btn btn-sm" data-go="audit">View log</button>' : '');
    }

    view.innerHTML = '<div class="page-head"><div><h2>' + greeting() + ', ' + esc(U.titleCase(u.firstName)) + '.</h2><p>' + today + '. ' + sub + '</p></div><div class="toolbar">' + actions + '</div></div>' +
      banners + '<div class="stats">' + tiles + '</div>' +
      '<div class="grid grid-main">' + P.card(mine ? 'Your bookings, last 7 days' : 'Bookings by day, last 7 days', U.barChart(days, { label: 'Bookings per day for the last 7 days' })) +
      P.card(mine ? 'Where your requests stand' : 'Booking status', U.stackBar(statusItems, { label: 'Bookings by status', emptyText: 'Bookings will appear here once equipment is requested.' })) + '</div>' +
      '<div class="grid grid-2">' + (upcoming || P.card('Most booked equipment', U.meters(s.utilisation.map(function (x) { return { label: x.name, value: x.count }; }), 'bookings'))) +
      (recent || P.card('Most booked equipment', U.meters(s.utilisation.map(function (x) { return { label: x.name, value: x.count }; }), 'bookings'))) + '</div>' +
      (P.monitors() || faultItems.length ? '<div class="grid grid-2">' + (P.canBook() && !P.monitors() ? '' : P.card('Most booked equipment', U.meters(s.utilisation.map(function (x) { return { label: x.name, value: x.count }; }), 'bookings'))) +
        P.card('Fault reports', U.stackBar(faultItems, { label: 'Fault reports by status', emptyText: 'No fault reports yet.' })) + '</div>' : '');
    view.onclick = function (e) { var g = e.target.closest('[data-go]'); if (g) P.go(g.dataset.go); };
  };

  // ================================================================ EQUIPMENT
  var CATS = ['Test & Measurement', 'Embedded', 'Networking', 'Workshop', 'General'];
  function slotRules(S) { return 'Up to ' + S.maxSlotsPerBooking + ' consecutive slots, ' + S.maxAdvanceDays + ' days ahead.'; }

  P.views.equipment = async function (view, my) {
    var res = await Promise.all([Api.get('/equipment'), Api.get('/laboratories'), P.settings()]);
    if (P.stale(my)) return;
    var eqs = res[0].equipment, labs = res[1].laboratories, S = res[2], manage = P.has('equipment.manage'), canBook = P.canBook(), role = P.role();
    var labName = function (id) { var l = labs.find(function (x) { return x.id === id; }); return l ? l.name : ''; };
    var f = { q: '', lab: '', cat: '', status: '' };
    var cats = Array.from(new Set(eqs.map(function (e) { return e.category; }))).sort();

    view.innerHTML = P.pageHead(canBook ? 'Equipment and booking' : 'Equipment', canBook ? 'Find what you need, check availability and request a time slot.' : 'Equipment held by the laboratory and its current condition.',
      (manage ? '<button class="btn" id="labs-btn">' + icon('flask') + 'Laboratories</button><button class="btn btn-primary" id="add-eq">' + icon('plus') + 'Add equipment</button>' : '')) +
      '<div class="toolbar"><div class="search"><span aria-hidden="true">' + icon('search') + '</span><input class="input-bare" id="eq-q" type="search" placeholder="Search by name, tag or category" aria-label="Search equipment"></div>' +
      '<select id="eq-lab" aria-label="Laboratory"><option value="">All laboratories</option>' + labs.map(function (l) { return '<option value="' + l.id + '">' + esc(l.name) + '</option>'; }).join('') + '</select>' +
      '<select id="eq-cat" aria-label="Category"><option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="eq-status" aria-label="Availability"><option value="">Any status</option><option value="AVAILABLE">Available</option><option value="UNAVAILABLE">Unavailable</option><option value="UNDER_REPAIR">Under repair</option><option value="RETIRED">Retired</option></select></div>' +
      '<div class="eq-grid" id="eq-grid"></div>';

    function draw() {
      var q = f.q.toLowerCase(), list = eqs.filter(function (e) {
        return (!q || (e.name + ' ' + e.tag + ' ' + e.category + ' ' + e.description).toLowerCase().indexOf(q) >= 0) && (!f.lab || e.labId === f.lab) && (!f.cat || e.category === f.cat) && (!f.status || e.status === f.status);
      });
      $('#eq-grid').innerHTML = list.length ? list.map(function (e) {
        var open = e.status === 'AVAILABLE', blocked = (e.restriction === 'LECTURER_ONLY' && role !== 'LECTURER');
        var act = '';
        if (canBook) act += open && !blocked ? '<button class="btn btn-primary btn-sm" data-book="' + e.id + '">' + icon('calendar') + 'Check and book</button>' : '<button class="btn btn-sm" disabled>' + (blocked ? 'Lecturers only' : 'Not bookable') + '</button>';
        act += '<button class="btn btn-sm" data-fault="' + e.id + '">' + icon('alert') + 'Report fault</button>';
        if (manage) act += '<button class="btn btn-sm" data-edit="' + e.id + '">' + icon('edit') + 'Edit</button>';
        return '<article class="card eq"><div class="eq-top"><span class="eq-ic">' + icon(U.catIcon(e.category)) + '</span><div style="min-width:0"><h3>' + esc(e.name) + '</h3><div class="small muted"><span class="mono">' + esc(e.tag) + '</span> · ' + esc(labName(e.labId)) + (e.bench ? ', ' + esc(e.bench) : '') + '</div></div></div>' +
          '<div class="eq-meta">' + U.badge(e.status) + U.badge(e.condition, 'Condition: ' + U.titleCase(e.condition)) + (e.restriction === 'SUPERVISED' ? '<span class="badge b-amber">' + icon('shield') + 'Supervised</span>' : '') + (e.restriction === 'LECTURER_ONLY' ? '<span class="badge b-amber">' + icon('lock') + 'Lecturers only</span>' : '') + '</div>' +
          '<p>' + esc(e.description || 'No description yet.') + '</p><div class="eq-foot">' + act + '</div></article>';
      }).join('') : '<div style="grid-column:1/-1">' + U.empty('No equipment matches', 'Try a different search or clear the filters.', 'search') + '</div>';
    }
    draw();
    $('#eq-q').oninput = U.debounce(function (e) { f.q = e.target.value; draw(); }, 120);
    ['lab', 'cat', 'status'].forEach(function (k) { $('#eq-' + k).onchange = function (e) { f[k] = e.target.value; draw(); }; });
    $('#eq-grid').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.book) bookModal(eqs.find(function (x) { return x.id === b.dataset.book; }), labName, S);
      if (b.dataset.fault) P.faultModal(b.dataset.fault);
      if (b.dataset.edit) equipmentModal(eqs.find(function (x) { return x.id === b.dataset.edit; }), labs);
    };
    var ab = $('#add-eq'); if (ab) ab.onclick = function () { equipmentModal(null, labs); };
    var lb = $('#labs-btn'); if (lb) lb.onclick = function () { labsModal(labs); };
  };

  function equipmentModal(e, labs) {
    var isNew = !e; e = e || { status: 'AVAILABLE', condition: 'GOOD', restriction: 'NONE', category: 'General' };
    var body = '<div class="form-grid">' + U.field({ label: 'Name', name: 'name', value: e.name, required: true, full: true }) +
      U.field({ label: 'Category', name: 'category', value: e.category, attrs: ' list="cat-list"', hint: 'Pick one or type a new category.' }) + '<datalist id="cat-list">' + CATS.map(function (c) { return '<option value="' + c + '">'; }).join('') + '</datalist>' +
      U.field({ label: 'Laboratory', name: 'labId', type: 'select', value: e.labId, options: labs.map(function (l) { return { value: l.id, label: l.name }; }) }) +
      U.field({ label: 'Bench or shelf', name: 'bench', value: e.bench }) + U.field({ label: 'Serial or model', name: 'serial', value: e.serial }) +
      U.field({ label: 'Availability', name: 'status', type: 'select', value: e.status, options: [{ value: 'AVAILABLE', label: 'Available' }, { value: 'UNAVAILABLE', label: 'Unavailable' }, { value: 'UNDER_REPAIR', label: 'Under repair' }, { value: 'RETIRED', label: 'Retired' }] }) +
      U.field({ label: 'Condition', name: 'condition', type: 'select', value: e.condition, options: [{ value: 'EXCELLENT', label: 'Excellent' }, { value: 'GOOD', label: 'Good' }, { value: 'FAIR', label: 'Fair' }, { value: 'POOR', label: 'Poor' }, { value: 'DAMAGED', label: 'Damaged' }] }) +
      U.field({ label: 'Who can book it', name: 'restriction', type: 'select', value: e.restriction, options: [{ value: 'NONE', label: 'Students and lecturers' }, { value: 'SUPERVISED', label: 'Students, under supervision' }, { value: 'LECTURER_ONLY', label: 'Lecturers only' }] }) +
      U.field({ label: 'Description', name: 'description', type: 'textarea', value: e.description, full: true }) + '</div>' +
      (isNew ? '' : '<div class="divider"></div><button type="button" class="btn btn-danger btn-sm" id="del-eq">' + icon('trash') + 'Delete equipment</button><p class="small muted" style="margin-top:6px">Equipment with booking history cannot be deleted. Mark it as retired instead.</p>');
    var m = U.openModal({
      title: isNew ? 'Add equipment' : 'Edit ' + e.name, body: body, submitLabel: isNew ? 'Add equipment' : 'Save changes', wide: true,
      onSubmit: async function (v) { await (isNew ? Api.post('/equipment', v) : Api.patch('/equipment/' + e.id, v)); U.toast(isNew ? 'Equipment added.' : 'Equipment updated.'); P.reload(); }
    });
    var d = $('#del-eq', m.el); if (d) d.onclick = async function () {
      if (await U.confirmDialog({ title: 'Delete equipment?', message: 'Delete <b>' + esc(e.name) + '</b>? This cannot be undone.', confirmLabel: 'Delete', danger: true })) {
        var r = await P.run(null, function () { return Api.del('/equipment/' + e.id); }, 'Equipment deleted.'); if (r) { m.close(); P.reload(); }
      }
    };
  }

  function labsModal(labs) {
    var body = '<div id="lab-list">' + labs.map(function (l) { return '<div class="row-between" style="padding:10px 0;border-bottom:1px solid var(--line);align-items:center"><div><b>' + esc(l.name) + '</b> <span class="tag-mono">' + esc(l.code) + '</span><div class="small muted">' + esc(l.location) + '</div></div><button type="button" class="btn btn-sm" data-edit-lab="' + l.id + '">' + icon('edit') + 'Edit</button></div>'; }).join('') + '</div>' +
      '<p style="margin:16px 0 8px;font-weight:700">Add a laboratory</p><div class="form-grid">' + U.field({ label: 'Name', name: 'name', required: true }) + U.field({ label: 'Code', name: 'code', hint: 'Short code such as HEL.' }) + U.field({ label: 'Location', name: 'location', full: true }) + '</div>';
    var m = U.openModal({ title: 'Laboratories', body: body, submitLabel: 'Add laboratory', cancelLabel: 'Close', onSubmit: async function (v) { await Api.post('/laboratories', v); U.toast('Laboratory added.'); P.reload(); } });
    m.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-edit-lab]'); if (!b) return; var l = labs.find(function (x) { return x.id === b.dataset.editLab; });
      m.close();
      U.openModal({ title: 'Edit ' + l.name, body: '<div class="form-grid">' + U.field({ label: 'Name', name: 'name', value: l.name, required: true }) + U.field({ label: 'Code', name: 'code', value: l.code }) + U.field({ label: 'Location', name: 'location', value: l.location, full: true }) + U.field({ label: 'Technologist in charge', name: 'inCharge', value: l.inCharge, full: true }) + '</div>',
        onSubmit: async function (v) { await Api.patch('/laboratories/' + l.id, v); U.toast('Laboratory updated.'); P.reload(); } });
    });
  }

  // ---------------------------------------------------------------- booking modal
  function firstOpenDay(S) { for (var i = 0; i < 10; i++) { var d = U.isoPlus(i), wd = new Date(d + 'T00:00:00').getDay(); if (S.labDays.indexOf(wd) >= 0) return d; } return U.isoToday(); }

  function bookModal(eq, labName, S) {
    var sel = [], slots = [], supervised = eq.restriction === 'SUPERVISED' && P.role() === 'STUDENT';
    var body = '<div style="display:flex;gap:12px;align-items:center;margin-bottom:14px"><span class="eq-ic">' + icon(U.catIcon(eq.category)) + '</span><div><b style="font-family:var(--font-display);font-size:17px">' + esc(eq.name) + '</b><div class="small muted"><span class="mono">' + esc(eq.tag) + '</span> · ' + esc(labName(eq.labId)) + '</div></div></div>' +
      '<div class="form-grid">' + U.field({ label: 'Date', name: 'date', type: 'date', value: firstOpenDay(S), required: true, attrs: ' min="' + U.isoToday() + '" max="' + U.isoPlus(S.maxAdvanceDays) + '"', hint: slotRules(S) }) + '<div class="field"><span class="lbl">Legend</span><div class="chips small"><span class="badge b-ok">' + icon('check') + 'Free</span><span class="badge b-warn">' + icon('clock') + 'Requested</span><span class="badge">' + icon('x') + 'Taken</span></div></div>' +
      '<div class="field full"><span class="lbl" id="slot-lbl">Time slot</span><div class="slots" id="slot-box" aria-labelledby="slot-lbl"></div><span class="hint" id="slot-hint"></span></div>' +
      (supervised ? U.field({ label: 'Supervisor', name: 'supervisor', required: true, full: true, hint: 'The lecturer or technologist who will supervise you with this equipment.' }) : '') +
      U.field({ label: 'What will you use it for?', name: 'purpose', type: 'textarea', required: true, full: true, placeholder: 'e.g. SEN 311 practical on signal measurement' }) + '</div>';
    var m = U.openModal({
      title: 'Book equipment', body: body, submitLabel: 'Submit request', wide: true,
      onSubmit: async function (v, api) {
        if (!sel.length) { api.error('Choose a time slot first.'); return false; }
        await Api.post('/bookings', { equipmentId: eq.id, date: v.date, slotIds: sel.map(function (i) { return slots[i].id; }), purpose: v.purpose, supervisor: v.supervisor });
        U.toast('Request sent. The technologist will review it.'); P.go('bookings'); return true;
      }
    });
    var box = $('#slot-box', m.el), dateEl = m.form.date, hint = $('#slot-hint', m.el);
    function paint() {
      box.innerHTML = slots.map(function (s, i) {
        var dis = s.state !== 'free', on = sel.indexOf(i) >= 0, sub = s.state === 'free' ? 'Free' : s.state === 'pending' ? 'Requested' : s.state === 'past' ? 'Started' : 'Taken';
        return '<button type="button" class="slot ' + (s.state === 'pending' ? 's-pending' : '') + '" data-i="' + i + '" aria-pressed="' + on + '"' + (dis ? ' disabled' : '') + '>' + s.start + ' to ' + s.end + '<small>' + (s.mine ? 'Yours' : sub) + '</small></button>';
      }).join('');
      hint.textContent = sel.length ? 'Selected: ' + slots[sel[0]].start + ' to ' + slots[sel[sel.length - 1]].end : '';
    }
    async function load() {
      sel = []; box.innerHTML = '<div class="skel" style="height:64px;grid-column:1/-1"></div>'; m.error('');
      try {
        var a = await Api.get('/equipment/' + eq.id + '/availability?date=' + dateEl.value); slots = a.slots;
        if (!a.open) box.innerHTML = '<div class="banner warn" style="grid-column:1/-1">' + icon('calendar') + '<span>The laboratory is closed on this day. Pick a weekday.</span></div>'; else paint();
      } catch (e) { box.innerHTML = '<div class="banner bad" style="grid-column:1/-1">' + icon('alert') + '<span>' + esc(e.message) + '</span></div>'; }
    }
    dateEl.onchange = load;
    box.onclick = function (e) {
      var b = e.target.closest('.slot'); if (!b || b.disabled) return; var i = +b.dataset.i, at = sel.indexOf(i);
      if (at >= 0) { if (i === sel[0] || i === sel[sel.length - 1]) sel.splice(at, 1); else sel = [i]; }
      else if (sel.length && sel.length < S.maxSlotsPerBooking && (i === sel[sel.length - 1] + 1 || i === sel[0] - 1)) { sel.push(i); sel.sort(function (x, y) { return x - y; }); }
      else sel = [i];
      paint();
    };
    load();
  }

  // ================================================================ BOOKINGS
  var STEPS = ['Requested', 'Approved', 'Collected', 'Returned'];
  function progress(b) {
    var idx = { PENDING: 0, APPROVED: 1, COLLECTED: 2, RETURN_PENDING: 3, RETURNED: 4 }[b.status], stop = b.status === 'REJECTED' || b.status === 'CANCELLED', html = '';
    STEPS.forEach(function (s, i) {
      var cls = stop ? (i === 0 ? 'done' : i === 1 ? 'stop' : '') : i < idx ? 'done' : i === idx ? 'now' : '';
      var label = stop && i === 1 ? (b.status === 'REJECTED' ? 'Rejected' : 'Cancelled') : (i === 3 && b.status === 'RETURN_PENDING' ? 'Inspection' : s);
      html += '<div class="p ' + cls + '"><i></i>' + label + '</div>' + (i < 3 ? '<div class="bar ' + (!stop && i < idx ? 'done' : '') + '"></div>' : '');
    });
    return '<div class="progress" role="img" aria-label="Booking progress">' + html + '</div>';
  }
  function bookingStatus(b) {
    var out = U.badge(b.status);
    if (b.overdue) out += ' ' + U.badge('OVERDUE');
    return out;
  }

  P.views.bookings = async function (view, my) {
    var canMine = P.canBook(), canAll = P.monitors(), decide = P.has('bookings.decide');
    var st = { tab: canAll && !canMine ? 'all' : (canAll && decide ? 'all' : 'mine'), status: '', q: '' };
    var S = await P.settings(), data = null;
    var u = P.S.user;

    async function fetchData() { data = (await Api.get('/bookings?scope=' + st.tab)).bookings; }
    async function build() {
      view.innerHTML = P.pageHead(st.tab === 'all' ? 'All bookings' : 'My bookings', st.tab === 'all' ? 'Requests, collections and returns across the laboratory.' : 'Track each request from approval to return.', canMine ? '<button class="btn btn-primary" data-go="equipment">' + icon('plus') + 'New booking</button>' : '') +
        (canMine && canAll ? '<div class="tabs" role="tablist"><button role="tab" data-tab="mine" aria-selected="' + (st.tab === 'mine') + '">My bookings</button><button role="tab" data-tab="all" aria-selected="' + (st.tab === 'all') + '">All bookings</button></div>' : '') +
        '<div class="toolbar"><div class="search"><span aria-hidden="true">' + icon('search') + '</span><input class="input-bare" id="bk-q" type="search" placeholder="Search by reference, equipment or person" aria-label="Search bookings" value="' + esc(st.q) + '"></div>' +
        '<select id="bk-status" aria-label="Status"><option value="">All statuses</option>' + [['PENDING', 'Pending'], ['APPROVED', 'Approved'], ['COLLECTED', 'Collected'], ['RETURN_PENDING', 'Awaiting inspection'], ['RETURNED', 'Returned'], ['REJECTED', 'Rejected'], ['CANCELLED', 'Cancelled']].map(function (o) { return '<option value="' + o[0] + '"' + (st.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
        '<section class="card" id="bk-table"></section>';
      draw();
      $('#bk-q').oninput = U.debounce(function (e) { st.q = e.target.value; draw(); }, 120);
      $('#bk-status').onchange = function (e) { st.status = e.target.value; draw(); };
    }
    function actions(b) {
      var a = '', own = b.userId === u.id || b.user.id === u.id;
      a += '<button class="btn btn-sm" data-view="' + b.id + '">' + icon('eye') + 'Details</button>';
      if (b.status === 'PENDING' && decide) a += '<button class="btn btn-sm btn-ok" data-approve="' + b.id + '">' + icon('check') + 'Approve</button><button class="btn btn-sm btn-danger" data-reject="' + b.id + '">' + icon('x') + 'Reject</button>';
      if (b.status === 'APPROVED' && (decide || (own && b.selfService))) a += '<button class="btn btn-sm btn-primary" data-collect="' + b.id + '">' + icon('box') + 'Record collection</button>';
      if (b.status === 'COLLECTED' && decide) a += '<button class="btn btn-sm btn-primary" data-inspect="' + b.id + '">' + icon('undo') + 'Return and inspect</button>';
      else if (b.status === 'COLLECTED' && own && b.selfService) a += '<button class="btn btn-sm btn-primary" data-return="' + b.id + '">' + icon('undo') + 'Record return</button>';
      if (b.status === 'RETURN_PENDING' && decide) a += '<button class="btn btn-sm btn-primary" data-inspect="' + b.id + '">' + icon('clipboard') + 'Inspect return</button>';
      if ((b.status === 'PENDING' || b.status === 'APPROVED') && (own || decide)) a += '<button class="btn btn-sm btn-ghost" data-cancel="' + b.id + '">Cancel</button>';
      return a;
    }
    function draw() {
      var q = st.q.toLowerCase(), list = data.filter(function (b) { return (!st.status || b.status === st.status) && (!q || (b.ref + ' ' + b.equipment.name + ' ' + b.equipment.tag + ' ' + b.user.fullName + ' ' + b.user.matric).toLowerCase().indexOf(q) >= 0); });
      if (st.tab === 'all' && !st.status && decide) list.sort(function (a, b) { var w = { PENDING: 0, RETURN_PENDING: 1, COLLECTED: 2, APPROVED: 3 }; var x = w[a.status] === undefined ? 9 : w[a.status], y = w[b.status] === undefined ? 9 : w[b.status]; return x - y; });
      var cols = [
        { label: 'Booking', main: true, render: function (b) { return '<div class="name">' + esc(b.equipment.name) + '</div><div class="sub"><span class="mono">' + esc(b.ref) + '</span> · <span class="mono">' + esc(b.equipment.tag) + '</span></div>'; } }
      ];
      if (st.tab === 'all') cols.push({ label: 'Requested by', render: function (b) { return '<div class="name">' + esc(b.user.fullName) + '</div><div class="sub mono">' + esc(b.user.matric) + '</div>'; } });
      cols.push({ label: 'When', render: function (b) { return U.fmtDate(b.date) + '<div class="sub">' + b.start + ' to ' + b.end + '</div>'; } });
      cols.push({ label: 'Status', render: function (b) { return bookingStatus(b) + (b.status === 'REJECTED' && b.decisionNote ? '<div class="sub" style="margin-top:4px">' + esc(b.decisionNote) + '</div>' : '') + (b.penalty ? '<div class="sub" style="margin-top:4px">Penalty until ' + U.fmtDate(b.penalty.until, false) + '</div>' : ''); } });
      cols.push({ label: '', actions: true, render: actions });
      $('#bk-table').innerHTML = U.table(cols, list, { empty: { title: data.length ? 'No bookings match' : 'No bookings yet', text: data.length ? 'Try a different search or status.' : (canMine ? 'Find equipment and request a time slot.' : 'Requests will appear here as people book equipment.'), icon: 'calendar' } });
    }
    await fetchData(); if (P.stale(my)) return; await build();

    view.onclick = async function (e) {
      var t = e.target.closest('[data-tab]'); if (t) { st.tab = t.dataset.tab; st.status = ''; await fetchData(); return build(); }
      var g = e.target.closest('[data-go]'); if (g) return P.go(g.dataset.go);
      var b = e.target.closest('button[data-view],button[data-approve],button[data-reject],button[data-collect],button[data-return],button[data-inspect],button[data-cancel]'); if (!b) return;
      var key = Object.keys(b.dataset)[0], bk = data.find(function (x) { return x.id === b.dataset[key]; });
      async function after() { await fetchData(); draw(); P.refreshBadges(); }
      if (key === 'view') return detailModal(bk);
      if (key === 'approve') return U.openModal({ title: 'Approve ' + bk.ref, submitLabel: 'Approve request',
        body: '<p class="muted" style="margin-bottom:12px">' + esc(bk.user.fullName) + ' requested ' + esc(bk.equipment.name) + ' on ' + U.fmtDate(bk.date) + ', ' + bk.start + ' to ' + bk.end + '.</p><div class="form-grid">' +
          '<div class="field full">' + U.checkField({ name: 'selfService', label: '<b>Allow self-service.</b> The requester may record collection and return themselves.' }) + '</div>' + U.field({ label: 'Note to requester (optional)', name: 'note', type: 'textarea', full: true }) + '</div>',
        onSubmit: async function (v) { await Api.post('/bookings/' + bk.id + '/approve', v); U.toast('Booking approved.'); await after(); } });
      if (key === 'reject') return U.openModal({ title: 'Reject ' + bk.ref, submitLabel: 'Reject request', danger: true,
        body: '<p class="muted" style="margin-bottom:12px">Tell ' + esc(bk.user.fullName) + ' why the request cannot go ahead.</p><div class="form-grid">' + U.field({ label: 'Reason', name: 'reason', type: 'textarea', required: true, full: true }) + '</div>',
        onSubmit: async function (v) { await Api.post('/bookings/' + bk.id + '/reject', v); U.toast('Booking rejected.'); await after(); } });
      if (key === 'collect') { if (await U.confirmDialog({ title: 'Record collection?', message: 'Confirm that <b>' + esc(bk.user.fullName) + '</b> is collecting <b>' + esc(bk.equipment.name) + '</b> now.', confirmLabel: 'Record collection' })) { var r = await P.run(null, function () { return Api.post('/bookings/' + bk.id + '/collect'); }, 'Collection recorded.'); if (r) await after(); } return; }
      if (key === 'return') { if (await U.confirmDialog({ title: 'Record return?', message: 'You are returning <b>' + esc(bk.equipment.name) + '</b>. The technologist will inspect it.', confirmLabel: 'Record return' })) { var r2 = await P.run(null, function () { return Api.post('/bookings/' + bk.id + '/return'); }, 'Return recorded. Waiting for inspection.'); if (r2) await after(); } return; }
      if (key === 'cancel') { if (await U.confirmDialog({ title: 'Cancel booking?', message: 'Cancel <b>' + esc(bk.ref) + '</b> for ' + esc(bk.equipment.name) + '? The slot becomes free for others.', confirmLabel: 'Cancel booking', cancelLabel: 'Keep it', danger: true })) { var r3 = await P.run(null, function () { return Api.post('/bookings/' + bk.id + '/cancel'); }, 'Booking cancelled.'); if (r3) await after(); } return; }
      if (key === 'inspect') return inspectModal(bk, S, after);
    };
  };

  function inspectModal(bk, S, after) {
    U.openModal({ title: 'Inspect ' + bk.equipment.name, submitLabel: 'Record return',
      body: '<p class="muted" style="margin-bottom:12px">Returned by ' + esc(bk.user.fullName) + ' (' + esc(bk.ref) + '). Check the item and its accessories before you record the result.</p><div class="form-grid">' +
        U.field({ label: 'Condition on return', name: 'condition', type: 'select', value: 'GOOD', full: true, options: [{ value: 'GOOD', label: 'Good, returned complete' }, { value: 'DAMAGED', label: 'Damaged' }, { value: 'MISSING_PARTS', label: 'Missing parts' }] }) +
        U.field({ label: 'Remarks', name: 'remarks', type: 'textarea', full: true, hint: 'Required when the item is damaged or incomplete.' }) + '</div>' +
        '<div class="banner warn" id="pen" style="margin-top:14px" hidden>' + icon('alert') + '<span>The equipment will be taken out of service, a fault report will open, and ' + esc(bk.user.fullName) + ' will be suspended from booking for <b>' + S.damagePenaltyDays + ' days</b>.</span></div>',
      onOpen: function (m) { m.form.condition.onchange = function () { $('#pen', m.el).hidden = m.form.condition.value === 'GOOD'; }; },
      onSubmit: async function (v) { await Api.post('/bookings/' + bk.id + '/inspect', v); U.toast(v.condition === 'GOOD' ? 'Return recorded.' : 'Return recorded. Fault report opened.'); await after(); } });
  }

  function detailModal(b) {
    var pairs = [['Reference', '<span class="mono">' + esc(b.ref) + '</span>'], ['Equipment', esc(b.equipment.name) + ' <span class="tag-mono">' + esc(b.equipment.tag) + '</span>'], ['Requested by', esc(b.user.fullName) + ' <span class="mono muted">' + esc(b.user.matric) + '</span>'],
      ['Date and time', U.fmtDate(b.date) + ', ' + b.start + ' to ' + b.end], ['Purpose', esc(b.purpose)], ['Supervisor', esc(b.supervisor)], ['Requested', U.fmtDateTime(b.createdAt)],
      ['Decision', b.decidedByName ? U.badge(b.status === 'REJECTED' ? 'REJECTED' : 'APPROVED') + ' by ' + esc(b.decidedByName) + (b.decidedAt ? ', ' + U.fmtDateTime(b.decidedAt) : '') : ''], ['Note', esc(b.decisionNote)],
      ['Self-service', b.status === 'APPROVED' || b.collectedAt ? (b.selfService ? 'Allowed' : 'Not allowed') : ''], ['Collected', b.collectedAt ? U.fmtDateTime(b.collectedAt) + ' by ' + esc(b.collectedBy ? b.collectedBy.name : '') : ''],
      ['Returned', b.returnedAt ? U.fmtDateTime(b.returnedAt) : ''], ['Inspection', b.inspection ? U.badge(b.inspection.condition) + ' ' + esc(b.inspection.remarks || '') + (b.inspection.byName ? ' <span class="muted small">by ' + esc(b.inspection.byName) + '</span>' : '') : ''],
      ['Penalty', b.penalty ? 'Booking suspended for ' + b.penalty.days + ' days (until ' + U.fmtDate(b.penalty.until, false) + ')' : ''], ['Overdue penalty', b.overduePenalty ? 'Booking suspended for ' + b.overduePenalty.days + ' days' : '']];
    U.openModal({ title: b.equipment.name, wide: true, hideFoot: true, body: '<div style="margin:2px 0 16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' + bookingStatus(b) + '</div>' + progress(b) + '<div class="divider"></div>' + P.kv(pairs) + '<div style="height:12px"></div>' });
  }
})();
