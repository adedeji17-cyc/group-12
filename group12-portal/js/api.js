/*
 * API client. Every screen talks to the backend through this file only.
 * Demo mode routes calls to js/mock-backend.js. Real mode sends them to
 * API_BASE_URL + '/api' + path with the session cookie (credentials: 'include').
 */
(function () {
  'use strict';
  var CFG = window.G12_CONFIG || {};

  function ApiError(status, message, code) {
    this.name = 'ApiError';
    this.status = status;
    this.message = message;
    this.code = code || '';
  }
  ApiError.prototype = Object.create(Error.prototype);

  function unauthorized(path) {
    if (path.indexOf('/auth/') !== 0) window.dispatchEvent(new CustomEvent('g12:unauthorized'));
  }

  async function request(method, path, body) {
    if (CFG.USE_MOCK && window.G12_MOCK) {
      try {
        return await window.G12_MOCK.request(method, path, body);
      } catch (e) {
        var err = new ApiError(e.status || 500, e.message || 'Something went wrong.', e.code);
        if (err.status === 401) unauthorized(path);
        throw err;
      }
    }
    var res;
    try {
      res = await fetch((CFG.API_BASE_URL || '') + '/api' + path, {
        method: method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
    }
    var data = null;
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) {
      var e2 = new ApiError(res.status, (data && (data.message || data.error)) || 'Something went wrong. Try again.', data && data.code);
      if (res.status === 401) unauthorized(path);
      throw e2;
    }
    return data;
  }

  window.Api = {
    ApiError: ApiError,
    get: function (p) { return request('GET', p); },
    post: function (p, b) { return request('POST', p, b || {}); },
    patch: function (p, b) { return request('PATCH', p, b || {}); },
    put: function (p, b) { return request('PUT', p, b || {}); },
    del: function (p) { return request('DELETE', p); }
  };
})();
