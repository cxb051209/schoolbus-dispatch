import { Router } from 'express';
import { db, nowLocal, waypointsOf } from '../db.js';
import { authRequired, isDriverActive, requireAdmin, requireDriver } from '../auth.js';
import { distanceToRoute, interpolateRoute } from '../geo.js';

export const tasksRouter = Router();

const threshold = () => Number(process.env.DEVIATION_THRESHOLD_M || 80);
const idOf = (v: string) => Number.parseInt(v, 10);

export function taskDetail(id: number): Record<string, unknown> | undefined {
  const row = db
    .prepare(
      `SELECT t.*,
        b.plate_no, b.model AS bus_model, b.capacity, b.qr_token,
        d.name AS driver_name, d.phone AS driver_phone,
        r.name AS route_name, r.waypoints_json, r.distance_km, r.estimated_minutes
       FROM tasks t
       JOIN buses b ON b.id = t.bus_id
       JOIN drivers d ON d.id = t.driver_id
       JOIN routes r ON r.id = t.route_id
       WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return undefined;
  const last = db
    .prepare('SELECT lat, lng, deviation, alarm, speed, recorded_at FROM tracking_points WHERE task_id=? ORDER BY id DESC LIMIT 1')
    .get(id) as Record<string, unknown> | undefined;
  return {
    ...row,
    waypoints: JSON.parse(String(row.waypoints_json)),
    waypoints_json: undefined,
    has_signature: Boolean(row.signature_data),
    last_position: last || null,
  };
}

function recordTracking(taskId: number, lat: number, lng: number, speed: number) {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
    | { id: number; route_id: number; status: string; deviation_count: number; task_no: string }
    | undefined;
  if (!task) return null;
  const deviation = Math.round(distanceToRoute({ lat, lng }, waypointsOf(task.route_id)));
  const isAlarm = deviation > threshold();
  const info = db
    .prepare('INSERT INTO tracking_points (task_id, lat, lng, deviation, alarm, speed) VALUES (?,?,?,?,?,?)')
    .run(taskId, lat, lng, deviation, isAlarm ? 1 : 0, speed);
  let alarmMessage = '';
  if (isAlarm) {
    alarmMessage = `校车偏离预设路线 ${deviation} 米，请及时核查`;
    db.prepare(
      'INSERT INTO alarms (task_id, lat, lng, distance_m, message) VALUES (?,?,?,?,?)'
    ).run(taskId, lat, lng, deviation, alarmMessage);
    db.prepare('UPDATE tasks SET deviation_count = deviation_count + 1 WHERE id = ?').run(taskId);
  }
  return {
    point: { id: Number(info.lastInsertRowid), lat, lng, deviation, alarm: isAlarm ? 1 : 0, speed },
    deviation,
    alarm: isAlarm,
    alarmMessage,
  };
}

/* ---------------- 任务查询与统计 ---------------- */
tasksRouter.get('/', authRequired, (req, res) => {
  const { status, driver_id, route_id, keyword, limit } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];
  if (req.user!.role === 'driver') {
    where.push('t.driver_id = ?');
    params.push(req.user!.driverId);
  }
  if (status && status !== 'all') {
    where.push('t.status = ?');
    params.push(status);
  }
  if (driver_id && req.user!.role === 'admin') {
    where.push('t.driver_id = ?');
    params.push(driver_id);
  }
  if (route_id) {
    where.push('t.route_id = ?');
    params.push(route_id);
  }
  if (keyword) {
    where.push('(t.task_no LIKE ? OR b.plate_no LIKE ? OR d.name LIKE ? OR r.name LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }
  const sql = `
    SELECT t.*, b.plate_no, b.qr_token, d.name AS driver_name, r.name AS route_name,
      (SELECT COUNT(*) FROM alarms a WHERE a.task_id = t.id) AS alarm_records
    FROM tasks t
    JOIN buses b ON b.id = t.bus_id
    JOIN drivers d ON d.id = t.driver_id
    JOIN routes r ON r.id = t.route_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY t.planned_start DESC
    LIMIT ?`;
  params.push(Math.min(500, Number(limit) || 200));
  const items = db.prepare(sql).all(...params);
  res.json({ items });
});

tasksRouter.get('/analytics/summary', authRequired, (req, res) => {
  const scopeDriver = req.user!.role === 'driver' ? req.user!.driverId : null;
  const filter = scopeDriver ? 'WHERE driver_id = ?' : '';
  const args = scopeDriver ? [scopeDriver] : [];
  const statusRows = db
    .prepare(`SELECT status, COUNT(*) AS count FROM tasks ${filter} GROUP BY status`)
    .all(...args) as Array<{ status: string; count: number }>;
  const byDriver = db
    .prepare(
      `SELECT d.name, COUNT(t.id) AS total,
        SUM(CASE WHEN t.status='completed' THEN 1 ELSE 0 END) AS completed,
        SUM(t.deviation_count) AS deviations
       FROM drivers d LEFT JOIN tasks t ON t.driver_id = d.id
       GROUP BY d.id ORDER BY total DESC`
    )
    .all();
  const byRoute = db
    .prepare(
      `SELECT r.name, COUNT(t.id) AS total,
        SUM(CASE WHEN t.status='completed' THEN 1 ELSE 0 END) AS completed,
        SUM(t.deviation_count) AS deviations
       FROM routes r LEFT JOIN tasks t ON t.route_id = r.id
       GROUP BY r.id ORDER BY total DESC`
    )
    .all();
  const recentAlarms = db
    .prepare(
      `SELECT a.*, t.task_no, d.name AS driver_name, b.plate_no
       FROM alarms a JOIN tasks t ON t.id=a.task_id
       JOIN drivers d ON d.id=t.driver_id JOIN buses b ON b.id=t.bus_id
       ORDER BY a.id DESC LIMIT 20`
    )
    .all();
  const statusMap = Object.fromEntries(statusRows.map((r) => [r.status, r.count]));
  const total = statusRows.reduce((s, r) => s + r.count, 0);
  res.json({
    total,
    pending: statusMap.pending || 0,
    in_progress: statusMap.in_progress || 0,
    completed: statusMap.completed || 0,
    cancelled: statusMap.cancelled || 0,
    completion_rate: total ? Math.round(((statusMap.completed || 0) / total) * 100) : 0,
    alarm_total: (db.prepare('SELECT COUNT(*) AS c FROM alarms').get() as { c: number }).c,
    bus_total: (db.prepare('SELECT COUNT(*) AS c FROM buses').get() as { c: number }).c,
    driver_total: (db.prepare('SELECT COUNT(*) AS c FROM drivers').get() as { c: number }).c,
    route_total: (db.prepare('SELECT COUNT(*) AS c FROM routes').get() as { c: number }).c,
    by_driver: byDriver,
    by_route: byRoute,
    recent_alarms: recentAlarms,
  });
});

tasksRouter.get('/:id', authRequired, (req, res) => {
  const task = taskDetail(idOf(req.params.id));
  if (!task) {
    res.status(404).json({ error: '任务不存在' });
    return;
  }
  if (req.user!.role === 'driver' && Number(task.driver_id) !== req.user!.driverId) {
    res.status(403).json({ error: '无权查看其他司机的任务' });
    return;
  }
  const tracking = db
    .prepare('SELECT * FROM tracking_points WHERE task_id=? ORDER BY id')
    .all(task.id);
  const alarms = db.prepare('SELECT * FROM alarms WHERE task_id=? ORDER BY id DESC').all(task.id);
  res.json({ ...task, tracking, alarms });
});

/* ---------------- 任务创建与管理 ---------------- */
tasksRouter.post('/', authRequired, requireAdmin, (req, res) => {
  const { bus_id, driver_id, route_id, direction, planned_start, planned_end, notes } = req.body;
  if (!bus_id || !driver_id || !route_id || !planned_start || !planned_end) {
    res.status(400).json({ error: '校车、司机、路线、起始时间和结束时间为必填项' });
    return;
  }
  const bus = db.prepare("SELECT status FROM buses WHERE id=?").get(bus_id) as { status: string } | undefined;
  if (bus?.status === 'maintenance') {
    res.status(400).json({ error: '该车辆处于维修状态，不能分派任务' });
    return;
  }
  if (!isDriverActive(Number(driver_id))) {
    res.status(400).json({ error: '该司机已停用，不能分派任务' });
    return;
  }
  const taskNo = `SB${new Date().getFullYear()}${String(Date.now()).slice(-6)}`;
  const info = db
    .prepare(
      `INSERT INTO tasks (task_no, bus_id, driver_id, route_id, direction, planned_start, planned_end, notes)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .run(taskNo, bus_id, driver_id, route_id, direction || '接学生', planned_start, planned_end, notes || '');
  res.status(201).json({ id: Number(info.lastInsertRowid), task_no: taskNo, ...taskDetail(Number(info.lastInsertRowid)) });
});

