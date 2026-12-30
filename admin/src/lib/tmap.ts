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
    // libraries=service 启用逆地理编码，用于点击地图自动识别站点名称与地址
    script.src = hasUserKey
      ? `https://map.qq.com/api/gljs?v=1.exp&key=${encodeURIComponent(key)}&libraries=service`
      : 'https://map.qq.com/api/gljs?v=1.exp&libraries=service';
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

export interface PickAddress {
  name: string;
  address: string;
  poi: string;
  district: string;
}

/** 逆地理编码：点击地图坐标 → 地点名称与详细地址 */
export async function reverseGeocode(lat: number, lng: number): Promise<PickAddress | null> {
  const TMap = window.TMap;
  if (!TMap?.service?.Geocoder) return null;
  try {
    const geocoder = new TMap.service.Geocoder();
    const res = await geocoder.getAddress({ location: new TMap.LatLng(lat, lng) });
    const r = res?.result || res?.result?.result || res?.data?.result || res?.data?.[0]?.result || res?.data?.[0] || res?.data || {};
    const ref = r.address_reference || {};
    const address = String(r.address || r.formatted_addresses?.recommend || '');
    const poi = String(
      r.poi?.title || r.poi?.name || r.poi_name ||
      ref.famous_area?.title || ref.business_area?.title || ref.landmark_l2?.title || ''
    );
    const comp = r.address_component || {};
    const district = [comp.city || comp.province, comp.district].filter(Boolean).join('');
    const street = String(comp.street_number || comp.street || '');
    let name = poi || street || '';
    if (!name && address) {
      name = address.replace(/^.*?(省|市|区|县)/, '').slice(-16) || address.slice(-12);
    }
    return {
      name: name || `站点 ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      address: address || district,
      poi,
      district,
    };
  } catch {
    return null;
  }
}

export const dotIcon = (color: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="${color}" stroke="#ffffff" stroke-width="3"/></svg>`
  );
