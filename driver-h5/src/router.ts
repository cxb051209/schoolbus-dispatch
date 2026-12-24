import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from './lib/api';
import LoginView from './views/LoginView.vue';
import TasksView from './views/TasksView.vue';
import TaskDetailView from './views/TaskDetailView.vue';
import AiView from './views/AiView.vue';
import MineView from './views/MineView.vue';

const router = createRouter({
  history: createWebHistory('/driver/'),
  routes: [
    { path: '/login', component: LoginView },
    { path: '/', component: TasksView },
    { path: '/task/:id', component: TaskDetailView },
    { path: '/ai', component: AiView },
    { path: '/mine', component: MineView },
  ],
});

router.beforeEach((to) => {
  if (to.path === '/login') return true;
  if (!getToken()) return '/login';
  return true;
});

export default router;
