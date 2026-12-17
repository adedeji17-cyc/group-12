/**
 * Smoke tests — require a running API and DATABASE_URL.
 * For CI without a DB these are skipped.
 *
 * Run: node --test tests/api.smoke.test.js
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const BASE = process.env.API_BASE || 'http://127.0.0.1:10000';

async function req(method, path, body, cookie) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  return { status: res.status, data, setCookie };
}

describe('Group 12 API smoke', { skip: !process.env.RUN_INTEGRATION }, () => {
  it('health', async () => {
    const r = await req('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
  });

  it('public team', async () => {
    const r = await req('GET', '/public/team');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.data.members));
    assert.ok(r.data.members.length >= 4);
  });

  it('rejects bad login', async () => {
    const r = await req('POST', '/auth/login', {
      portal: 'super',
      matric: '20240204114',
      password: 'wrong-password-xyz',
    });
    assert.equal(r.status, 401);
  });

  it('super admin login and me', async () => {
    const pw = process.env.SEED_SUPER_ADMIN_PASSWORD || 'Adeshina#2026';
    const r = await req('POST', '/auth/login', {
      portal: 'super',
      matric: '20240204114',
      password: pw,
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'SUPER_ADMIN');
    const cookie = (r.setCookie || []).map((c) => c.split(';')[0]).join('; ');
    const me = await req('GET', '/auth/me', null, cookie);
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, 'SUPER_ADMIN');
  });
});
