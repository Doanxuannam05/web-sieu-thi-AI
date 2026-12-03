import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, formatDate, formatVnd } from '../services/api';
import { createRealtimeConnection } from '../services/realtime';
import { UserProfile } from '../store/authStore';

export const InventoryPage: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [tab, setTab] = useState<'batches' | 'receipts' | 'audits' | 'history'>('batches');
  const [batches, setBatches] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [audits, setAudits] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [filterBranchId, setFilterBranchId] = useState<string>('');
  const [onlyNearExpiry, setOnlyNearExpiry] = useState(false);
  const [notice, setNotice] = useState('');
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  // Import / Goods Receipt modal
  const [showImport, setShowImport] = useState(false);
  const [importForm, setImportForm] = useState({
    branchId: user.branchId || 1,
    productId: 1,
    batchCode: `LOT-${Date.now().toString().slice(-6)}`,
    manufactureDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    importPrice: 35000,
    quantity: 30,
    supplierName: 'Công ty Nông sản Sạch Đà Lạt',
    documentNumber: `HD-${Date.now().toString().slice(-5)}`,
    note: '',
  });

  // Dispose / Transfer modal
  const [actionBatch, setActionBatch] = useState<any | null>(null);
  const [actionForm, setActionForm] = useState({
    transactionType: 4, // 4=DisposeExpired, 5=DisposeDamaged, 6=TransferOut
    quantity: 1,
    targetBranchId: 2,
    note: '',
  });

  // Audit state
  const [auditCounts, setAuditCounts] = useState<Record<number, number>>({});
  const [auditNote, setAuditNote] = useState('Kiểm kê định kỳ');

  const canManage = user.role === 'Admin' || user.role === 'StoreManager';

  const loadAll = async () => {
    const branchParam =
      user.role === 'Admin' && filterBranchId ? Number(filterBranchId) : undefined;

    const [bRes, pRes, brRes, tRes] = await Promise.all([
      api.get('/inventory/batches', {
        params: {
          branchId: branchParam,
          nearExpiryDays: onlyNearExpiry ? 7 : undefined,
        },
      }),
      api.get('/products'),
      api.get('/branches'),
      api.get('/inventory/transactions', { params: { branchId: branchParam } }),
    ]);

    setBatches(bRes.data);
    setProducts(pRes.data);
    setBranches(brRes.data);
    setTransactions(tRes.data);

    if (canManage) {
      const [aRes, rRes] = await Promise.all([
        api.get('/inventory/audits', { params: { branchId: branchParam } }),
        api.get('/inventory/receipts', { params: { branchId: branchParam } }),
      ]);
      setAudits(aRes.data);
      setReceipts(rRes.data);
    }
  };

  useEffect(() => {
    loadAll();
  }, [onlyNearExpiry, filterBranchId]);

  useEffect(() => {
    const disconnect = createRealtimeConnection({
      isAdmin: user.role === 'Admin',
      branchId: user.role !== 'Admin' ? user.branchId || undefined : undefined,
      onReceiptUpdated: () => loadAll(),
      onStockUpdated: () => loadAll(),
    });
    return disconnect;
  }, [user.role, user.branchId, onlyNearExpiry, filterBranchId]);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 5500);
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (user.role === 'Admin') {
        await api.post('/inventory/import', {
          ...importForm,
          branchId: Number(importForm.branchId),
          productId: Number(importForm.productId),
          importPrice: Number(importForm.importPrice),
          quantity: Number(importForm.quantity),
        });
        showTempNotice('Admin đã nhập trực tiếp lô hàng mới vào kho FEFO.');
      } else {
        const { data } = await api.post('/inventory/receipts', {
          branchId: Number(importForm.branchId),
          productId: Number(importForm.productId),
          batchCode: importForm.batchCode,
          manufactureDate: importForm.manufactureDate,
          expiryDate: importForm.expiryDate,
          importPrice: Number(importForm.importPrice),
          quantity: Number(importForm.quantity),
          supplierName: importForm.supplierName || null,
          documentNumber: importForm.documentNumber || null,
          note: importForm.note || null,
        });
        showTempNotice(
          `Đã lập phiếu nhập kho ${data.receiptCode}. Vui lòng chờ quản lý còn lại của chi nhánh kiểm tra và phê duyệt.`
        );
        setTab('receipts');
      }
      setShowImport(false);
      setImportForm((f) => ({
        ...f,
        batchCode: `LOT-${Date.now().toString().slice(-6)}`,
        documentNumber: `HD-${Date.now().toString().slice(-5)}`,
        note: '',
      }));
      loadAll();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Lập phiếu / nhập lô hàng thất bại.');
    }
  };

  const handleApproveReceipt = async (r: any) => {
    setReviewingId(r.id);
    try {
      await api.post(`/inventory/receipts/${r.id}/approve`, {
        reviewNote: 'Đã kiểm tra đủ chứng từ nhập kho và đồng ý nhập lô',
      });
      showTempNotice(`Đã duyệt phiếu ${r.receiptCode} và cộng ${r.quantity} sản phẩm vào kho FEFO.`);
      loadAll();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Phê duyệt phiếu nhập thất bại.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleRejectReceipt = async (r: any) => {
    const reason = window.prompt(`Nhập lý do từ chối phiếu ${r.receiptCode}:`, 'Sai lệch chứng từ / đơn giá');
    if (reason === null) return;
    setReviewingId(r.id);
    try {
      await api.post(`/inventory/receipts/${r.id}/reject`, {
        reviewNote: reason.trim() || 'Từ chối chứng từ nhập kho',
      });
      showTempNotice(`Đã từ chối phiếu nhập ${r.receiptCode}.`);
      loadAll();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Từ chối phiếu nhập thất bại.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleDisposeOrTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionBatch) return;
    try {
      await api.post('/inventory/dispose-or-transfer', {
        batchId: actionBatch.id,
        quantity: Number(actionForm.quantity),
        transactionType: Number(actionForm.transactionType),
        targetBranchId:
          Number(actionForm.transactionType) === 6 ? Number(actionForm.targetBranchId) : null,
        note: actionForm.note || null,
      });
      setActionBatch(null);
      loadAll();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Thao tác xuất kho thất bại.');
    }
  };

  const handleCreateAudit = async () => {
    const items = Object.entries(auditCounts).map(([batchId, actualQuantity]) => ({
      batchId: Number(batchId),
      actualQuantity: Number(actualQuantity),
      reason: 'Kiểm đếm thực tế',
    }));
    if (items.length === 0) {
      alert('Vui lòng nhập số lượng thực đếm ít nhất 1 lô hàng.');
      return;
    }
    const targetBranch =
      user.branchId || batches.find((b) => b.id === items[0].batchId)?.branchId || 1;
    try {
      await api.post('/inventory/audits', {
        branchId: targetBranch,
        note: auditNote,
        items,
      });
      setAuditCounts({});
      loadAll();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Tạo phiếu kiểm kho thất bại.');
    }
  };

  const handleFinalizeAudit = async (auditId: number) => {
    try {
      await api.post(`/inventory/audits/${auditId}/finalize`);
      loadAll();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Chốt phiếu thất bại.');
    }
  };

  const pendingReceiptCount = receipts.filter((r) => r.status === 'PendingApproval').length;

  return (
    <div className="space-y-6">
      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Kho hàng FEFO</h1>
          <div className="flex flex-wrap items-center gap-1 bg-zinc-100 p-1 rounded-lg">
            <button
              onClick={() => setTab('batches')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                tab === 'batches' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Lô tồn kho ({batches.length})
            </button>
            {canManage && (
              <button
                onClick={() => setTab('receipts')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === 'receipts' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <span>Phiếu nhập chờ duyệt</span>
                {pendingReceiptCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                    {pendingReceiptCount}
                  </span>
                )}
              </button>
            )}
            {canManage && (
              <button
                onClick={() => setTab('audits')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                  tab === 'audits' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                Kiểm kê ({audits.length})
              </button>
            )}
            <button
              onClick={() => setTab('history')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                tab === 'history' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Nhật ký xuất nhập
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user.role === 'Admin' && (
            <select
              value={filterBranchId}
              onChange={(e) => setFilterBranchId(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          )}

          {tab === 'batches' && (
            <button
              onClick={() => setOnlyNearExpiry(!onlyNearExpiry)}
              className={`h-9 px-3.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                onlyNearExpiry
                  ? 'border-amber-500 bg-amber-50 text-amber-800'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400'
              }`}
            >
              Cận hạn ≤7 ngày
            </button>
          )}

          {canManage && (
            <button
              onClick={() => setShowImport(true)}
              className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              {user.role === 'Admin' ? 'Nhập lô mới' : 'Lập phiếu nhập kho'}
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: BATCHES */}
      {tab === 'batches' && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                <tr>
                  <th className="px-6 py-3.5">Mã lô</th>
                  <th className="px-4 py-3.5">Chi nhánh</th>
                  <th className="px-4 py-3.5">Sản phẩm</th>
                  <th className="px-4 py-3.5">Hạn sử dụng</th>
                  <th className="px-4 py-3.5 text-right">Giá nhập</th>
                  <th className="px-4 py-3.5 text-right">Tồn khả dụng</th>
                  <th className="px-4 py-3.5">Trạng thái</th>
                  {canManage && <th className="px-6 py-3.5 text-right">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs font-semibold text-zinc-600">
                      {b.batchCode}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-500">{b.branchName}</td>
                    <td className="px-4 py-3.5 font-medium text-zinc-950">{b.productName}</td>
                    <td className="px-4 py-3.5 text-xs text-zinc-600">
                      {formatDate(b.expiryDate)}{' '}
                      <span className="text-zinc-400">({b.daysUntilExpiry} ngày)</span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs text-zinc-500">
                      {formatVnd(b.importPrice)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-zinc-950">
                      {b.quantityRemaining}
                    </td>
                    <td className="px-4 py-3.5">
                      {b.isExpired ? (
                        <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[11px] font-semibold">
                          Hết hạn
                        </span>
                      ) : b.isNearExpiry ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold">
                          Cận hạn
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[11px] font-medium">
                          Ổn định
                        </span>
                      )}
                    </td>
                    {canManage && (
                      <td className="px-6 py-3.5 text-right">
                        {b.quantityRemaining > 0 && (
                          <button
                            onClick={() => {
                              const otherBranch = branches.find((br) => br.id !== b.branchId);
                              setActionBatch(b);
                              setActionForm({
                                transactionType: b.isExpired ? 4 : 6,
                                quantity: 1,
                                targetBranchId: otherBranch?.id || b.branchId,
                                note: '',
                              });
                            }}
                            className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 cursor-pointer"
                          >
                            Xuất / Chuyển
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DUAL-APPROVAL GOODS RECEIPTS */}
      {tab === 'receipts' && canManage && (
        <div className="space-y-3">
          {receipts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-12 text-center text-xs text-zinc-400">
              Chưa có phiếu nhập kho nào.
            </div>
          ) : (
            receipts.map((r) => {
              const isCreator = r.createdByUserId === user.id;
              const isPending = r.status === 'PendingApproval';
              return (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-zinc-200/80 p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-[280px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950">{r.receiptCode}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isPending
                            ? 'bg-amber-50 text-amber-700'
                            : r.status === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {isPending ? 'Chờ quản lý duyệt' : r.status === 'Approved' ? 'Đã duyệt & Nhập kho' : 'Từ chối'}
                      </span>
                      <span className="text-xs text-zinc-400">· {r.branchName}</span>
                    </div>

                    <p className="text-sm font-semibold text-zinc-950">
                      {r.productName} — SL: {r.quantity} · Giá nhập: {formatVnd(r.importPrice)} · Lô{' '}
                      <span className="font-mono text-xs text-zinc-600">{r.batchCode}</span>
                    </p>

                    <p className="text-xs text-zinc-500">
                      HSD: {formatDate(r.expiryDate)}
                      {r.supplierName ? ` · NCC: ${r.supplierName}` : ''}
                      {r.documentNumber ? ` · CT: ${r.documentNumber}` : ''}
                    </p>

                    <p className="text-xs text-zinc-500">
                      Người lập: <b className="text-zinc-800">{r.createdByName}</b>{' '}
                      {r.createdByUsername ? <span className="font-mono text-zinc-400">({r.createdByUsername})</span> : null}
                      {r.approvedByName && (
                        <>
                          {' '}· Người duyệt: <b className="text-zinc-800">{r.approvedByName}</b>{' '}
                          {r.approvedByUsername ? <span className="font-mono text-zinc-400">({r.approvedByUsername})</span> : null}
                        </>
                      )}
                    </p>

                    {r.note && <p className="text-xs text-zinc-400">Ghi chú lập: {r.note}</p>}
                    {r.reviewNote && <p className="text-xs text-zinc-600">Ghi chú duyệt: {r.reviewNote}</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isPending ? (
                      isCreator ? (
                        <span className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                          Chờ quản lý còn lại duyệt
                        </span>
                      ) : (
                        <>
                          <button
                            onClick={() => handleRejectReceipt(r)}
                            disabled={reviewingId === r.id}
                            className="px-3.5 py-2 rounded-lg border border-zinc-200 hover:border-red-600 hover:text-red-600 text-xs font-semibold text-zinc-600 transition cursor-pointer disabled:opacity-50"
                          >
                            Từ chối
                          </button>
                          <button
                            onClick={() => handleApproveReceipt(r)}
                            disabled={reviewingId === r.id}
                            className="px-4 py-2 rounded-lg bg-zinc-950 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            {reviewingId === r.id ? 'Đang xử lý...' : 'Duyệt & Nhập kho'}
                          </button>
                        </>
                      )
                    ) : (
                      <span className="text-xs text-zinc-400">
                        {r.reviewedAt ? formatDate(r.reviewedAt) : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: AUDITS */}
      {tab === 'audits' && canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-3">
              <input
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="Ghi chú đợt kiểm kho..."
                className="flex-1 text-xs border border-zinc-200 rounded-lg px-3 py-2 outline-none focus:border-zinc-900"
              />
              <button
                onClick={handleCreateAudit}
                className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
              >
                Lập phiếu kiểm kê
              </button>
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] font-semibold text-zinc-400 uppercase border-b border-zinc-100 sticky top-0 bg-white">
                  <tr>
                    <th className="px-5 py-3">Mã lô</th>
                    <th className="px-4 py-3">Sản phẩm</th>
                    <th className="px-4 py-3 text-right">Tồn máy</th>
                    <th className="px-5 py-3 text-right">Thực đếm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {batches.slice(0, 25).map((b) => (
                    <tr key={b.id}>
                      <td className="px-5 py-2.5 font-mono text-zinc-500">{b.batchCode}</td>
                      <td className="px-4 py-2.5 font-medium text-zinc-900">{b.productName}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">{b.quantityRemaining}</td>
                      <td className="px-5 py-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          placeholder={String(b.quantityRemaining)}
                          value={auditCounts[b.id] ?? ''}
                          onChange={(e) =>
                            setAuditCounts({ ...auditCounts, [b.id]: Number(e.target.value) })
                          }
                          className="w-20 border border-zinc-200 rounded-md px-2 py-1 text-right outline-none focus:border-zinc-900"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            {audits.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-zinc-200/80 text-center text-xs text-zinc-400">
                Chưa có phiếu kiểm kê nào.
              </div>
            ) : (
              audits.map((a) => (
                <div
                  key={a.id}
                  className="bg-white p-5 rounded-2xl border border-zinc-200/80 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950">{a.auditCode}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          a.status === 'Finalized'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {a.status === 'Finalized' ? 'Đã chốt' : 'Bản nháp'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 mt-1">
                      {a.branchName} · {a.items.length} lô · {a.createdByName}
                    </p>
                  </div>
                  {a.status === 'Draft' && (
                    <button
                      onClick={() => handleFinalizeAudit(a.id)}
                      className="px-3.5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                    >
                      Chốt cân bằng
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TRANSACTIONS */}
      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                <tr>
                  <th className="px-6 py-3.5">Ngày</th>
                  <th className="px-4 py-3.5">Nghiệp vụ</th>
                  <th className="px-4 py-3.5">Sản phẩm & Mã lô</th>
                  <th className="px-4 py-3.5 text-right">Biến động</th>
                  <th className="px-6 py-3.5">Diễn giải</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-zinc-50/70">
                    <td className="px-6 py-3 text-zinc-500">{formatDate(t.createdAt)}</td>
                    <td className="px-4 py-3 font-semibold text-zinc-900">{t.transactionType}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-zinc-900">{t.productName}</span>{' '}
                      <span className="font-mono text-zinc-400">({t.batchCode || '—'})</span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        t.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {t.quantityChange > 0 ? `+${t.quantityChange}` : t.quantityChange}
                    </td>
                    <td className="px-6 py-3 text-zinc-500">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import Batch Modal */}
      <AnimatePresence>
        {showImport && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={handleImport}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-zinc-950">
                {user.role === 'Admin' ? 'Nhập lô hàng mới' : 'Lập phiếu nhập kho (Cần quản lý thứ 2 duyệt)'}
              </h2>

              {user.role === 'Admin' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Chi nhánh nhận</label>
                  <select
                    value={importForm.branchId}
                    onChange={(e) => setImportForm({ ...importForm, branchId: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Sản phẩm</label>
                <select
                  value={importForm.productId}
                  onChange={(e) => setImportForm({ ...importForm, productId: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Mã lô</label>
                  <input
                    value={importForm.batchCode}
                    onChange={(e) => setImportForm({ ...importForm, batchCode: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Số lượng</label>
                  <input
                    type="number"
                    min={1}
                    value={importForm.quantity}
                    onChange={(e) => setImportForm({ ...importForm, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Giá nhập</label>
                  <input
                    type="number"
                    min={0}
                    value={importForm.importPrice}
                    onChange={(e) => setImportForm({ ...importForm, importPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Ngày sản xuất</label>
                  <input
                    type="date"
                    value={importForm.manufactureDate}
                    onChange={(e) => setImportForm({ ...importForm, manufactureDate: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Hạn sử dụng</label>
                  <input
                    type="date"
                    value={importForm.expiryDate}
                    onChange={(e) => setImportForm({ ...importForm, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Nhà cung cấp</label>
                  <input
                    value={importForm.supplierName}
                    onChange={(e) => setImportForm({ ...importForm, supplierName: e.target.value })}
                    placeholder="Tên nhà cung cấp..."
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Số chứng từ / Hóa đơn</label>
                  <input
                    value={importForm.documentNumber}
                    onChange={(e) => setImportForm({ ...importForm, documentNumber: e.target.value })}
                    placeholder="HD-..."
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Ghi chú nhập kho</label>
                <input
                  value={importForm.note}
                  onChange={(e) => setImportForm({ ...importForm, note: e.target.value })}
                  placeholder="Ghi chú kiểm tra lô hàng..."
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                />
              </div>

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImport(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                >
                  {user.role === 'Admin' ? 'Xác nhận nhập kho' : 'Gửi phiếu chờ quản lý duyệt'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dispose / Inter-Branch Transfer Modal */}
      <AnimatePresence>
        {actionBatch && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={handleDisposeOrTransfer}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md p-6 space-y-4"
            >
              <div>
                <h2 className="text-lg font-bold text-zinc-950">Xuất hủy / Điều chuyển lô</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {actionBatch.batchCode} · {actionBatch.productName} (Còn {actionBatch.quantityRemaining})
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Loại nghiệp vụ</label>
                <select
                  value={actionForm.transactionType}
                  onChange={(e) =>
                    setActionForm({ ...actionForm, transactionType: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                >
                  <option value={6}>Điều chuyển nội bộ sang chi nhánh khác</option>
                  <option value={4}>Xuất hủy hàng hết hạn</option>
                  <option value={5}>Xuất hủy hàng hư hỏng</option>
                </select>
              </div>

              {actionForm.transactionType === 6 && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Chi nhánh nhận</label>
                  <select
                    value={actionForm.targetBranchId}
                    onChange={(e) =>
                      setActionForm({ ...actionForm, targetBranchId: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    {branches
                      .filter((b) => b.id !== actionBatch.branchId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Số lượng xuất</label>
                <input
                  type="number"
                  min={1}
                  max={actionBatch.quantityRemaining}
                  value={actionForm.quantity}
                  onChange={(e) => setActionForm({ ...actionForm, quantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Lý do / Ghi chú</label>
                <input
                  value={actionForm.note}
                  onChange={(e) => setActionForm({ ...actionForm, note: e.target.value })}
                  placeholder="Ghi chú biên bản..."
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                />
              </div>

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActionBatch(null)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Thực hiện
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
