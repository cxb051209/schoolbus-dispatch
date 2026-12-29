import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, initDb } from './db.js';
import { authRequired } from './auth.js';
import { runAgent } from './agent.js';
import { authRouter } from './routes/auth.js';
import { busesRouter, driversRouter, routesRouter } from './routes/resources.js';
import { tasksRouter, alarmsRouter } from './routes/tasks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

initDb();

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'schoolbus-dispatch', time: new Date().toISOString() }));
app.use('/api/auth', authRouter);
app.use('/api/buses', busesRouter);
app.use('/api/drivers', driversRouter);
app.use('/api/routes', routesRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/alarms', alarmsRouter);

app.post('/api/agent/query', authRequired, async (req, res) => {
  const question = String(req.body?.question || '').trim();
  if (!question) {
    res.status(400).json({ error: '请输入查询问题' });
    return;
  }
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
  try {
    const result = await runAgent(question, token, PORT, req.user!, req.headers.cookie || '');
    db.prepare('INSERT INTO agent_logs (user_id, question, answer, tool_calls_json) VALUES (?,?,?,?)').run(
      req.user!.id,
      question,
      result.answer,
      JSON.stringify(result.toolCalls)
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: '智能查询失败：' + (err as Error).message });
  }
});

app.get('/api/agent/logs', authRequired, (req, res) => {
  const where = req.user!.role === 'driver' ? 'WHERE user_id = ?' : '';
  const params = req.user!.role === 'driver' ? [req.user!.id] : [];
  res.json({ items: db.prepare(`SELECT * FROM agent_logs ${where} ORDER BY id DESC LIMIT 30`).all(...params) });
});

// 单端口部署：后台管理端 / 与 司机端 /driver/
const adminDist = path.join(root, 'admin', 'dist');
const driverDist = path.join(root, 'driver-h5', 'dist');

if (fs.existsSync(adminDist)) {
  app.use('/', express.static(adminDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/driver')) return next();
    res.sendFile(path.join(adminDist, 'index.html'));
  });
}
if (fs.existsSync(driverDist)) {
  app.use('/driver', express.static(driverDist));
  app.get('/driver/*', (_req, res) => res.sendFile(path.join(driverDist, 'index.html')));
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[server error]', err);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

app.listen(PORT, HOST, () => {
  console.log(`校车接送任务管理系统已启动: http://127.0.0.1:${PORT}`);
  console.log(`后台管理端: http://127.0.0.1:${PORT}/   司机端: http://127.0.0.1:${PORT}/driver/`);
});
