import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 默认使用 server/data；云平台挂载持久卷时通过 DATA_DIR 指定卷目录
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(__dirname, '../data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'schoolbus.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/** 本地时间字符串 YYYY-MM-DD HH:mm:ss，与 SQLite datetime('now','localtime') 保持一致 */
export function nowLocal(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export interface Waypoint {
  name: string;
  lat: number;
  lng: number;
}

export function initDb(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','driver')),
      display_name TEXT NOT NULL,
      driver_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      license_no TEXT NOT NULL,
      employee_no TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS buses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plate_no TEXT NOT NULL UNIQUE,
      model TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      qr_token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'normal' CHECK(status IN ('normal','maintenance')),
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      waypoints_json TEXT NOT NULL,
      distance_km REAL NOT NULL DEFAULT 0,
      estimated_minutes INTEGER NOT NULL DEFAULT 30,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_no TEXT NOT NULL UNIQUE,
      bus_id INTEGER NOT NULL REFERENCES buses(id),
      driver_id INTEGER NOT NULL REFERENCES drivers(id),
      route_id INTEGER NOT NULL REFERENCES routes(id),
      direction TEXT NOT NULL DEFAULT '接学生' CHECK(direction IN ('接学生','送学生')),
      planned_start TEXT NOT NULL,
      planned_end TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','completed','cancelled')),
      verified_at TEXT,
      completed_at TEXT,
      signature_data TEXT,
      deviation_count INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS tracking_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      deviation REAL NOT NULL DEFAULT 0,
      alarm INTEGER NOT NULL DEFAULT 0,
      speed REAL NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS alarms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      distance_m REAL NOT NULL,
      message TEXT NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS agent_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      tool_calls_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_driver ON tasks(driver_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tracking_task ON tracking_points(task_id);
    CREATE INDEX IF NOT EXISTS idx_alarms_task ON alarms(task_id);
  `);

  const count = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
  if (count === 0) seed();
}

function seed(): void {
  const hash = (plain: string) => bcrypt.hashSync(plain, 8);
  const now = new Date();
  const fmt = (offsetMinutes: number) => nowLocal(new Date(now.getTime() + offsetMinutes * 60000));

  const routes: Array<{ name: string; description: string; waypoints: Waypoint[]; distance_km: number; estimated_minutes: number }> = [
    {
      name: '海岸城—南山实验学校线',
      description: '覆盖海岸城、后海、科技园片区，早间接送小学生',
      distance_km: 9.6,
      estimated_minutes: 32,
      waypoints: [
        { name: '海岸城发车点', lat: 22.5186, lng: 113.9348 },
        { name: '后海地铁站', lat: 22.5254, lng: 113.9436 },
        { name: '科技园中区', lat: 22.5389, lng: 113.9522 },
        { name: '南山实验学校', lat: 22.5471, lng: 113.9463 },
      ],
    },
    {
      name: '前海—桃源中学线',
      description: '前海自贸区至桃源片区，含 4 个固定停靠点',
      distance_km: 12.4,
      estimated_minutes: 40,
      waypoints: [
        { name: '前海港湾小学', lat: 22.5228, lng: 113.8992 },
        { name: '桂湾地铁站', lat: 22.5354, lng: 113.9075 },
        { name: '南头古城', lat: 22.5426, lng: 113.9218 },
        { name: '桃源中学', lat: 22.5563, lng: 113.9312 },
      ],
    },
    {
      name: '宝安中心—西乡实验学校线',
      description: '宝安中心区至西乡，覆盖大型住宅社区',
      distance_km: 10.8,
      estimated_minutes: 36,
      waypoints: [
        { name: '宝安中心站', lat: 22.5569, lng: 113.8846 },
        { name: '壹方城', lat: 22.5621, lng: 113.8899 },
        { name: '坪洲地铁站', lat: 22.5705, lng: 113.8839 },
        { name: '西乡实验学校', lat: 22.5788, lng: 113.8721 },
      ],
    },
  ];

  const insertRoute = db.prepare(
    'INSERT INTO routes (name, description, waypoints_json, distance_km, estimated_minutes) VALUES (?,?,?,?,?)'
  );
  routes.forEach((r) => insertRoute.run(r.name, r.description, JSON.stringify(r.waypoints), r.distance_km, r.estimated_minutes));

  const insertDriver = db.prepare(
    'INSERT INTO drivers (name, phone, license_no, employee_no, status) VALUES (?,?,?,?,?)'
  );
  const drivers = [
    ['张伟', '13800138001', '440300199001011234', 'DRV-001', 'active'],
    ['李强', '13800138002', '440300199203052345', 'DRV-002', 'active'],
    ['王芳', '13800138003', '440300199407123456', 'DRV-003', 'active'],
    ['赵敏', '13800138004', '440300198811204567', 'DRV-004', 'active'],
  ];
  drivers.forEach((d) => insertDriver.run(...d));

  const insertUser = db.prepare(
    'INSERT INTO users (username, password_hash, role, display_name, driver_id) VALUES (?,?,?,?,?)'
  );
  insertUser.run('admin', hash('admin123'), 'admin', '系统管理员', null);
  insertUser.run('driver1', hash('123456'), 'driver', '张伟', 1);
  insertUser.run('driver2', hash('123456'), 'driver', '李强', 2);
  insertUser.run('driver3', hash('123456'), 'driver', '王芳', 3);
  insertUser.run('driver4', hash('123456'), 'driver', '赵敏', 4);

  const insertBus = db.prepare(
    'INSERT INTO buses (plate_no, model, capacity, qr_token, status) VALUES (?,?,?,?,?)'
  );
  const buses = [
    ['粤B·D2101', '宇通 ZK6108', 45, 'SB-BUS-2026-001', 'normal'],
    ['粤B·D2102', '金龙 XMQ6110', 42, 'SB-BUS-2026-002', 'normal'],
    ['粤B·D2103', '宇通 ZK6805', 32, 'SB-BUS-2026-003', 'normal'],
    ['粤B·D2104', '比亚迪 K7', 38, 'SB-BUS-2026-004', 'maintenance'],
  ];
  buses.forEach((b) => insertBus.run(...b));

  const insertTask = db.prepare(`
    INSERT INTO tasks (task_no, bus_id, driver_id, route_id, direction, planned_start, planned_end,
      status, verified_at, completed_at, signature_data, deviation_count, notes)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const tasks = [
    ['SB20260001', 1, 1, 1, '接学生', fmt(-40), fmt(-5), 'completed', fmt(-39), fmt(-6), '', 0, '早班正常完成'],
    ['SB20260002', 2, 1, 2, '送学生', fmt(-10), fmt(50), 'in_progress', fmt(-9), null, '', 1, '当前执行中'],
    ['SB20260003', 3, 1, 3, '接学生', fmt(30), fmt(80), 'pending', null, null, '', 0, '待扫码认定'],
    ['SB20260004', 2, 2, 2, '接学生', fmt(-180), fmt(-130), 'completed', fmt(-178), fmt(-132), '', 0, '已完成'],
    ['SB20260005', 3, 3, 1, '送学生', fmt(-60), fmt(-10), 'completed', fmt(-58), fmt(-12), '', 2, '有 2 次偏离报警'],
    ['SB20260006', 1, 4, 3, '接学生', fmt(60), fmt(110), 'pending', null, null, '', 0, '待扫码认定'],
  ];
  tasks.forEach((t) => insertTask.run(...t));

  const insertPoint = db.prepare(
    'INSERT INTO tracking_points (task_id, lat, lng, deviation, alarm, speed, recorded_at) VALUES (?,?,?,?,?,?,?)'
  );
  const insertAlarm = db.prepare(
    'INSERT INTO alarms (task_id, lat, lng, distance_m, message, resolved, created_at) VALUES (?,?,?,?,?,?,?)'
  );
  const wp1 = routes[0].waypoints;
  const wp2 = routes[1].waypoints;
  // 任务 2 的轨迹（含 1 次偏离）
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const seg = Math.min(2, Math.floor(t * 3));
    const k = (t * 3) % 1;
    const lat = wp2[seg].lat + (wp2[seg + 1].lat - wp2[seg].lat) * k;
    const lng = wp2[seg].lng + (wp2[seg + 1].lng - wp2[seg].lng) * k;
    const isAlarm = i === 8;
    insertPoint.run(2, lat + (isAlarm ? 0.0018 : 0), lng + (isAlarm ? 0.0012 : 0), isAlarm ? 210 : 8, isAlarm ? 1 : 0, 32, fmt(-9 + i));
  }
  insertAlarm.run(2, wp2[2].lat + 0.0018, wp2[2].lng + 0.0012, 210, '校车偏离预设路线 210 米，请及时核查', 0, fmt(-2));
  // 任务 5 的历史偏离记录
  insertAlarm.run(5, wp1[1].lat + 0.002, wp1[1].lng - 0.001, 235, '校车偏离预设路线 235 米，请及时核查', 1, fmt(-40));
  insertAlarm.run(5, wp1[2].lat - 0.0018, wp1[2].lng + 0.0015, 194, '校车偏离预设路线 194 米，请及时核查', 1, fmt(-25));
}

export function waypointsOf(routeId: number): Waypoint[] {
  const row = db.prepare('SELECT waypoints_json FROM routes WHERE id = ?').get(routeId) as
    | { waypoints_json: string }
    | undefined;
  return row ? (JSON.parse(row.waypoints_json) as Waypoint[]) : [];
}
