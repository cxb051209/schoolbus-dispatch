declare global {
  interface Window {
    TMap?: any;
    _TMapSecurityConfig?: { serviceHost: string };
  }
}

const key = (import.meta.env.VITE_TMAP_KEY || '').trim();
const hasUserKey = Boolean(key) && !key.includes('Please apply for your own key');
let loading: Promise<any> | null = null;

/** 腾讯地图 GL JS 加载器：预览代理模式 / 部署自有 Key 模式 */
export function loadTMap(timeoutMs = 6000): Promise<any> {
  if (window.TMap) return Promise.resolve(window.TMap);
  if (loading) return loading;
  const previewHost = window._TMapSecurityConfig?.serviceHost || '';
  const hasPreviewProxy = previewHost.includes('/_TMapService/') && !previewHost.includes('__WB_');
  if (!hasUserKey && !hasPreviewProxy) {
    // 公网部署且未配置 Key：立即降级为路线拓扑图，避免请求无效的本地代理地址
    return Promise.reject(new Error('未配置腾讯地图 Key，使用路线拓扑图'));
  }
  loading = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('腾讯地图 SDK 加载超时')), timeoutMs);
    const script = document.createElement('script');
    script.src = hasUserKey
      ? `https://map.qq.com/api/gljs?v=1.exp&key=${encodeURIComponent(key)}`
      : 'https://map.qq.com/api/gljs?v=1.exp';
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      if (window.TMap) resolve(window.TMap);
      else reject(new Error('腾讯地图 SDK 未就绪'));
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error('腾讯地图 SDK 加载失败'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export const dotIcon = (color: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="${color}" stroke="#ffffff" stroke-width="3"/></svg>`
  );
