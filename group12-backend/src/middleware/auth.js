const { getUserFromSession } = require('../services/auth');
const { E } = require('../utils/errors');
const { hasPermission } = require('../utils/helpers');

const COOKIE_NAME = 'g12_session';

function cookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

async function loadUser(req, res, next) {
  try {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    req.user = token ? await getUserFromSession(token) : null;
    req.sessionToken = token || null;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) return next(E(401, 'Please sign in to continue.'));
  if (req.user.mustChangePassword) {
    const path = req.path || '';
    const allowed =
      path === '/auth/change-password' ||
      path === '/auth/me' ||
      path === '/auth/logout' ||
      path.endsWith('/auth/change-password') ||
      path.endsWith('/auth/me') ||
      path.endsWith('/auth/logout');
    if (!allowed) {
      return next(
        E(403, 'You must change your password before continuing.', 'PASSWORD_CHANGE_REQUIRED')
      );
    }
  }
  next();
}

function requirePermission(...keys) {
  return (req, res, next) => {
    if (!req.user) return next(E(401, 'Please sign in to continue.'));
    const ok = keys.some((k) => hasPermission(req.user, k));
    if (!ok) return next(E(403, 'You do not have permission to do that.'));
    next();
  };
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(E(401, 'Please sign in to continue.'));
    if (!roles.includes(req.user.role)) {
      return next(E(403, 'You do not have permission to do that.'));
    }
    next();
  };
}

module.exports = {
  COOKIE_NAME,
  cookieOptions,
  loadUser,
  requireAuth,
  requirePermission,
  requireRole,
};
