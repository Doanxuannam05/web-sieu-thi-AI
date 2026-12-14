export function calcDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function estimateTravelMinutes(km: number): number {
  return Math.max(2, Math.round((km / 28) * 60));
}

export function buildGoogleMapCoordsEmbedUrl(lat: number, lng: number): string {
  return `https://maps.google.com/maps?q=${lat},${lng}&hl=vi&z=16&output=embed`;
}

export function buildGoogleMapUserLocationEmbedUrl(lat: number, lng: number): string {
  return `https://maps.google.com/maps?q=${lat},${lng}&hl=vi&z=17&output=embed`;
}

export function buildGoogleMapRouteEmbedUrl(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): string {
  return `https://maps.google.com/maps?saddr=${originLat},${originLng}&daddr=${destLat},${destLng}&hl=vi&output=embed`;
}

export function buildGoogleMapAddressEmbedUrl(address: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(address)}&hl=vi&z=16&output=embed`;
}

export function buildGoogleMapsDirectionsUrl(
  destLat: number,
  destLng: number,
  origin?: { lat: number; lng: number } | null
): string {
  const base = `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=driving`;
  if (origin) {
    return `${base}&origin=${origin.lat},${origin.lng}`;
  }
  return base;
}

export function buildGoogleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export interface BrowserCoords {
  lat: number;
  lng: number;
  accuracy: number;
}

function requestPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const hardTimeoutMs = (options.timeout ?? 6000) + 1500;
    const guardTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject({ code: 3 });
    }, hardTimeoutMs);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guardTimer);
        resolve(pos);
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guardTimer);
        reject(err);
      },
      options
    );
  });
}

export async function getBrowserCurrentLocation(): Promise<BrowserCoords> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    throw new Error('Trình duyệt của bạn không hỗ trợ định vị GPS.');
  }
  if (!window.isSecureContext) {
    throw new Error('Định vị GPS yêu cầu kết nối HTTPS bảo mật.');
  }

  try {
    const pos = await requestPosition({
      enableHighAccuracy: true,
      timeout: 6000,
      maximumAge: 15000,
    });
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
    };
  } catch (err: any) {
    if (err?.code === 1) {
      throw new Error('PERMISSION_DENIED');
    }
    // Fallback to Wi-Fi / IP / cached positioning when high-accuracy GPS times out or fails indoors
    try {
      const fallbackPos = await requestPosition({
        enableHighAccuracy: false,
        timeout: 7000,
        maximumAge: 60000,
      });
      return {
        lat: fallbackPos.coords.latitude,
        lng: fallbackPos.coords.longitude,
        accuracy: Math.round(fallbackPos.coords.accuracy || 0),
      };
    } catch (fallbackErr: any) {
      if (fallbackErr?.code === 1) {
        throw new Error('PERMISSION_DENIED');
      }
      if (fallbackErr?.code === 3) {
        throw new Error('TIMEOUT');
      }
      throw new Error('POSITION_UNAVAILABLE');
    }
  }
}

export interface ReverseGeocodedPlace {
  fullAddress: string;
  shortAddress: string;
  district: string | null;
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<ReverseGeocodedPlace | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=vi`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    const addr = data?.address || {};
    const street = [addr.house_number, addr.road || addr.pedestrian || addr.residential]
      .filter(Boolean)
      .join(' ');
    const ward = addr.suburb || addr.quarter || addr.village || addr.neighbourhood || '';
    const district = addr.city_district || addr.county || addr.town || addr.district || null;
    const city = addr.city || addr.state || '';
    const parts = [street, ward, district, city].filter(Boolean);
    const shortParts = [street || ward, ward && street ? ward : null, district].filter(Boolean);

    return {
      fullAddress: parts.length > 0 ? parts.join(', ') : data?.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      shortAddress: shortParts.length > 0 ? shortParts.join(', ') : `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      district,
    };
  } catch {
    return null;
  }
}
