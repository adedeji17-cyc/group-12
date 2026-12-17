/*
 * Group 12 Project Portal - runtime configuration.
 * This file is public. Never put passwords, tokens or database credentials here.
 */
window.G12_CONFIG = {
  APP_NAME: 'Group 12 Project Portal',

  // Base URL of the backend API service, with no trailing slash.
  // Example: 'https://group12-api.onrender.com'. Use '' when the API is served
  // from the same origin (for example through a Render rewrite rule on /api/*).
  API_BASE_URL: '',

  // true  = browser-only demo backend (js/mock-backend.js). Data lives in this browser only.
  // false = talk to the real backend at API_BASE_URL + '/api/...'.
  USE_MOCK: true,

  // true  = clean URLs such as /Adeshina and /Group-12-admin (needs the SPA rewrite in render.yaml).
  // false = hash URLs such as /#/Adeshina (works on any static host or file preview).
  PATH_ROUTING: true
};
