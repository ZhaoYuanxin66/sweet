export interface GeoWeatherResult {
  lat: number;
  lng: number;
  city: string;
  weatherText: string;
  tempC: number;
}

function mapWeatherCode(code: number): string {
  if (code === 0) return '☀️ 晴朗';
  if (code <= 3) return '⛅ 多云';
  if (code <= 48) return '🌫️ 有雾';
  if (code <= 57) return '🌦️ 毛毛雨';
  if (code <= 67) return '🌧️ 下雨';
  if (code <= 77) return '❄️ 下雪';
  if (code <= 82) return '🌧️ 阵雨';
  if (code <= 99) return '⛈️ 雷阵雨';
  return '🌤️ 微风';
}

export async function fetchWeatherForCoords(lat: number, lng: number): Promise<{ weatherText: string; tempC: number }> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,weather_code&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('天气获取失败');
  const data = (await res.json()) as {
    current?: { temperature_2m?: number; weather_code?: number };
  };
  return {
    tempC: Math.round(data.current?.temperature_2m ?? 20),
    weatherText: mapWeatherCode(data.current?.weather_code ?? 0)
  };
}

export async function reverseGeocodeCity(lat: number, lng: number): Promise<string> {
  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&localityLanguage=zh`;
  const res = await fetch(url);
  if (!res.ok) return '我的城市';
  const data = (await res.json()) as {
    city?: string;
    locality?: string;
    principalSubdivision?: string;
  };
  return data.city || data.locality || data.principalSubdivision || '我的城市';
}

export function getQuickGpsCoords(timeoutMs = 5000): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60 * 1000 }
    );
  });
}

export function locateAndFetchWeather(): Promise<GeoWeatherResult> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('当前设备不支持定位'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const [city, weather] = await Promise.all([
            reverseGeocodeCity(lat, lng).catch(() => '当前位置'),
            fetchWeatherForCoords(lat, lng).catch(() => ({ weatherText: '🌤️ 晴', tempC: 22 }))
          ]);
          resolve({
            lat,
            lng,
            city,
            weatherText: weather.weatherText,
            tempC: weather.tempC
          });
        } catch (err) {
          reject(err);
        }
      },
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 }
    );
  });
}

export function formatDaysBetween(fromDateStr: string, toDateStr: string): number {
  const from = new Date(`${fromDateStr}T00:00:00`);
  const to = new Date(`${toDateStr}T00:00:00`);
  return Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

export function todayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
