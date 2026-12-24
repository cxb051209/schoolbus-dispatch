import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';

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

const secret = () => process.env.JWT_SECRET || 'schoolbus-dispatch-dev-secret';

export function signToken(user: AuthUser): string {
  return jwt.sign(user, secret(), { expiresIn: '12h' });
}

export function authRequired(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    res.status(401).json({ error: '未登录或登录已过期' });
    return;
  }
  try {
    req.user = jwt.verify(token, secret()) as AuthUser;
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
