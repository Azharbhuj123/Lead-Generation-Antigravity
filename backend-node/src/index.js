import express from 'express';
import cors from 'cors';
import { API_HOST, APP_VERSION, CORS_ORIGINS, NODE_API_PORT, validateDatabaseUrl } from './config.js';
import { bootstrapTenancySchema } from './db/tenancy.js';
import authRoutes from './routes/auth.js';
import leadsRoutes from './routes/leads.js';
import scrapeRoutes from './routes/scrape.js';
import v2Routes from './routes/v2.js';
import v3Routes from './routes/v3.js';

const app = express();

app.use(
  cors({
    origin: CORS_ORIGINS,
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

app.get('/', (_req, res) => {
  res.json({
    name: 'Growth OS API (Node)',
    version: APP_VERSION,
    docs: '/api/health',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', leadsRoutes);
app.use('/api', scrapeRoutes);
app.use('/api/v2', v2Routes);
app.use('/api/v3', v3Routes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ detail: err.message || 'Internal server error' });
});

async function start() {
  validateDatabaseUrl();
  await bootstrapTenancySchema();
  app.listen(NODE_API_PORT, API_HOST, () => {
    console.log(`Growth OS Node API http://${API_HOST}:${NODE_API_PORT} (shared PostgreSQL)`);
  });
}

start().catch((e) => {
  console.error('Failed to start Node API:', e.message);
  process.exit(1);
});