tasksRouter.put('/:id', authRequired, requireAdmin, (req, res) => {
  const { bus_id, driver_id, route_id, direction, planned_start, planned_end, status, notes } = req.body;
  const id = idOf(req.params.id);
  const current = db.prepare('SELECT * FROM tasks WHERE id=?').get(id) as Record<string, unknown> | undefined;
  if (!current) {
    res.status(404).json({ error: '任务不存在' });
    return;
  }
  if (driver_id != null && Number(driver_id) !== Number(current.driver_id) && !isDriverActive(Number(driver_id))) {
    res.status(400).json({ error: '该司机已停用，不能改派任务' });
    return;
  }
  db.prepare(
    `UPDATE tasks SET bus_id=?, driver_id=?, route_id=?, direction=?, planned_start=?, planned_end=?, status=?, notes=? WHERE id=?`
  ).run(
    bus_id ?? current.bus_id,
    driver_id ?? current.driver_id,
    route_id ?? current.route_id,
    direction ?? current.direction,
    planned_start ?? current.planned_start,
    planned_end ?? current.planned_end,
    status ?? current.status,
    notes ?? current.notes,
    id
  );
  res.json({ ok: true, ...taskDetail(id) });
});

tasksRouter.delete('/:id', authRequired, requireAdmin, (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id=?').run(idOf(req.params.id));
  res.json({ ok: true });
});

