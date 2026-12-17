/* App core: routing, session and page switching. */
(function () {
  'use strict';
  var UI = window.UI, CFG = window.G12_CONFIG || {};
  var root = document.getElementById('root');
  var PORTAL_PATH = { super: '/Adeshina', admin: '/Group-12-admin', member: '/app' };
  var renderId = 0;

  var App = { user: null, root: root, PORTAL_PATH: PORTAL_PATH, cfg: CFG };

  function usePath() { return !!CFG.PATH_ROUTING && /^https?:$/.test(location.protocol); }
  App.href = function (p) { return usePath() ? p : '#' + p; };
  App.currentPath = function () {
    if (usePath()) return location.pathname.replace(/\/+$/, '') || '/';
    var h = location.hash.replace(/^#/, '');
    return h ? (h.charAt(0) === '/' ? h : '/' + h) : '/';
  };
  App.go = function (path, opts) {
    opts = opts || {};
    if (usePath()) {
      try { history[opts.replace ? 'replaceState' : 'pushState']({}, '', path); } catch (e) { /* ignore */ }
      render(!opts.keepScroll);
    } else if ('#' + path === location.hash || (path === '/' && !location.hash)) {
      render(!opts.keepScroll);
    } else if (opts.replace) { location.replace('#' + path); } else { location.hash = path; }
  };
  App.portalFor = function (role) { return role === 'SUPER_ADMIN' ? 'super' : role === 'LECTURER' || role === 'ADMIN' ? 'admin' : 'member'; };
  App.homeFor = function (role) { return PORTAL_PATH[App.portalFor(role)]; };
  App.setUser = function (u) { App.user = u; };
  App.refreshUser = async function () { try { App.user = (await Api.get('/auth/me')).user; } catch (e) { App.user = null; } return App.user; };
  App.logout = async function () {
    try { await Api.post('/auth/logout'); } catch (e) { /* ignore */ }
    App.user = null; UI.toast('You have signed out.'); App.go('/');
  };
  App.title = function (t) { document.title = (t ? t + ' | ' : '') + (CFG.APP_NAME || 'Group 12 Project Portal'); };
  App.rerender = function () { render(false); };

  async function loadUser() {
    if (App.user) return App.user;
    try { App.user = (await Api.get('/auth/me')).user; } catch (e) { App.user = null; }
    return App.user;
  }

  async function render(scrollTop) {
    var id = ++renderId;
    var seg = App.currentPath().split('/').filter(Boolean), first = (seg[0] || '').toLowerCase();
    if (scrollTop !== false) window.scrollTo(0, 0);
    document.body.classList.remove('no-scroll');
    var portal = first === 'adeshina' ? 'super' : first === 'group-12-admin' ? 'admin' : first === 'app' ? 'member' : null;
    if (!first) { App.title(''); return Public.landing(); }
    if (first === 'login') {
      var u0 = await loadUser(); if (id !== renderId) return;
      if (u0 && !u0.mustChangePassword) return App.go(App.homeFor(u0.role), { replace: true });
      if (u0 && u0.mustChangePassword) return Public.changePassword(u0, App.portalFor(u0.role));
      App.title('Member sign in'); return Public.login('member');
    }
    if (!portal) { App.title('Page not found'); return Public.notFound(); }
    var user = await loadUser(); if (id !== renderId) return;
    var mine = user ? App.portalFor(user.role) : null;
    if (user && mine !== portal) {
      // Signed in, but on the wrong page. Members and staff are sent home. Hidden pages never reveal themselves.
      if (portal === 'member' || (portal === 'admin' && user.role === 'SUPER_ADMIN')) return App.go(App.homeFor(user.role), { replace: true });
      user = null;
    }
    if (!user) { App.title(portal === 'super' ? 'Sign in' : portal === 'admin' ? 'Administration sign in' : 'Member sign in'); return Public.login(portal); }
    if (user.mustChangePassword) { App.title('Choose a new password'); return Public.changePassword(user, portal); }
    Portal.mount(user, portal, seg[1] || 'overview');
  }
  App.render = render;

  window.addEventListener('popstate', function () { render(true); });
  window.addEventListener('hashchange', function () { render(true); });
  window.addEventListener('g12:unauthorized', function () {
    if (!App.user) return;
    App.user = null; UI.toast('Your session ended. Sign in again.', 'error');
    var seg = App.currentPath().split('/').filter(Boolean);
    if (!seg.length) return;
    render(false);
  });
  window.addEventListener('storage', function (e) { if (e.key === 'g12.demo.db.v1' && window.Public && Public.refreshTeam) Public.refreshTeam(); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-nav]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault(); App.go(a.getAttribute('data-nav'));
  });

  window.App = App;
  UI.Theme.init();
  render(true);
})();
