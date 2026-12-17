const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  login,
  changePassword,
  requestRecovery,
  confirmRecovery,
  destroySession,
} = require('../services/auth');
const { requireAuth, COOKIE_NAME, cookieOptions } = require('../middleware/auth');
const { meUser } = require('../utils/helpers');
const { log } = require('../services/audit');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again later.' },
});

router.use(authLimiter);

router.post('/login', async (req, res, next) => {
  try {
    const { portal, matric, firstName, password } = req.body || {};
    const result = await login({ portal, matric, firstName, password }, req);
    res.cookie(COOKIE_NAME, result.session.token, {
      ...cookieOptions(),
      expires: result.session.expiresAt,
    });
    await log(
      { id: result.user.id, fullName: result.user.fullName },
      'LOGIN',
      'user',
      result.user.id,
      `Portal: ${portal}`
    );
    res.json({ user: result.user, mustChangePassword: result.mustChangePassword });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    if (req.sessionToken) await destroySession(req.sessionToken);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: 0 });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: meUser(req.user) });
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const user = await changePassword(req.user, req.body || {});
    await log(req.user, 'PASSWORD_CHANGED', 'user', req.user.id, '');
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post('/recover/request', async (req, res, next) => {
  try {
    const result = await requestRecovery(req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/recover/confirm', async (req, res, next) => {
  try {
    const result = await confirmRecovery(req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