/* ---------------- 司机端核心流程 ---------------- */
tasksRouter.post('/:id/verify', authRequired, requireDriver, (req, res) => {
  const id = idOf(req.params.id);
  const { qrToken } = req.body as { qrToken?: string };
  if (!qrToken) {
    res.status(400).json({ error: '请扫描或输入校车二维码' });
    return;
  }
  const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(id) as
    | { id: number; driver_id: number; bus_id: number; status: string }
    | undefined;
  if (!task) {
    res.status(404).json({ error: '任务不存在' });
    return;
  }
  if (task.driver_id !== req.user!.driverId) {
    res.status(403).json({ error: '只能认定分派给自己的任务' });
    return;
  }
  if (task.status !== 'pending') {
    res.status(400).json({ error: '当前任务状态不允许扫码认定' });
    return;
  }
  const bus = db.prepare('SELECT qr_token, plate_no FROM buses WHERE id=?').get(task.bus_id) as
    | { qr_token: string; plate_no: string }
    | undefined;
  if (!bus || bus.qr_token !== qrToken.trim()) {
    res.status(400).json({ error: '二维码与任务分配校车不匹配，请重新扫码' });
    return;
  }
  const now = nowLocal();
  db.prepare("UPDATE tasks SET status='in_progress', verified_at=? WHERE id=?").run(now, id);
  const wps = waypointsOf((db.prepare('SELECT route_id FROM tasks WHERE id=?').get(id) as { route_id: number }).route_id);
  const start = wps[0] || { lat: 22.54, lng: 113.94 };
  recordTracking(id, start.lat, start.lng, 0);
  res.json({ ok: true, message: `已认定 ${bus.plate_no} 接送任务，开始路线跟踪`, task: taskDetail(id) });
});

tasksRouter.post('/:id/tracking', authRequired, requireDriver, (req, res) => {
  const id = idOf(req.params.id);
  const { lat, lng, speed } = req.body;
  const task = db.prepare('SELECT driver_id, status FROM tasks WHERE id=?').get(id) as
    | { driver_id: number; status: string }
    | undefined;
  if (!task || task.driver_id !== req.user!.driverId) {
    res.status(403).json({ error: '无权上报此任务轨迹' });
    return;
  }
  if (task.status !== 'in_progress') {
    res.status(400).json({ error: '任务尚未开始或已结束' });
    return;
  }
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    res.status(400).json({ error: '经纬度格式错误' });
    return;
  }
  const result = recordTracking(id, Number(lat), Number(lng), Number(speed) || 0);
  res.json({ ok: true, ...result });
});

