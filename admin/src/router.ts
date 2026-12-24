import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from './stores/auth';
import LoginView from './views/LoginView.vue';
import DashboardView from './views/DashboardView.vue';
import BusesView from './views/BusesView.vue';
import DriversView from './views/DriversView.vue';
import RoutesView from './views/RoutesView.vue';
import TasksView from './views/TasksView.vue';
import MonitorView from './views/MonitorView.vue';
import AnalyticsView from './views/AnalyticsView.vue';

const router = createRouter({
  history: createWebHistory('/'),
  routes: [
    { path: '/login', component: LoginView },
    { path: '/', component: DashboardView, meta: { title: '工作台' } },
    { path: '/buses', component: BusesView, meta: { title: '校车管理' } },
    { path: '/drivers', component: DriversView, meta: { title: '司机管理' } },
    { path: '/routes', component: RoutesView, meta: { title: '路线管理' } },
    { path: '/tasks', component: TasksView, meta: { title: '接送任务' } },
    { path: '/monitor', component: MonitorView, meta: { title: '运行监控' } },
    { path: '/analytics', component: AnalyticsView, meta: { title: '任务分析' } },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (to.path === '/login') return true;
  if (!auth.token) return '/login';
  if (!auth.user) await auth.restore();
  if (auth.user?.role === 'driver') {
    window.location.href = '/driver/';
    return false;
  }
  return true;
});

export default router;
