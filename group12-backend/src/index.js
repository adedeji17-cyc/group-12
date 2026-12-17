require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { loadUser } = require('./middleware/auth');
const { ApiError } = require('./utils/errors');
const { processOverdue } = require('./services/overdue');

const authRoutes = require('./routes/auth');
const publicRoutes = require('./routes/public');
const usersRoutes = require('./routes/users');
const equipmentRoutes = require('./routes/equipment');
const bookingsRoutes = require('./routes/bookings');
const faultsRoutes = require('./routes/faults');
const miscRoutes = require('./routes/misc');

const app = express();
const PORT = process.env.PORT || 10000;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      const allowed = [FRONTEND_ORIGIN, 'http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5500', 'http://127.0.0.1:5500'];
      if (allowed.includes(origin) || process.env.NODE_ENV !== 'production') {
        return cb(null, true);
      }
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(loadUser);

// Light overdue sweep (every request is fine for demo scale; use cron in heavy production)
app.use(async (req, res, next) => {
  try {
    if (req.path.startsWith('/api') && req.method !== 'OPTIONS') {
      processOverdue().catch(() => {});
    }
  } catch (_) {}
  next();
});

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api', equipmentRoutes); // /laboratories, /equipment
app.use('/api/bookings', bookingsRoutes);
app.use('/api/faults', faultsRoutes);
app.use('/api', miscRoutes); // health, notifications, audit, settings, stats

// 404
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Not found.' });
});

// Error handler
app.use((err, req, res, next) => {
  if (err instanceof ApiError) {
    const body = { message: err.message };
    if (err.code) body.code = err.code;
    return res.status(err.status).json(body);
  }
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ message: 'Origin not allowed.' });
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong. Try again.' });
});

app.listen(PORT, () => {
  console.log(`Group 12 API listening on port ${PORT}`);
});

module.exports = app;