tasksRouter.post('/:id/simulate', authRequired, requireDriver, (req, res) => {
  const id = idOf(req.params.id);
  const { progress, offsetMeters } = req.body as { progress?: number; offsetMeters?: number };
  const task = db.prepare('SELECT driver_id, status, route_id FROM tasks WHERE id=?').get(id) as
    | { driver_id: number; status: string; route_id: number }
    | undefined;
  if (!task || task.driver_id !== req.user!.driverId) {
    res.status(403).json({ error: '无权操作此任务' });
    return;
  }
  if (task.status !== 'in_progress') {
    res.status(400).json({ error: '任务尚未开始或已结束' });
    return;
  }
  const wps = waypointsOf(task.route_id);
  const last = db
    .prepare('SELECT COUNT(*) AS c FROM tracking_points WHERE task_id=?')
    .get(id) as { c: number };
  const p = progress ?? Math.min(0.95, last.c / 20);
  const pos = interpolateRoute(wps, p, Number(offsetMeters) || 0);
  const result = recordTracking(id, pos.lat, pos.lng, 35);
  res.json({ ok: true, position: pos, progress: p, ...result });
});

tasksRouter.post('/:id/complete', authRequired, requireDriver, (req, res) => {
  const id = idOf(req.params.id);
  const { signature } = req.body as { signature?: string };
  const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(id) as
    | { id: number; driver_id: number; status: string }
    | undefined;
  if (!task || task.driver_id !== req.user!.driverId) {
    res.status(403).json({ error: '无权结束此任务' });
    return;
  }
  if (task.status !== 'in_progress') {
    res.status(400).json({ error: '只有进行中的任务可以签名结束' });
    return;
  }
  if (!signature || !signature.startsWith('data:image/png;base64,') || signature.length < 200) {
    res.status(400).json({ error: '必须手写签名后才能完成校车接送任务' });
    return;
  }
  const now = nowLocal();
  db.prepare("UPDATE tasks SET status='completed', completed_at=?, signature_data=? WHERE id=?").run(now, signature, id);
  res.json({ ok: true, message: '签名成功，任务已完成', task: taskDetail(id) });
});

tasksRouter.post('/:id/cancel', authRequired, requireAdmin, (req, res) => {
  const id = idOf(req.params.id);
  db.prepare("UPDATE tasks SET status='cancelled' WHERE id=? AND status='pending'").run(id);
  res.json({ ok: true });
});

/* ---------------- 轨迹与报警 ---------------- */
tasksRouter.get('/:id/tracking', authRequired, (req, res) => {
  const id = idOf(req.params.id);
  const task = db.prepare('SELECT driver_id FROM tasks WHERE id=?').get(id) as { driver_id: number } | undefined;
  if (!task) {
    res.status(404).json({ error: '任务不存在' });
    return;
  }
  if (req.user!.role === 'driver' && task.driver_id !== req.user!.driverId) {
    res.status(403).json({ error: '无权查看' });
    return;
  }
  res.json({ items: db.prepare('SELECT * FROM tracking_points WHERE task_id=? ORDER BY id').all(id) });
});

export const alarmsRouter = Router();
alarmsRouter.get('/', authRequired, (req, res) => {
  const where = req.user!.role === 'driver' ? 'WHERE t.driver_id = ?' : '';
  const params = req.user!.role === 'driver' ? [req.user!.driverId] : [];
  const items = db
    .prepare(
      `SELECT a.*, t.task_no, d.name AS driver_name, b.plate_no, r.name AS route_name
       FROM alarms a JOIN tasks t ON t.id=a.task_id
       JOIN drivers d ON d.id=t.driver_id JOIN buses b ON b.id=t.bus_id JOIN routes r ON r.id=t.route_id
       ${where} ORDER BY a.id DESC LIMIT 100`
    )
    .all(...params);
  res.json({ items });
});

alarmsRouter.post('/:id/resolve', authRequired, requireAdmin, (req, res) => {
  db.prepare('UPDATE alarms SET resolved=1 WHERE id=?').run(idOf(req.params.id));
  res.json({ ok: true });
});
