import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.js';

export type Role = 'admin' | 'driver';

export interface AuthUser {
  id: number;
  username: string;
  role: Role;
  displayName: string;
  driverId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// 多实例无状态部署时平台可能给每个实例注入不同的随机 JWT_SECRET，
// 导致 A 实例签发的 token 在 B 实例校验失败。课程演示统一使用共享密钥；
// 正式生产环境请为所有实例配置同一个 JWT_SECRET。
const secret = () => 'schoolbus-dispatch-shared-secret-2026';

export function signToken(user: AuthUser): string {
  return jwt.sign(user, secret(), { expiresIn: '12h' });
}

/** 司机是否处于在岗状态：停用后禁止登录、操作与分派新任务 */
export function isDriverActive(driverId: number | null): boolean {
  if (!driverId) return false;
  const row = db.prepare('SELECT status FROM drivers WHERE id=?').get(driverId) as { status: string } | undefined;
  return row?.status === 'active';
}

export function authRequired(req: Request, res: Response, next: NextFunction): void {
  // 部分反向代理会占用 Authorization 头，优先读取独立的 X-Auth-Token
  const custom = (req.headers['x-auth-token'] as string) || '';
  const header = custom ? `Bearer ${custom}` : (req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    res.status(401).json({ error: '未登录或登录已过期' });
    return;
  }
  try {
    const user = jwt.verify(token, secret()) as AuthUser;
    if (user.role === 'driver' && user.driverId && !isDriverActive(user.driverId)) {
      res.status(401).json({ error: '司机账号已停用，请联系管理员' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: '令牌无效或已过期，请重新登录' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: '未登录' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: '仅管理员可执行此操作' });
    return;
  }
  next();
}

export function requireDriver(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: '未登录' });
    return;
  }
  if (req.user.role !== 'driver' || !req.user.driverId) {
    res.status(403).json({ error: '仅司机可执行此操作' });
    return;
  }
  next();
}
