import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
} from 'lucide-react';
import {
  buildGoogleMapCoordsEmbedUrl,
  buildGoogleMapsDirectionsUrl,
  calcDistanceKm,
  estimateTravelMinutes,
  formatDistance,
} from '../utils/maps';

interface BranchItem {
  id: number;
  code: string;
  name: string;
  address: string;
  phoneNumber?: string | null;
  latitude: number;
  longitude: number;
}

interface CustomerBranchMapProps {
  branches: BranchItem[];
  activeBranchId: number;
  initialFocusBranchId?: number | null;
  onSelectBranch: (branchId: number) => void;
}

export const CustomerBranchMap: React.FC<CustomerBranchMapProps> = ({
  branches,
  activeBranchId,
  initialFocusBranchId,
  onSelectBranch,
}) => {
  const [focusedBranchId, setFocusedBranchId] = useState<number>(
    initialFocusBranchId || activeBranchId || branches[0]?.id || 1
  );
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  useEffect(() => {
    if (initialFocusBranchId) {
      setFocusedBranchId(initialFocusBranchId);
    } else if (
      branches.length > 0 &&
      !branches.some((b) => b.id === focusedBranchId)
    ) {
      setFocusedBranchId(activeBranchId || branches[0].id);
    }
  }, [initialFocusBranchId, activeBranchId, branches]);

  const enrichedBranches = useMemo(() => {
    const mapped = branches.map((b) => {
      const distanceKm = userLocation
        ? calcDistanceKm(userLocation.lat, userLocation.lng, b.latitude, b.longitude)
        : null;
      return {
        ...b,
        distanceKm,
        travelMin: distanceKm !== null ? estimateTravelMinutes(distanceKm) : null,
      };
    });
    if (userLocation) {
      mapped.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }
    return mapped;
  }, [branches, userLocation]);

  const nearestBranchId = userLocation ? enrichedBranches[0]?.id ?? null : null;
  const focusedBranch =
    enrichedBranches.find((b) => b.id === focusedBranchId) ||
    enrichedBranches[0] ||
    null;

  const handleFindNearest = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Trình duyệt của bạn không hỗ trợ định vị GPS.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(coords);
        if (branches.length > 0) {
          const sorted = [...branches].sort(
            (a, b) =>
              calcDistanceKm(coords.lat, coords.lng, a.latitude, a.longitude) -
              calcDistanceKm(coords.lat, coords.lng, b.latitude, b.longitude)
          );
          if (sorted[0]) setFocusedBranchId(sorted[0].id);
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Vui lòng cấp quyền vị trí trên trình duyệt để tìm siêu thị gần nhất.');
        } else {
          setGeoError('Không lấy được tọa độ GPS hiện tại. Vui lòng thử lại.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <MapPin className="w-4 h-4" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-950">
            Bản đồ hệ thống WinMart Đà Nẵng
          </h2>
        </div>

        <button
          type="button"
          onClick={handleFindNearest}
          disabled={locating}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 hover:bg-rose-600 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span>{locating ? 'Đang định vị GPS...' : 'Tìm siêu thị gần tôi'}</span>
        </button>
      </div>

      {geoError && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
          {geoError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Branch Selector & Distance List */}
        <div className="lg:col-span-4 space-y-3">
          {enrichedBranches.map((b) => {
            const isFocused = focusedBranch?.id === b.id;
            const isActive = activeBranchId === b.id;
            const isNearest = nearestBranchId === b.id;

            return (
              <div
                key={b.id}
                onClick={() => setFocusedBranchId(b.id)}
                className={`p-4 rounded-2xl border transition cursor-pointer space-y-2.5 ${
                  isFocused
                    ? 'bg-white border-slate-900 shadow-md'
                    : 'bg-white border-slate-200/80 hover:border-slate-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold">
                      {b.code}
                    </span>
                    {isNearest && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        Gần bạn nhất
                      </span>
                    )}
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" /> Đang chọn
                      </span>
                    )}
                  </div>

                  {b.distanceKm !== null && (
                    <span className="text-xs font-extrabold text-emerald-700 shrink-0">
                      {formatDistance(b.distanceKm)} · ~{b.travelMin} phút
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-950">{b.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{b.address}</p>
                  {b.phoneNumber && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-1 font-mono">
                      <Phone className="w-3 h-3" /> {b.phoneNumber}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBranch(b.id);
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-800'
                    }`}
                  >
                    {isActive ? 'Đang mua tại đây' : 'Chọn mua sắm'}
                  </button>

                  <a
                    href={buildGoogleMapsDirectionsUrl(b.latitude, b.longitude, userLocation)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 hover:border-slate-900 text-xs font-semibold text-slate-700 transition"
                  >
                    <Navigation className="w-3.5 h-3.5 text-rose-600" />
                    Chỉ đường
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Embedded Google Maps Frame */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          {focusedBranch ? (
            <>
              <div className="h-[440px] sm:h-[480px] bg-slate-100 relative">
                <iframe
                  title={`Google Maps - ${focusedBranch.name}`}
                  src={buildGoogleMapCoordsEmbedUrl(
                    focusedBranch.latitude,
                    focusedBranch.longitude
                  )}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>

              <div className="p-4 sm:p-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-rose-600">
                      {focusedBranch.code}
                    </span>
                    <h3 className="text-sm font-bold text-slate-950 truncate">
                      {focusedBranch.name}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {focusedBranch.address}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBranch(focusedBranch.id)}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-rose-600 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    Chọn chi nhánh này
                  </button>
                  <a
                    href={buildGoogleMapsDirectionsUrl(
                      focusedBranch.latitude,
                      focusedBranch.longitude,
                      userLocation
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:border-slate-900 text-xs font-semibold text-slate-800 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Chỉ đường trên Google Maps
                  </a>
                </div>
              </div>
            </>
          ) : (
            <div className="h-[460px] flex items-center justify-center text-sm text-slate-400">
              Chưa có dữ liệu chi nhánh để hiển thị bản đồ.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
