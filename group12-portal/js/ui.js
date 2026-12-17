/* Shared UI helpers: icons, formatting, forms, modals, toasts, tables, charts, theme. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var ICONS = {
    menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    dash: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
    'x-circle': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>',
    chart: '<line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/>',
    sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    flask: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
    clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    cap: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    network: '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'
  };
  function icon(n, cls) { return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }

  var CATEGORY_ICON = { 'Test & Measurement': 'activity', Embedded: 'cpu', Networking: 'network', Workshop: 'zap' };
  function catIcon(c) { return CATEGORY_ICON[c] || 'box'; }

  // ---------------------------------------------------------------- formatting
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function parseDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s); }
  function fmtDate(s, withDow) { if (!s) return ''; var d = parseDate(s); return (withDow === false ? '' : DOW[d.getDay()] + ' ') + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtDateTime(s) { if (!s) return ''; var d = new Date(s), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getDate() + ' ' + MON[d.getMonth()] + ', ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function ago(s) {
    var sec = Math.max(0, (Date.now() - new Date(s).getTime()) / 1000);
    if (sec < 60) return 'just now'; if (sec < 3600) return Math.floor(sec / 60) + ' min ago'; if (sec < 86400) return Math.floor(sec / 3600) + ' h ago';
    if (sec < 604800) return Math.floor(sec / 86400) + ' d ago'; return fmtDate(s, false);
  }
  function isoToday() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function isoPlus(n) { var d = new Date(); d.setDate(d.getDate() + n); var p = function (x) { return (x < 10 ? '0' : '') + x; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function initials(name) {
    var t = String(name || '?').replace(/\b(dr|prof|mr|mrs|ms|engr|eng)\.?\s/gi, '').replace(/[()]/g, '').trim().split(/\s+/);
    return ((t[0] || '?').charAt(0) + (t.length > 1 ? t[1].charAt(0) : '')).toUpperCase();
  }
  function roleLabel(r) { return { SUPER_ADMIN: 'Super Admin', LECTURER: 'Lecturer', ADMIN: 'Administrator', TECHNOLOGIST: 'Technologist', STUDENT: 'Student' }[r] || r; }
  function titleCase(s) { return String(s).replace(/_/g, ' ').toLowerCase().replace(/^\w/, function (m) { return m.toUpperCase(); }); }
  function debounce(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }

  // ---------------------------------------------------------------- badges
  var STATUS = {
    PENDING: ['Pending', 'b-warn', 'clock'], APPROVED: ['Approved', 'b-info', 'check'], REJECTED: ['Rejected', 'b-bad', 'x-circle'], COLLECTED: ['Collected', 'b-accent', 'box'],
    RETURN_PENDING: ['Awaiting inspection', 'b-warn', 'undo'], RETURNED: ['Returned', 'b-ok', 'check-circle'], CANCELLED: ['Cancelled', '', 'x'], OVERDUE: ['Overdue', 'b-bad', 'alert'],
    OPEN: ['Open', 'b-bad', 'alert'], IN_REVIEW: ['In review', 'b-warn', 'wrench'], RESOLVED: ['Resolved', 'b-ok', 'check-circle'], CLOSED: ['Closed', '', 'check'],
    AVAILABLE: ['Available', 'b-ok', 'check-circle'], UNAVAILABLE: ['Unavailable', 'b-warn', 'x-circle'], UNDER_REPAIR: ['Under repair', 'b-bad', 'wrench'], RETIRED: ['Retired', '', 'x'],
    PAID: ['Paid', 'b-ok', 'check-circle'], ACTIVE: ['Active', 'b-ok', 'check'], INACTIVE: ['Inactive', '', 'x'], SUSPENDED: ['Suspended', 'b-bad', 'alert'],
    LOW: ['Low', '', 'info'], MEDIUM: ['Medium', 'b-warn', 'info'], HIGH: ['High', 'b-bad', 'alert'], CRITICAL: ['Critical', 'b-bad', 'alert'],
    GOOD: ['Good', 'b-ok', 'check-circle'], DAMAGED: ['Damaged', 'b-bad', 'alert'], MISSING_PARTS: ['Missing parts', 'b-warn', 'alert'],
    EXCELLENT: ['Excellent', 'b-ok', 'check-circle'], FAIR: ['Fair', 'b-warn', 'info'], POOR: ['Poor', 'b-bad', 'alert']
  };
  function badge(key, label) {
    var s = STATUS[key] || [titleCase(key), '', 'info'];
    return '<span class="badge ' + s[1] + '">' + icon(s[2]) + esc(label || s[0]) + '</span>';
  }
  var STATUS_VAR = { PENDING: 'var(--warn)', APPROVED: 'var(--info)', COLLECTED: 'var(--series-1)', RETURN_PENDING: 'var(--amber)', RETURNED: 'var(--ok)', REJECTED: 'var(--bad)', CANCELLED: 'var(--muted)',
    OPEN: 'var(--bad)', IN_REVIEW: 'var(--warn)', RESOLVED: 'var(--ok)', CLOSED: 'var(--muted)' };

  // ---------------------------------------------------------------- forms
  function field(o) {
    var id = o.id || 'f-' + o.name, v = o.value == null ? '' : o.value, req = o.required ? ' required' : '', attrs = o.attrs || '';
    var inner;
    if (o.type === 'select') {
      inner = '<select id="' + id + '" name="' + o.name + '"' + req + attrs + '>' + (o.options || []).map(function (op) {
        var val = typeof op === 'object' ? op.value : op, lab = typeof op === 'object' ? op.label : op;
        return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(lab) + '</option>';
      }).join('') + '</select>';
    } else if (o.type === 'textarea') {
      inner = '<textarea id="' + id + '" name="' + o.name + '"' + req + attrs + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '>' + esc(v) + '</textarea>';
    } else {
      inner = '<input id="' + id + '" name="' + o.name + '" type="' + (o.type || 'text') + '" value="' + esc(v) + '"' + req + attrs +
        (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + (o.autocomplete ? ' autocomplete="' + o.autocomplete + '"' : '') + (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') + '>';
    }
    return '<div class="field' + (o.full ? ' full' : '') + '"><label for="' + id + '">' + esc(o.label) + (o.required ? '' : '') + '</label>' + inner + (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</div>';
  }
  function pwField(o) {
    var id = o.id || 'f-' + o.name;
    return '<div class="field' + (o.full ? ' full' : '') + '"><label for="' + id + '">' + esc(o.label) + '</label><div class="pw-wrap"><input id="' + id + '" name="' + o.name + '" type="password" required autocomplete="' + (o.autocomplete || 'current-password') + '"' +
      (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '><button class="pw-toggle" type="button" data-pw-toggle aria-label="Show password">' + icon('eye') + '</button></div>' + (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</div>';
  }
  function checkField(o) {
    return '<label class="check"><input type="checkbox" name="' + o.name + '"' + (o.value !== undefined ? ' value="' + esc(o.value) + '"' : '') + (o.checked ? ' checked' : '') + (o.multi ? ' data-multi' : '') + (o.disabled ? ' disabled' : '') + '><span>' + o.label + '</span></label>';
  }
  function formValues(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') {
        if (el.hasAttribute('data-multi')) { out[el.name] = out[el.name] || []; if (el.checked) out[el.name].push(el.value); } else out[el.name] = el.checked;
      } else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; } else out[el.name] = el.value;
    });
    return out;
  }
  function passwordStrength(pw) {
    var s = 0; if (pw.length >= 8) s++; if (pw.length >= 12) s++; if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(4, s);
  }

  // ---------------------------------------------------------------- modal
  var modalStack = [];
  function openModal(o) {
    var last = document.activeElement, ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '"><form novalidate>' +
      '<div class="modal-head"><h3>' + esc(o.title) + '</h3><button type="button" class="btn btn-ghost btn-icon" data-close aria-label="Close">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' + '<div class="form-error" data-err hidden></div>' + (o.body || '') + '</div>' +
      (o.hideFoot ? '' : '<div class="modal-foot"><button type="button" class="btn" data-close>' + esc(o.cancelLabel || 'Cancel') + '</button>' +
        '<button type="submit" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-submit>' + esc(o.submitLabel || 'Save') + '</button></div>') + '</form></div>';
    document.body.appendChild(ov);
    var form = $('form', ov), errBox = $('[data-err]', ov), closed = false;
    function close(result) {
      if (closed) return; closed = true; ov.remove(); modalStack = modalStack.filter(function (m) { return m !== api; });
      document.removeEventListener('keydown', onKey); if (last && last.focus) try { last.focus(); } catch (e) { /* ignore */ }
      if (o.onClose) o.onClose(result);
    }
    function onKey(e) { if (e.key === 'Escape' && modalStack[modalStack.length - 1] === api) close(false); }
    var api = {
      el: ov, form: form, close: close,
      error: function (msg) { errBox.hidden = !msg; errBox.innerHTML = msg ? icon('alert') + '<span>' + esc(msg) + '</span>' : ''; if (msg) errBox.scrollIntoView({ block: 'nearest' }); },
      busy: function (b) { var s = $('[data-submit]', ov); if (s) { s.disabled = b; s.dataset.label = s.dataset.label || s.textContent; s.textContent = b ? 'Working...' : s.dataset.label; } }
    };
    modalStack.push(api);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(false); });
    ov.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(false); });
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      api.error('');
      var bad = $$('[required]', form).find(function (el) { return !String(el.value).trim(); });
      if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); api.error('Fill in the required fields.'); return; }
      if (!o.onSubmit) { close(true); return; }
      api.busy(true);
      try {
        var res = await o.onSubmit(formValues(form), api);
        if (res !== false) close(res === undefined ? true : res);
      } catch (err) { api.error(err && err.message ? err.message : 'Something went wrong.'); }
      api.busy(false);
    });
    $$('input', ov).forEach(function (i) { i.addEventListener('input', function () { i.removeAttribute('aria-invalid'); }); });
    document.addEventListener('keydown', onKey);
    if (o.onOpen) o.onOpen(api);
    var first = $('input:not([type=hidden]):not([disabled]), select, textarea', ov); if (first && !o.noFocus) first.focus(); else { var b = $('[data-submit]', ov); if (b) b.focus(); }
    return api;
  }
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var m = openModal({ title: o.title || 'Are you sure?', body: '<p style="margin-bottom:6px">' + (o.message || '') + '</p>', submitLabel: o.confirmLabel || 'Confirm', danger: o.danger, cancelLabel: o.cancelLabel || 'Cancel',
        onSubmit: function () { resolve(true); }, onClose: function (r) { if (r !== true) resolve(false); }, noFocus: true });
      return m;
    });
  }

  // ---------------------------------------------------------------- toast and tooltip
  function toast(msg, type) {
    var host = $('.toasts');
    if (!host) { host = document.createElement('div'); host.className = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    var t = document.createElement('div');
    t.className = 'toast ' + (type === 'error' ? 't-bad' : 't-ok');
    t.innerHTML = icon(type === 'error' ? 'alert' : 'check-circle') + '<span>' + esc(msg) + '</span>';
    host.appendChild(t);
    setTimeout(function () { t.remove(); }, type === 'error' ? 6000 : 3600);
  }
  var tip;
  function showTip(e) {
    var el = e.target.closest && e.target.closest('[data-tip]'); if (!el) return hideTip();
    if (!tip) { tip = document.createElement('div'); tip.className = 'tooltip'; document.body.appendChild(tip); }
    tip.textContent = el.getAttribute('data-tip'); tip.hidden = false;
    var r = el.getBoundingClientRect(), tw = tip.offsetWidth, x = Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2));
    tip.style.left = x + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  }
  function hideTip() { if (tip) tip.hidden = true; }
  document.addEventListener('mouseover', showTip);
  document.addEventListener('mouseout', function (e) { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-tip]')) hideTip(); });
  document.addEventListener('touchstart', function (e) { if (e.target.closest && e.target.closest('[data-tip]')) { showTip(e); setTimeout(hideTip, 2200); } else hideTip(); }, { passive: true });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-pw-toggle]');
    if (t) { var inp = t.parentElement.querySelector('input'), show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; t.innerHTML = icon(show ? 'eye-off' : 'eye'); t.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); }
  });

  // ---------------------------------------------------------------- table
  function table(cols, rows, o) {
    o = o || {};
    if (!rows.length) {
      var em = o.empty || {};
      return '<div class="empty">' + icon(em.icon || 'inbox') + '<h4>' + esc(em.title || 'Nothing here yet') + '</h4><p>' + esc(em.text || '') + '</p></div>';
    }
    var head = cols.map(function (c) { return '<th scope="col"' + (c.w ? ' style="width:' + c.w + '"' : '') + '>' + esc(c.label || '') + '</th>'; }).join('');
    var body = rows.map(function (r) {
      return '<tr' + (o.rowAttr ? ' ' + o.rowAttr(r) : '') + '>' + cols.map(function (c, i) {
        var cls = c.actions ? 'cell-actions' : c.main ? 'cell-main' : '';
        return '<td class="' + cls + '" data-label="' + esc(c.label || '') + '">' + (c.actions ? '<div class="actions">' + c.render(r) + '</div>' : c.render(r)) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="tbl stack"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  function empty(title, text, ic) { return '<div class="empty">' + icon(ic || 'inbox') + '<h4>' + esc(title) + '</h4><p>' + esc(text || '') + '</p></div>'; }
  function skeleton(n) { var o = ''; for (var i = 0; i < (n || 3); i++) o += '<div class="skel" style="height:' + (i ? 84 : 110) + 'px"></div>'; return '<div class="grid">' + o + '</div>'; }

  // ---------------------------------------------------------------- charts
  function niceMax(v) { if (v <= 4) return 4; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * p; }
  function barChart(data, o) {
    o = o || {};
    var W = 520, H = o.height || 200, L = 30, R = 8, T = 18, B = 28, max = niceMax(Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1])));
    var iw = W - L - R, ih = H - T - B, step = iw / data.length, bw = Math.min(46, step * 0.56), s = '';
    [0, 0.5, 1].forEach(function (t) {
      var y = T + ih - ih * t;
      s += '<line class="' + (t === 0 ? 'axis-l' : 'grid-l') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + Math.round(max * t) + '</text>';
    });
    data.forEach(function (d, i) {
      var h = ih * d.value / max, x = L + step * i + (step - bw) / 2, y = T + ih - h;
      if (d.value > 0) s += '<rect class="bar" x="' + x + '" y="' + y + '" width="' + bw + '" height="' + h + '" rx="4" data-tip="' + esc(d.tip || d.label + ': ' + d.value) + '"/><text class="val" x="' + (x + bw / 2) + '" y="' + (y - 5) + '" text-anchor="middle">' + d.value + '</text>';
      else s += '<rect x="' + x + '" y="' + (T + ih - 2) + '" width="' + bw + '" height="2" rx="1" fill="var(--line-2)" data-tip="' + esc(d.tip || d.label + ': 0') + '"/>';
      s += '<text x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle"' + (d.today ? ' style="fill:var(--ink);font-weight:700"' : '') + '>' + esc(d.label) + '</text>';
    });
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Bar chart') + '">' + s + '</svg>';
  }
  function stackBar(items, o) {
    var total = items.reduce(function (a, b) { return a + b.value; }, 0);
    if (!total) return empty('No data yet', o && o.emptyText);
    var W = 520, x = 0, s = '';
    items.filter(function (i) { return i.value > 0; }).forEach(function (i) {
      var w = W * i.value / total;
      s += '<rect class="seg" x="' + x + '" y="0" width="' + w + '" height="26" rx="4" fill="' + i.color + '" data-tip="' + esc(i.label + ': ' + i.value) + '"/>'; x += w;
    });
    var legend = items.filter(function (i) { return i.value > 0; }).map(function (i) { return '<span><i style="background:' + i.color + '"></i>' + esc(i.label) + ' <b class="num">' + i.value + '</b></span>'; }).join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' 26" role="img" aria-label="' + esc((o && o.label) || 'Composition') + '">' + s + '</svg><div class="legend">' + legend + '</div>';
  }
  function meters(rows, unit) {
    if (!rows.length) return empty('No usage yet', 'Bookings will appear here once equipment is requested.');
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    return '<div class="spark-list">' + rows.map(function (r) {
      return '<div data-tip="' + esc(r.label + ': ' + r.value + (unit ? ' ' + unit : '')) + '"><div class="row-between"><span class="small" style="font-weight:600">' + esc(r.label) + '</span><span class="small num muted">' + r.value + (unit ? ' ' + unit : '') + '</span></div><div class="meter"><i style="width:' + (100 * r.value / max) + '%"></i></div></div>';
    }).join('') + '</div>';
  }

  // ---------------------------------------------------------------- theme
  var Theme = {
    init: function () { try { var t = localStorage.getItem('g12.theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) { /* ignore */ } },
    current: function () { var t = document.documentElement.getAttribute('data-theme'); return t || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); },
    toggle: function () {
      var n = Theme.current() === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', n);
      try { localStorage.setItem('g12.theme', n); } catch (e) { /* ignore */ }
      $$('[data-theme-toggle]').forEach(function (b) { b.innerHTML = icon(n === 'dark' ? 'sun' : 'moon'); });
    },
    button: function () { return '<button class="btn btn-ghost btn-icon" type="button" data-theme-toggle aria-label="Switch colour theme">' + icon(Theme.current() === 'dark' ? 'sun' : 'moon') + '</button>'; }
  };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-theme-toggle]')) Theme.toggle(); });

  window.UI = { $: $, $$: $$, esc: esc, icon: icon, catIcon: catIcon, fmtDate: fmtDate, fmtDateTime: fmtDateTime, ago: ago, isoToday: isoToday, isoPlus: isoPlus, initials: initials, roleLabel: roleLabel, titleCase: titleCase, debounce: debounce,
    badge: badge, STATUS_VAR: STATUS_VAR, field: field, pwField: pwField, checkField: checkField, formValues: formValues, passwordStrength: passwordStrength, openModal: openModal, confirmDialog: confirmDialog,
    toast: toast, table: table, empty: empty, skeleton: skeleton, barChart: barChart, stackBar: stackBar, meters: meters, Theme: Theme };
})();
