import { Router } from 'express';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { db, waypointsOf, type Waypoint } from '../db.js';
import { authRequired, requireAdmin } from '../auth.js';

export const busesRouter = Router();
export const driversRouter = Router();
export const routesRouter = Router();

function num(id: string): number {
  return Number.parseInt(id, 10);
}

/* ---------------- 校车管理 ---------------- */
busesRouter.get('/', authRequired, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT b.*, (SELECT COUNT(*) FROM tasks t WHERE t.bus_id = b.id AND t.status = 'in_progress') AS active_tasks
       FROM buses b ORDER BY b.id`
    )
    .all();
  res.json({ items: rows });
});

busesRouter.get('/:id/qr', authRequired, async (req, res) => {
  const bus = db.prepare('SELECT * FROM buses WHERE id = ?').get(num(req.params.id)) as
    | { id: number; plate_no: string; qr_token: string }
    | undefined;
  if (!bus) {
    res.status(404).json({ error: '校车不存在' });
    return;
  }
  const qr = await QRCode.toDataURL(bus.qr_token, { width: 260, margin: 1 });
  res.json({ qrToken: bus.qr_token, plateNo: bus.plate_no, qr });
});

busesRouter.post('/', authRequired, requireAdmin, (req, res) => {
  const { plate_no, model, capacity, status } = req.body;
  if (!plate_no || !model || !capacity) {
    res.status(400).json({ error: '车牌号、车型和核载人数为必填项' });
    return;
  }
  const qrToken = `SB-BUS-${Date.now().toString(36).toUpperCase()}`;
  try {
    const info = db
      .prepare('INSERT INTO buses (plate_no, model, capacity, qr_token, status) VALUES (?,?,?,?,?)')
      .run(plate_no, model, Number(capacity), qrToken, status || 'normal');
    res.status(201).json({ id: info.lastInsertRowid, qrToken });
  } catch {
    res.status(409).json({ error: '车牌号已存在' });
  }
});

busesRouter.put('/:id', authRequired, requireAdmin, (req, res) => {
  const { plate_no, model, capacity, status } = req.body;
  try {
    const info = db
      .prepare('UPDATE buses SET plate_no=?, model=?, capacity=?, status=? WHERE id=?')
      .run(plate_no, model, Number(capacity), status || 'normal', num(req.params.id));
    if (!info.changes) {
      res.status(404).json({ error: '校车不存在' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: '车牌号已存在或参数错误' });
  }
});

busesRouter.delete('/:id', authRequired, requireAdmin, (req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE bus_id = ?').get(num(req.params.id)) as { c: number };
  if (used.c > 0) {
    res.status(409).json({ error: '该车已关联接送任务，不能删除' });
    return;
  }
  db.prepare('DELETE FROM buses WHERE id = ?').run(num(req.params.id));
  res.json({ ok: true });
});

/* ---------------- 司机管理 ---------------- */
driversRouter.get('/', authRequired, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT d.*, u.username,
        (SELECT COUNT(*) FROM tasks t WHERE t.driver_id = d.id) AS task_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_count
       FROM drivers d LEFT JOIN users u ON u.driver_id = d.id AND u.role = 'driver' ORDER BY d.id`
    )
    .all();
  res.json({ items: rows });
});

driversRouter.post('/', authRequired, requireAdmin, (req, res) => {
  const { name, phone, license_no, employee_no, status, username, password } = req.body;
  if (!name || !phone || !license_no || !employee_no || !username || !password) {
    res.status(400).json({ error: '姓名、手机号、驾驶证号、工号、登录账号和密码为必填项' });
    return;
  }
  const tx = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO drivers (name, phone, license_no, employee_no, status) VALUES (?,?,?,?,?)')
      .run(name, phone, license_no, employee_no, status || 'active');
    db.prepare(
      'INSERT INTO users (username, password_hash, role, display_name, driver_id) VALUES (?,?,?,?,?)'
    ).run(username, bcrypt.hashSync(String(password), 8), 'driver', name, Number(info.lastInsertRowid));
    return info.lastInsertRowid;
  });
  try {
    res.status(201).json({ id: tx() });
  } catch {
    res.status(409).json({ error: '工号或登录账号已存在' });
  }
});

