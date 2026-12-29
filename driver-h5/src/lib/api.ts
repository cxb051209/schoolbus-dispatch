const TOKEN_KEY = 'schoolbus_driver_token';

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}
export function setToken(t: string): void {
  localStorage.setItem(TOKEN_KEY, t);
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers as Record<string, string>) };
  const token = getToken();
  if (token) { headers.Authorization = `Bearer ${token}`; headers['X-Auth-Token'] = token; }
  const resp = await fetch(`/api${path}`, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401 && token) {
      clearToken();
      alert(data.error || '登录已过期，请重新登录');
      location.href = '/driver/';
    }
    throw new Error(data.error || `请求失败 (${resp.status})`);
  }
  return data as T;
}

export const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: '待扫码认定', cls: 'bg-amber-50 text-amber-700 border border-amber-200' },
  in_progress: { label: '接送中', cls: 'bg-blue-50 text-blue-700 border border-blue-200' },
  completed: { label: '已完成', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  cancelled: { label: '已取消', cls: 'bg-slate-100 text-slate-500 border border-slate-200' },
};

export function fmtTime(v?: string | null): string {
  return v ? String(v).slice(5, 16) : '—';
}
