/* Public pages: landing page, sign in pages, forced password change, recovery. */
(function () {
  'use strict';
  var U = window.UI, esc = U.esc, icon = U.icon, $ = U.$, $$ = U.$$;
  var TEAM = null;

  function root() { return window.App.root; }
  function href(p) { return window.App.href(p); }

  // ---------------------------------------------------------------- board motif
  var BOARD = [
    ['Oscilloscope', 'b b f L f'], ['Multimeter', 'f b b f f'], ['Raspberry Pi kit', 'o o f f b'],
    ['Logic analyser', 'f f p f f'], ['Managed switch', 'b f f b f'], ['Soldering station', 'f f b b f']
  ];
  var CELL = { f: '', b: 'c-booked', p: 'c-pending', o: 'c-out', L: 'c-pending c-live' };
  function board(compact) {
    var heads = ['08:00', '10:00', '12:00', '14:00', '16:00'];
    var cells = '<div></div>' + heads.map(function (h) { return '<div class="h">' + (compact ? h.slice(0, 2) : h) + '</div>'; }).join('');
    BOARD.forEach(function (r) {
      cells += '<div class="r"><span>' + esc(r[0]) + '</span></div>' + r[1].split(' ').map(function (c) { return '<div class="cell ' + CELL[c] + '"></div>'; }).join('');
    });
    return '<div class="board" aria-label="Example of the equipment booking board" role="img"><div class="board-top"><div><b>Hardware & Embedded Lab</b></div><span class="live"><i></i>Slots update live</span></div>' +
      '<div class="board-grid">' + cells + '</div>' +
      '<div class="board-legend"><span><i style="background:rgba(255,255,255,.06)"></i>Free</span><span><i style="background:rgba(242,168,29,.35);border-color:#f2a81d"></i>Requested</span><span><i style="background:#2a6fe0"></i>Approved</span><span><i style="background:#3a4a6b"></i>Collected</span></div></div>';
  }

  // ---------------------------------------------------------------- landing
  var OBJECTIVES = [
    ['clipboard', 'Replace the paper logbook', 'One shared record of who borrowed what, when and for how long.'],
    ['shield', 'Prevent double bookings', 'A piece of equipment can only be held by one person for any time slot.'],
    ['check-circle', 'Track every collection and return', 'Technologists record what leaves the lab and inspect what comes back.'],
    ['wrench', 'Catch faults early', 'Anyone can report a damaged item, and technologists follow it through to repair.'],
    ['file', 'Keep people accountable', 'Roles, permissions and an audit log show who did what, and when.']
  ];
  var FEATURES = [
    ['calendar', 'Booking calendar', 'Pick a date, see which slots are free, and request up to a few consecutive slots at a time.'],
    ['shield', 'Double-booking protection', 'Overlapping requests for the same equipment are refused before they reach the technologist.'],
    ['check-circle', 'Approval workflow', 'The technologist approves or rejects each request, with a reason when rejecting.'],
    ['clipboard', 'Collection and return log', 'Every hand-over is recorded, including an inspection when equipment is returned.'],
    ['wrench', 'Fault reporting', 'Report damage in a few lines and track the status through to resolution.'],
    ['bell', 'Notifications', 'Get told when a request is approved, rejected, overdue or when a fault changes.'],
    ['users', 'Role-based dashboards', 'Students, lecturers, technologists and administrators each see what they need.'],
    ['activity', 'Audit trail', 'Every important action is logged, so questions about a booking can be answered.']
  ];
  var FLOW = [
    ['Student or lecturer signs in', 'User'], ['Views available equipment', 'User'], ['Selects equipment and a time slot', 'User'], ['Submits a booking request', 'User'],
    ['Technologist reviews the request', 'Technologist'], ['Approves or rejects it', 'Technologist'], ['Approved user collects the equipment', 'User'], ['Collection is recorded', 'Technologist'],
    ['User returns the equipment', 'User'], ['Technologist inspects the equipment', 'Technologist'], ['Return is recorded', 'Technologist'], ['Any damage or fault is documented', 'Technologist']
  ];

  function rulesList(r) {
    if (!r) return '';
    return '<ul>' +
      '<li>Each person can hold up to <b>' + r.maxActiveBookings + '</b> active bookings at a time.</li>' +
      '<li>A booking covers up to <b>' + r.maxSlotsPerBooking + '</b> consecutive slots, and can be made up to <b>' + r.maxAdvanceDays + '</b> days ahead.</li>' +
      '<li>Return equipment within <b>' + r.graceMinutes + ' minutes</b> of the slot ending. Unreturned equipment suspends your booking for <b>' + r.overduePenaltyDays + ' days</b>.</li>' +
      '<li>Equipment returned damaged or incomplete suspends your booking for <b>' + r.damagePenaltyDays + ' days</b> and opens a fault report.</li>' +
      '<li>Some equipment is supervised or reserved for lecturers. The booking form tells you when.</li></ul>';
  }
  function memberCards(list) {
    if (!list) return [1, 2, 3, 4].map(function () { return '<div class="skel" style="height:92px"></div>'; }).join('');
    if (!list.length) return U.empty('No members listed yet', 'Members appear here as soon as an administrator adds them.', 'users');
    return list.map(function (m) {
      return '<div class="card member"><div class="avatar">' + esc(U.initials(m.fullName)) + '</div><div style="min-width:0"><b>' + esc(m.fullName) + '</b><span class="mono">' + esc(m.matric) + '</span></div></div>';
    }).join('');
  }

  function landing() {
    var r = root();
    window.App.title('');
    r.innerHTML =
      '<header class="pub-nav"><div class="wrap"><a class="brand" href="' + href('/') + '" data-nav="/"><span class="mark">' + icon('flask') + '</span><span><b>Group 12</b><small>SEN 311 · Equipment Booking</small></span></a>' +
      '<nav class="pub-links" aria-label="Sections">' + [['about', 'Overview'], ['how', 'How it works'], ['features', 'Features'], ['workflow', 'Workflow'], ['team', 'Team']].map(function (l) { return '<button type="button" data-scroll="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</nav>' +
      '<div class="pub-cta">' + U.Theme.button() + '<a class="btn hide-sm" href="' + href('/login') + '" data-nav="/login">Login</a><button class="btn btn-primary" type="button" data-scroll="start">Get started</button>' +
      '<button class="btn btn-ghost btn-icon menu-btn" type="button" data-menu aria-label="Open menu" aria-expanded="false">' + icon('menu') + '</button></div></div>' +
      '<div class="mobile-menu" id="mmenu">' + [['about', 'Overview'], ['how', 'How it works'], ['features', 'Features'], ['workflow', 'Workflow'], ['process', 'Collection and return'], ['faults', 'Fault reporting'], ['team', 'Team']].map(function (l) { return '<button type="button" data-scroll="' + l[0] + '">' + l[1] + '</button>'; }).join('') +
      '<a class="btn btn-block" style="margin-top:8px" href="' + href('/login') + '" data-nav="/login">Login</a></div></header>' +

      '<main>' +
      '<section class="hero"><div class="wrap"><div>' +
      '<h1>Book lab equipment. Skip the sign-up sheet.</h1>' +
      '<p class="lead">Group 12 built a booking system for the departmental laboratory. Request a time slot, get it approved by the technologist, and have every collection, return and fault recorded in one place.</p>' +
      '<div class="cta"><button class="btn btn-lg btn-on-hero" type="button" data-scroll="start">Get started ' + icon('arrow') + '</button><a class="btn btn-lg btn-outline-hero" href="' + href('/login') + '" data-nav="/login">Member login</a></div>' +
      '<div class="meta"><div><b>SEN 311</b>Course project</div><div><b>Dr. Omilabu</b>Lecturer in charge</div><div><b>Group 12</b>Project team</div></div></div>' +
      '<div>' + board(false) + '</div></div></section>' +

      '<section class="sec" id="sec-about"><div class="wrap"><div class="two-col" style="align-items:start;gap:48px">' +
      '<div class="sec-head" style="margin:0"><span class="kicker">About the project</span><h2>One record for every borrowed instrument</h2>' +
      '<p>The laboratory shares oscilloscopes, microcontroller kits, network gear and other instruments between many students. When access depends on notebooks and memory, items get double-booked, go missing or come back unchecked.</p>' +
      '<p style="margin-top:12px">The Departmental Laboratory Equipment Booking System gives students, lecturers and technologists one place to request, approve, collect, return and report.</p></div>' +
      '<div class="obj-list">' + OBJECTIVES.map(function (o) { return '<div class="card obj"><span class="ic">' + icon(o[0]) + '</span><div><h4>' + o[1] + '</h4><p>' + o[2] + '</p></div></div>'; }).join('') + '</div></div></div></section>' +

      '<section class="sec alt" id="sec-how"><div class="wrap"><div class="sec-head"><span class="kicker">How it works</span><h2>From request to return in three steps</h2><p>Everyone signs in, but each role sees different tools.</p></div>' +
      '<div class="steps3">' +
      [['calendar', 'Pick a slot', 'Browse equipment, check the date you need and choose a free time slot. Slots already requested by someone else are blocked.'],
       ['check-circle', 'Wait for approval', 'The laboratory technologist reviews your request and approves or rejects it. You are notified either way.'],
       ['box', 'Collect and return', 'Collect the equipment on the day, return it on time, and the technologist inspects it. Problems are logged as faults.']]
        .map(function (s, i) { return '<div class="card step"><span class="n">Step ' + (i + 1) + ' of 3</span><span class="ic">' + icon(s[0]) + '</span><h3>' + s[1] + '</h3><p>' + s[2] + '</p></div>'; }).join('') +
      '</div></div></section>' +

      '<section class="sec" id="sec-features"><div class="wrap"><div class="sec-head"><span class="kicker">Main features</span><h2>Built for a busy lab</h2></div><div class="feat-grid">' +
      FEATURES.map(function (f) { return '<div class="card feat"><span class="ic">' + icon(f[0]) + '</span><h3>' + f[1] + '</h3><p>' + f[2] + '</p></div>'; }).join('') + '</div></div></section>' +

      '<section class="sec alt" id="sec-workflow"><div class="wrap"><div class="sec-head"><span class="kicker">Equipment booking workflow</span><h2>Twelve steps, two people in the loop</h2><p>Each step is recorded, so a request can always be traced from the first click to the final inspection.</p></div>' +
      '<div class="timeline">' + FLOW.map(function (s, i) {
        return '<div class="tl"><span class="dot' + (i === FLOW.length - 1 ? ' last' : '') + '">' + (i === FLOW.length - 1 ? icon('check') : i + 1) + '</span><div class="t">' + s[0] + '</div><span class="tag"><span class="badge ' + (s[1] === 'User' ? 'b-info' : 'b-accent') + '">' + s[1] + '</span></span></div>';
      }).join('') + '</div></div></section>' +

      '<section class="sec" id="sec-process"><div class="wrap"><div class="sec-head"><span class="kicker">Collection and return</span><h2>What happens at the bench</h2></div>' +
      '<div class="two-col"><div class="card proc"><h3>' + icon('box') + 'Collecting equipment</h3><ul>' +
      ['Go to the laboratory with your matric number and your approved booking.', 'The technologist checks the booking and records the collection. When the technologist allows it, you can record it yourself.', 'Check the item with the technologist before you leave. Report anything that looks wrong at once.'].map(function (t) { return '<li>' + icon('check') + '<span>' + t + '</span></li>'; }).join('') + '</ul></div>' +
      '<div class="card proc"><h3>' + icon('undo') + 'Returning equipment</h3><ul>' +
      ['Bring the equipment back before your slot ends, with all accessories.', 'The technologist inspects it and records the return as good, damaged or with missing parts.', 'If something is wrong, a fault report opens automatically and the equipment is taken out of service until it is fixed.'].map(function (t) { return '<li>' + icon('check') + '<span>' + t + '</span></li>'; }).join('') + '</ul></div></div>' +
      '<div class="rules" id="rules-box"><h4>' + icon('alert') + 'Booking rules and penalties</h4><div id="rules-list" class="muted">Loading rules...</div></div></div></section>' +

      '<section class="sec alt" id="sec-faults"><div class="wrap"><div class="two-col" style="align-items:center;gap:48px"><div class="sec-head" style="margin:0"><span class="kicker">Fault reporting</span><h2>See something broken? Say so.</h2>' +
      '<p>Students, lecturers and technologists can report damaged or faulty equipment. Each report keeps the equipment tag, a description, the date, who reported it, its status, the technologist\'s remarks and the final resolution.</p>' +
      '<div class="flow"><span class="badge b-bad">' + icon('alert') + 'Open</span><span class="arrow">' + icon('arrow') + '</span><span class="badge b-warn">' + icon('wrench') + 'In review</span><span class="arrow">' + icon('arrow') + '</span><span class="badge b-ok">' + icon('check-circle') + 'Resolved</span><span class="arrow">' + icon('arrow') + '</span><span class="badge">' + icon('check') + 'Closed</span></div></div>' +
      '<div class="card card-pad"><div class="row-between" style="margin-bottom:12px"><b style="font-family:var(--font-display);font-size:17px">Fault report FR-0001</b><span class="badge b-warn">' + icon('wrench') + 'In review</span></div>' +
      '<dl class="kv"><dt>Equipment</dt><dd>Thermal camera <span class="tag-mono">EQ-0012</span></dd><dt>Fault</dt><dd>Lens cracked. Image is blurred and flickers.</dd><dt>Reported by</dt><dd>A student, 3 days ago</dd><dt>Technologist</dt><dd>Taken out of service. Waiting for a replacement lens.</dd></dl>' +
      '<p class="small muted" style="margin-top:12px">Example report, as technologists see it.</p></div></div></div></section>' +

      '<section class="sec" id="sec-lecturer"><div class="wrap"><div class="card lecturer"><div class="avatar-xl">OM</div><div><span class="kicker" style="color:var(--hero-muted)">Lecturer in charge</span><h3>Dr. Omilabu</h3>' +
      '<p>Supervises the SEN 311 Group 12 project. The lecturer monitors bookings and laboratory activity, reviews reports and can authorise other administrators within the limits set by the Super Admin.</p></div></div></div></section>' +

      '<section class="sec alt" id="sec-team"><div class="wrap"><div class="sec-head"><span class="kicker">Group 12</span><h2>The team</h2><p>The list below updates as soon as an authorised administrator adds a member.</p></div><div class="team-grid" id="team-grid">' + memberCards(TEAM && TEAM.members) + '</div></div></section>' +

      '<section class="sec" id="sec-start"><div class="wrap"><div class="card start-card"><div><span class="kicker">Get started</span><h2 style="font-size:clamp(26px,3vw,36px);font-weight:800">Ready to book?</h2>' +
      '<ol><li>Ask a Group 12 administrator to register your matric number. Registration is manual, so people who are not registered cannot sign in.</li><li>Sign in with your matric number, your first name and the temporary password you were given.</li><li>Choose your own password, then browse equipment and book a slot.</li></ol>' +
      '<p class="small muted" style="margin-top:14px">Contributions are collected separately in the Group 12 WhatsApp group. Payment never affects whether you can sign in.</p></div>' +
      '<div style="display:grid;gap:12px"><a class="btn btn-primary btn-lg btn-block" href="' + href('/login') + '" data-nav="/login">Member login ' + icon('arrow') + '</a><a class="btn btn-lg btn-block" href="' + href('/login') + '" data-nav="/login" data-forgot>I forgot my password</a></div></div></div></section>' +
      '</main>' +
      '<footer class="pub-foot"><div class="wrap"><span>© 2026 Group 12 · SEN 311 · Departmental Laboratory Equipment Booking System</span><span><a href="' + href('/Group-12-admin') + '" data-nav="/Group-12-admin">Staff sign in</a></span></div></footer>';

    r.onclick = function (e) {
      var s = e.target.closest('[data-scroll]');
      if (s) { var el = document.getElementById('sec-' + s.getAttribute('data-scroll')); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); var mm = $('#mmenu'); if (mm) mm.classList.remove('open'); return; }
      if (e.target.closest('[data-menu]')) { var m = $('#mmenu'), b = e.target.closest('[data-menu]'); var open = m.classList.toggle('open'); b.setAttribute('aria-expanded', open); b.innerHTML = icon(open ? 'x' : 'menu'); }
    };
    loadTeam();
  }

  async function loadTeam() {
    try {
      TEAM = await Api.get('/public/team');
      var g = $('#team-grid'); if (g) g.innerHTML = memberCards(TEAM.members);
      var rl = $('#rules-list'); if (rl) { rl.classList.remove('muted'); rl.innerHTML = rulesList(TEAM.rules); }
      var lec = $('.lecturer h3'); if (lec && TEAM.lecturer) lec.textContent = TEAM.lecturer.fullName.replace(/\b([A-Z])([A-Z]+)\b/g, function (m, a, b) { return a + b.toLowerCase(); });
    } catch (e) {
      var g2 = $('#team-grid'); if (g2) g2.innerHTML = U.empty('Could not load the team', e.message, 'alert');
      var rl2 = $('#rules-list'); if (rl2) rl2.textContent = 'Rules could not be loaded right now.';
    }
  }

  // ---------------------------------------------------------------- auth pages
  var PORTAL_COPY = {
    member: { h: 'Welcome back to the lab.', p: 'Sign in with your matric number, first name and password to book equipment, track requests and report faults.', title: 'Member sign in', sub: 'Students, lecturers and laboratory technologists.' },
    admin: { h: 'Administration', p: 'Lecturers and administrators monitor bookings, review reports and manage members within the permissions they have been given.', title: 'Administration sign in', sub: 'Lecturer and administrator access.' },
    super: { h: 'Super Admin', p: 'Full control of members, roles, equipment, settings and the audit log.', title: 'Super Admin sign in', sub: 'Restricted access. All sign-ins are logged.' }
  };
  function authShell(portal, inner) {
    var c = PORTAL_COPY[portal];
    root().innerHTML = '<div class="auth"><aside class="auth-side"><a class="brand" href="' + href('/') + '" data-nav="/"><span class="mark">' + icon('flask') + '</span><span><b>Group 12</b><small>SEN 311 · Equipment Booking</small></span></a>' +
      '<div><h2>' + c.h + '</h2><p>' + c.p + '</p></div><div class="board-mini">' + board(true) + '</div></aside>' +
      '<main class="auth-main"><div class="auth-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px"><a class="btn btn-ghost btn-sm" href="' + href('/') + '" data-nav="/">' + icon('home') + 'Home</a>' + U.Theme.button() + '</div>' + inner + '</div></main></div>';
  }

  async function login(portal) {
    var c = PORTAL_COPY[portal], member = portal === 'member', cfg = window.G12_CONFIG || {};
    var demo = '';
    if (cfg.USE_MOCK) {
      demo = '<div class="demo-box"><h4>' + icon('info') + 'Demo mode</h4><p>Data is stored in this browser only. Pick an account to fill the form, then press Sign in.</p><div class="chips" id="demo-chips"></div></div>';
    }
    authShell(portal,
      (portal === 'super' ? '<span class="role-pill">' + icon('shield') + 'Super Admin</span>' : '') +
      '<h1>' + c.title + '</h1><p class="sub">' + c.sub + '</p>' +
      '<form id="login-form" novalidate><div class="form-error" id="login-err" hidden></div>' +
      U.field({ label: member ? 'Matric number' : 'Matric or staff number', name: 'matric', required: true, autocomplete: 'username', inputmode: 'text', placeholder: member ? 'e.g. 20240214099' : '' }) +
      (member ? U.field({ label: 'First name', name: 'firstName', required: true, autocomplete: 'given-name', hint: 'Any of the names you were registered with.' }) : '') +
      U.pwField({ label: 'Password', name: 'password' }) +
      '<button class="btn btn-primary btn-lg btn-block" type="submit" id="login-btn">Sign in</button>' +
      (member ? '<button class="btn btn-ghost btn-block" type="button" id="forgot-btn">' + icon('key') + 'I forgot my password</button>' : '') +
      '</form>' + demo);

    var form = $('#login-form'), err = $('#login-err'), btn = $('#login-btn');
    form.addEventListener('submit', async function (e) {
      e.preventDefault(); err.hidden = true;
      var v = U.formValues(form);
      if (!v.matric.trim() || !v.password || (member && !v.firstName.trim())) { err.hidden = false; err.innerHTML = icon('alert') + '<span>Fill in every field.</span>'; return; }
      btn.disabled = true; btn.textContent = 'Signing in...';
      try {
        var res = await Api.post('/auth/login', { portal: portal, matric: v.matric, firstName: v.firstName, password: v.password });
        window.App.setUser(res.user);
        if (res.mustChangePassword) return changePassword(res.user, portal);
        U.toast('Welcome, ' + U.titleCase(res.user.firstName || res.user.fullName.split(' ')[0]) + '.');
        window.App.go(window.App.homeFor(res.user.role));
      } catch (ex) {
        err.hidden = false; err.innerHTML = icon('alert') + '<span>' + esc(ex.message) + '</span>';
        btn.disabled = false; btn.textContent = 'Sign in';
      }
    });
    var fb = $('#forgot-btn'); if (fb) fb.addEventListener('click', recoverFlow);
    if (cfg.USE_MOCK) {
      try {
        var D = window.G12_MOCK.demoCredentials, chips = $('#demo-chips'), list = [];
        if (portal === 'member') list = [['Student', D.student.id, D.student.first, D.student.password], ['Technologist', D.technologist.id, D.technologist.first, D.technologist.password]];
        if (portal === 'admin') list = [['Lecturer (first login)', D.lecturer.id, '', D.lecturer.password]];
        if (portal === 'super') list = [['Super Admin', D.super.id, '', D.super.password]];
        chips.innerHTML = list.map(function (l, i) { return '<button type="button" class="chip" data-demo="' + i + '">' + esc(l[0]) + '</button>'; }).join('');
        chips.onclick = function (e) {
          var b = e.target.closest('[data-demo]'); if (!b) return; var l = list[+b.dataset.demo];
          form.matric.value = l[1]; if (form.firstName) form.firstName.value = l[2]; form.password.value = l[3]; err.hidden = true;
        };
      } catch (e2) { /* demo helper is optional */ }
    }
    var forgot = window.__g12Forgot; if (forgot && member) { window.__g12Forgot = false; recoverFlow(); }
  }

  function recoverFlow() {
    var m = U.openModal({
      title: 'Recover your account', submitLabel: 'Continue',
      body: '<p class="muted" style="margin-bottom:14px">Enter the details you were registered with. You will get a recovery code to set a new password.</p><div class="form-grid">' +
        U.field({ label: 'Matric number', name: 'matric', required: true, full: true }) + U.field({ label: 'First name', name: 'firstName', required: true, full: true }) + '</div>',
      onSubmit: async function (v, api) {
        var res = await Api.post('/auth/recover/request', { matric: v.matric, firstName: v.firstName });
        api.close(true);
        var m2 = U.openModal({
          title: 'Enter your recovery code', submitLabel: 'Set new password',
          body: '<p class="muted" style="margin-bottom:12px">' + esc(res.message) + '</p>' +
            (res.demoCode ? '<div class="banner info" style="margin-bottom:14px">' + icon('info') + '<span>Demo mode: your code is <b class="mono">' + esc(res.demoCode) + '</b>. The real system never shows it here.</span></div>' : '') +
            '<div class="form-grid">' + U.field({ label: 'Recovery code', name: 'code', required: true, inputmode: 'numeric', full: true }) + U.pwField({ label: 'New password', name: 'newPassword', autocomplete: 'new-password', full: true, hint: 'At least 8 characters with letters and a number.' }) + '</div>',
          onSubmit: async function (v2) {
            await Api.post('/auth/recover/confirm', { matric: v.matric, code: v2.code, newPassword: v2.newPassword });
            U.toast('Password updated. You can sign in now.');
          }
        });
        return false;
      }
    });
    return m;
  }

  function changePassword(user, portal) {
    var forced = !!user.mustChangePassword;
    window.App.title('Choose a new password');
    authShell(portal, '<h1>Choose a new password</h1><p class="sub">' + (forced ? 'You signed in with a temporary password. Set your own before you continue.' : 'Pick something you do not use anywhere else.') + '</p>' +
      '<form id="pw-form" novalidate><div class="form-error" id="pw-err" hidden></div>' +
      U.pwField({ label: forced ? 'Temporary password' : 'Current password', name: 'currentPassword' }) +
      U.pwField({ label: 'New password', name: 'newPassword', autocomplete: 'new-password', hint: 'At least 8 characters with letters and a number.' }) +
      '<div class="strength" aria-hidden="true"><i id="pw-meter"></i></div>' +
      U.pwField({ label: 'Confirm new password', name: 'confirm', autocomplete: 'new-password' }) +
      '<button class="btn btn-primary btn-lg btn-block" type="submit" id="pw-btn">Save and continue</button>' +
      '<button class="btn btn-ghost btn-block" type="button" id="pw-out">Sign out</button></form>');
    var form = $('#pw-form'), err = $('#pw-err'), meter = $('#pw-meter');
    form.newPassword.addEventListener('input', function () {
      var s = U.passwordStrength(form.newPassword.value); meter.style.width = (s * 25) + '%'; meter.style.background = s < 2 ? 'var(--bad)' : s < 3 ? 'var(--warn)' : 'var(--ok)';
    });
    $('#pw-out').onclick = function () { window.App.logout(); };
    form.addEventListener('submit', async function (e) {
      e.preventDefault(); err.hidden = true; var v = U.formValues(form);
      function show(m) { err.hidden = false; err.innerHTML = icon('alert') + '<span>' + esc(m) + '</span>'; }
      if (v.newPassword !== v.confirm) return show('The two new passwords do not match.');
      var b = $('#pw-btn'); b.disabled = true; b.textContent = 'Saving...';
      try {
        var res = await Api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword });
        window.App.setUser(res.user); U.toast('Password updated.'); window.App.go(window.App.homeFor(res.user.role));
      } catch (ex) { show(ex.message); b.disabled = false; b.textContent = 'Save and continue'; }
    });
  }

  function notFound() {
    root().innerHTML = '<div class="auth-main" style="min-height:100dvh"><div class="auth-card" style="text-align:center">' + U.empty('This page does not exist', 'Check the address, or go back to the Group 12 home page.', 'search') +
      '<a class="btn btn-primary" href="' + href('/') + '" data-nav="/">Back to home</a></div></div>';
  }

  window.Public = { landing: landing, login: login, changePassword: changePassword, notFound: notFound,
    refreshTeam: function () { if ($('#team-grid')) loadTeam(); } };
  // The "I forgot my password" link on the landing page opens the recovery dialog after navigation.
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-forgot]')) window.__g12Forgot = true; }, true);
})();
