import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { authRequired, isDriverActive, signToken, type AuthUser } from '../auth.js';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: '请输入用户名和密码' });
    return;
  }
  const row = db
    .prepare('SELECT * FROM users WHERE username = ?')
    .get(username) as
    | { id: number; username: string; password_hash: string; role: 'admin' | 'driver'; display_name: string; driver_id: number | null }
    | undefined;
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: '用户名或密码错误' });
    return;
  }
  if (row.role === 'driver' && row.driver_id && !isDriverActive(row.driver_id)) {
    res.status(403).json({ error: '该司机已停用，无法登录，请联系管理员' });
    return;
  }
  const user: AuthUser = {
    id: row.id,
    username: row.username,
    role: row.role,
    displayName: row.display_name,
    driverId: row.driver_id,
  };
  res.json({ token: signToken(user), user });
});

authRouter.get('/me', authRequired, (req, res) => {
  res.json({ user: req.user });
});