driversRouter.put('/:id', authRequired, requireAdmin, (req, res) => {
  const { name, phone, license_no, employee_no, status } = req.body;
  try {
    const info = db
      .prepare('UPDATE drivers SET name=?, phone=?, license_no=?, employee_no=?, status=? WHERE id=?')
      .run(name, phone, license_no, employee_no, status || 'active', num(req.params.id));
    if (!info.changes) {
      res.status(404).json({ error: '司机不存在' });
      return;
    }
    db.prepare("UPDATE users SET display_name=? WHERE driver_id=? AND role='driver'").run(name, num(req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: '工号已存在或参数错误' });
  }
});

driversRouter.delete('/:id', authRequired, requireAdmin, (req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE driver_id = ?').get(num(req.params.id)) as { c: number };
  if (used.c > 0) {
    res.status(409).json({ error: '该司机已关联接送任务，不能删除' });
    return;
  }
  db.prepare("DELETE FROM users WHERE driver_id=? AND role='driver'").run(num(req.params.id));
  db.prepare('DELETE FROM drivers WHERE id = ?').run(num(req.params.id));
  res.json({ ok: true });
});

/* ---------------- 路线管理 ---------------- */
function normalizeWaypoints(raw: unknown): Waypoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((w) => ({ name: String(w.name || '途经点'), lat: Number(w.lat), lng: Number(w.lng) }))
    .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lng));
}

routesRouter.get('/', authRequired, (_req, res) => {
  const rows = db.prepare('SELECT * FROM routes ORDER BY id').all() as Array<Record<string, unknown>>;
  res.json({
    items: rows.map((r) => ({ ...r, waypoints: JSON.parse(String(r.waypoints_json)), waypoints_json: undefined })),
  });
});

routesRouter.get('/:id', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM routes WHERE id = ?').get(num(req.params.id)) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: '路线不存在' });
    return;
  }
  res.json({ ...row, waypoints: JSON.parse(String(row.waypoints_json)), waypoints_json: undefined });
});

routesRouter.post('/', authRequired, requireAdmin, (req, res) => {
  const { name, description, waypoints, distance_km, estimated_minutes } = req.body;
  const wps = normalizeWaypoints(waypoints);
  if (!name || wps.length < 2) {
    res.status(400).json({ error: '路线名称必填，且至少需要 2 个途经点' });
    return;
  }
  const info = db
    .prepare('INSERT INTO routes (name, description, waypoints_json, distance_km, estimated_minutes) VALUES (?,?,?,?,?)')
    .run(name, description || '', JSON.stringify(wps), Number(distance_km) || 0, Number(estimated_minutes) || 30);
  res.status(201).json({ id: info.lastInsertRowid });
});

routesRouter.put('/:id', authRequired, requireAdmin, (req, res) => {
  const { name, description, waypoints, distance_km, estimated_minutes } = req.body;
  const wps = normalizeWaypoints(waypoints);
  if (!name || wps.length < 2) {
    res.status(400).json({ error: '路线名称必填，且至少需要 2 个途经点' });
    return;
  }
  const info = db
    .prepare('UPDATE routes SET name=?, description=?, waypoints_json=?, distance_km=?, estimated_minutes=? WHERE id=?')
    .run(name, description || '', JSON.stringify(wps), Number(distance_km) || 0, Number(estimated_minutes) || 30, num(req.params.id));
  if (!info.changes) {
    res.status(404).json({ error: '路线不存在' });
    return;
  }
  res.json({ ok: true });
});

routesRouter.delete('/:id', authRequired, requireAdmin, (req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE route_id = ?').get(num(req.params.id)) as { c: number };
  if (used.c > 0) {
    res.status(409).json({ error: '该路线已关联接送任务，不能删除' });
    return;
  }
  db.prepare('DELETE FROM routes WHERE id = ?').run(num(req.params.id));
  res.json({ ok: true });
});

export { waypointsOf };
