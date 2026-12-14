import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api, formatVnd } from '../services/api';
import { createRealtimeConnection } from '../services/realtime';
import { detectPortalScope, getStoredUser } from '../store/authStore';

interface DashboardSummary {
  totalRevenue: number;
  estimatedProfit: number;
  totalOrders: number;
  posOrders: number;
  onlineOrders: number;
  nearExpiryBatchCount: number;
  lowStockProductCount: number;
  branchRevenues: Array<{
    branchId: number;
    branchCode: string;
    branchName: string;
    totalOrders: number;
    posOrders: number;
    onlineOrders: number;
    revenue: number;
    estimatedProfit: number;
  }>;
  topProducts: Array<{
    productId: number;
    barcode: string;
    productName: string;
    totalQuantitySold: number;
    totalRevenue: number;
  }>;
}

export const DashboardPage: React.FC = () => {
  const isAdmin = detectPortalScope() === 'admin';
  const now = new Date();
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [reportMonth, setReportMonth] = useState<number>(now.getMonth() + 1);
  const [reportYear, setReportYear] = useState<number>(now.getFullYear());
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      api.get('/branches', { params: { includeInactive: true } }).then((res) => setBranches(res.data));
    }
  }, [isAdmin]);

  const fetchSummary = (showLoader = true) => {
    if (showLoader) setLoading(true);
    api
      .get('/reports/dashboard', {
        params: selectedBranchId ? { branchId: Number(selectedBranchId) } : {},
      })
      .then((res) => setData(res.data))
      .catch(console.error)
      .finally(() => {
        if (showLoader) setLoading(false);
      });
  };

  useEffect(() => {
    fetchSummary(true);
    const storeUser = getStoredUser('store');
    const disconnect = createRealtimeConnection({
      isAdmin,
      branchId: !isAdmin ? storeUser?.branchId || undefined : undefined,
      onOrderCreated: () => fetchSummary(false),
      onOrderStatusUpdated: () => fetchSummary(false),
    });
    return disconnect;
  }, [selectedBranchId, isAdmin]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await api.get('/reports/export-excel', {
        params: {
          year: reportYear,
          month: reportMonth,
          branchId: selectedBranchId ? Number(selectedBranchId) : undefined,
        },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `BaoCaoDoanhThu_${reportYear}_${String(reportMonth).padStart(2, '0')}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      alert('Không thể xuất báo cáo Excel.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-sm text-zinc-400">Đang tải dữ liệu...</div>;
  }

  if (!data) {
    return <div className="py-16 text-sm text-red-600">Không thể tải dữ liệu báo cáo.</div>;
  }

  const maxBranchRev = Math.max(...data.branchRevenues.map((b) => b.revenue), 1);
  const profitMargin =
    data.totalRevenue > 0 ? ((data.estimatedProfit / data.totalRevenue) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-8">
      {/* Clean Header + Filters + Excel Export */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Tổng quan hoạt động</h1>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-900"
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center bg-white border border-zinc-200 rounded-lg h-9 px-2 gap-1">
            <select
              value={reportMonth}
              onChange={(e) => setReportMonth(Number(e.target.value))}
              className="bg-transparent text-xs font-medium text-zinc-700 outline-none pr-1"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </select>
            <span className="text-zinc-300">/</span>
            <select
              value={reportYear}
              onChange={(e) => setReportYear(Number(e.target.value))}
              className="bg-transparent text-xs font-medium text-zinc-700 outline-none pl-1"
            >
              {[2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleExportExcel}
            disabled={exporting}
            className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            {exporting ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Pure Typographic KPI Strip — No decorative icons, no cluttered subtext */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-zinc-200/80 min-w-0">
          <p className="text-xs font-medium text-zinc-500">Tổng doanh thu</p>
          <p className="text-lg sm:text-2xl font-bold tracking-tight text-zinc-950 mt-2 break-words">
            {formatVnd(data.totalRevenue)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-zinc-200/80 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-xs font-medium text-zinc-500">Lợi nhuận gộp</p>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
              {profitMargin}%
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold tracking-tight text-zinc-950 mt-2 break-words">
            {formatVnd(data.estimatedProfit)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-zinc-200/80 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-xs font-medium text-zinc-500">Đơn hàng</p>
            <span className="text-[11px] text-zinc-400 font-medium">
              POS {data.posOrders} · Online {data.onlineOrders}
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold tracking-tight text-zinc-950 mt-2">{data.totalOrders}</p>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-zinc-200/80 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-xs font-medium text-zinc-500">Lô hàng cận hạn (≤7 ngày)</p>
            {data.lowStockProductCount > 0 && (
              <span className="text-[11px] text-zinc-400 font-medium">
                Sắp hết: {data.lowStockProductCount}
              </span>
            )}
          </div>
          <p className="text-lg sm:text-2xl font-bold tracking-tight text-amber-600 mt-2">
            {data.nearExpiryBatchCount}
          </p>
        </div>
      </div>

      {/* Branch Performance Table with Subtle Revenue Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-950">Hiệu suất theo chi nhánh</h2>
            <span className="text-xs text-zinc-400">{data.branchRevenues.length} cơ sở</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-sm text-left">
              <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                <tr>
                  <th className="px-4 sm:px-6 py-3">Chi nhánh</th>
                  <th className="px-3 sm:px-4 py-3 text-right whitespace-nowrap">POS</th>
                  <th className="px-3 sm:px-4 py-3 text-right whitespace-nowrap">Online</th>
                  <th className="px-4 sm:px-6 py-3 text-right whitespace-nowrap">Doanh thu</th>
                  <th className="px-4 sm:px-6 py-3 text-right whitespace-nowrap">Lợi nhuận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.branchRevenues.map((b) => {
                  const pct = Math.round((b.revenue / maxBranchRev) * 100);
                  return (
                    <tr key={b.branchId} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="px-4 sm:px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-zinc-400 shrink-0">
                            {b.branchCode}
                          </span>
                          <span className="font-medium text-zinc-900">{b.branchName}</span>
                        </div>
                        <div className="mt-2 h-1 w-full max-w-[180px] bg-zinc-100 rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                            className="h-full bg-zinc-900 rounded-full"
                          />
                        </div>
                      </td>
                      <td className="px-3 sm:px-4 py-4 text-right text-zinc-600 whitespace-nowrap">{b.posOrders}</td>
                      <td className="px-3 sm:px-4 py-4 text-right text-zinc-600 whitespace-nowrap">{b.onlineOrders}</td>
                      <td className="px-4 sm:px-6 py-4 text-right font-semibold text-zinc-950 whitespace-nowrap">
                        {formatVnd(b.revenue)}
                      </td>
                      <td className="px-4 sm:px-6 py-4 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {formatVnd(b.estimatedProfit)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Products */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-950">Sản phẩm chủ lực</h2>
            <span className="text-xs text-zinc-400">Top {data.topProducts.length}</span>
          </div>
          <div className="divide-y divide-zinc-100">
            {data.topProducts.map((p, idx) => (
              <div
                key={p.productId}
                className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/70 transition-colors"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="text-xs font-mono text-zinc-400 w-4 shrink-0">{idx + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 truncate">{p.productName}</p>
                    <p className="text-[11px] text-zinc-400 font-mono">
                      {p.barcode} · Đã bán {p.totalQuantitySold}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-zinc-950 shrink-0">
                  {formatVnd(p.totalRevenue)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
