import { defineStore } from 'pinia';
import { api, clearToken, getToken, setToken } from '../lib/api';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: getToken(),
    user: null as { id: number; username: string; role: string; displayName: string; driverId: number | null } | null,
  }),
  getters: {
    isLoggedIn: (s) => Boolean(s.token),
  },
  actions: {
    async login(username: string, password: string) {
      const data = await api<{ token: string; user: any }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      this.token = data.token;
      this.user = data.user;
      setToken(data.token);
      return data.user;
    },
    async restore() {
      if (!this.token) return null;
      try {
        const data = await api<{ user: any }>('/auth/me');
        this.user = data.user;
        return data.user;
      } catch {
        this.logout();
        return null;
      }
    },
    logout() {
      this.token = '';
      this.user = null;
      clearToken();
    },
  },
});
