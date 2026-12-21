export function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistance(meters) {
  if (meters == null || Number.isNaN(meters)) return '距離未知';
  if (meters < 1000) return `${Math.round(meters)} 公尺`;
  return `${(meters / 1000).toFixed(meters >= 10000 ? 0 : 1)} 公里`;
}

export function estimateWalkMinutes(meters) {
  if (meters == null || Number.isNaN(meters)) return null;
  return Math.max(1, Math.round(meters / 80));
}

export function formatCoordinates(lat, lng) {
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

export function buildGoogleMapsDirectionsUrl(destLat, destLng, _destName, origin) {
  const params = new URLSearchParams({
    api: '1',
    destination: `${destLat},${destLng}`,
    travelmode: 'walking',
  });
  if (origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsSearchUrl(name, lat, lng) {
  const query = name ? `${name}` : `${lat},${lng}`;
  const params = new URLSearchParams({
    api: '1',
    query,
  });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function requestBrowserLocation(options = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('你的瀏覽器不支援定位功能，請直接在地圖上點擊設定目前位置。'));
      return;
    }

    const { enableHighAccuracy = true, timeout = 10000, maximumAge = 60000 } = options;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy || 0),
        });
      },
      (error) => {
        let message = '無法取得目前位置，你可以直接在地圖上點擊設定位置。';
        if (error.code === error.PERMISSION_DENIED) {
          message = '你已拒絕定位權限，或瀏覽器封鎖定位。沒關係，直接在地圖上點擊就能設定位置！';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          message = '目前無法偵測到 GPS 位置訊號，請改用地圖手動點選位置。';
        } else if (error.code === error.TIMEOUT) {
          message = '定位請求逾時，請重試一次或直接點擊地圖選擇位置。';
        }
        reject(new Error(message));
      },
      { enableHighAccuracy, timeout, maximumAge }
    );
  });
}
