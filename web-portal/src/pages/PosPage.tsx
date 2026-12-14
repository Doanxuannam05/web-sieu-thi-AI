import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ScanBarcode, Trash2, UserCheck, CreditCard, CheckCircle2, Plus, Minus } from 'lucide-react';
import { api, formatVnd } from '../services/api';
import { createRealtimeConnection } from '../services/realtime';
import { UserProfile } from '../store/authStore';
import { VietQrPaymentCard } from '../components/VietQrPaymentCard';
import { ProductImage } from '../components/ProductImage';

interface Branch {
  id: number;
  code: string;
  name: string;
}

interface ProductStock {
  productId: number;
  barcode: string;
  name: string;
  categoryId: number;
  categoryName?: string;
  unit: string;
  effectivePrice: number;
  imageUrl?: string | null;
  totalStock: number;
  hasNearExpiryBatch: boolean;
}

interface CartItem {
  product: ProductStock;
  quantity: number;
}

const normalizeText = (str: string) =>
  str
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const PosPage: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [branchId, setBranchId] = useState<number>(user.branchId || 1);
  const [products, setProducts] = useState<ProductStock[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<'products' | 'cart'>('products');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [loyaltyInfo, setLoyaltyInfo] = useState<any>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [voucherCode, setVoucherCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(1); // 1=Cash, 2=Card, 3=BankTransfer, 4=EWallet
  const [lastOrder, setLastOrder] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/branches'), api.get('/products/categories')]).then(([bRes, cRes]) => {
      setBranches(bRes.data);
      setCategories(cRes.data);
      if (!user.branchId && bRes.data.length > 0) setBranchId(bRes.data[0].id);
    });
  }, [user.branchId]);

  const loadCatalog = () => {
    if (!branchId) return;
    setLoadingCatalog(true);
    api
      .get(`/products/branch/${branchId}`)
      .then((res) => setProducts(res.data))
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  };

  useEffect(() => {
    loadCatalog();
    const disconnect = createRealtimeConnection({
      branchId,
      onStockUpdated: () => {
        loadCatalog();
      },
      onLoyaltyUpdated: (payload) => {
        setLoyaltyInfo((prev: any) =>
          prev && prev.phoneNumber === payload.phoneNumber
            ? {
                ...prev,
                pointsBalance: payload.pointsBalance,
                totalSpent: payload.totalSpent,
                tier: payload.tier,
              }
            : prev
        );
      },
    });
    return disconnect;
  }, [branchId]);

  const addToCart = (product: ProductStock) => {
    if (product.totalStock <= 0) {
      alert('Sản phẩm đã hết hàng tại chi nhánh này.');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product.productId === product.productId);
      if (existing) {
        if (existing.quantity >= product.totalStock) return prev;
        return prev.map((i) =>
          i.product.productId === product.productId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const deferredBarcodeInput = useDeferredValue(barcodeInput);
  const trimmedQuery = deferredBarcodeInput.trim();
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = selectedCategory === null || p.categoryId === selectedCategory;
      if (!matchesCat) return false;
      if (!trimmedQuery) return true;
      const qLower = trimmedQuery.toLowerCase();
      const qNorm = normalizeText(trimmedQuery);
      return p.barcode.toLowerCase().includes(qLower) || normalizeText(p.name).includes(qNorm);
    });
  }, [products, selectedCategory, trimmedQuery]);

  const handleBarcodeScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = barcodeInput.trim();
    if (!q) return;

    const qLower = q.toLowerCase();
    const qNorm = normalizeText(q);
    const exactMatch = products.find(
      (p) => p.barcode.toLowerCase() === qLower || normalizeText(p.name) === qNorm
    );
    if (exactMatch) {
      addToCart(exactMatch);
      setBarcodeInput('');
      return;
    }

    if (filteredProducts.length === 1) {
      addToCart(filteredProducts[0]);
      setBarcodeInput('');
      return;
    }

    if (filteredProducts.length > 1) {
      return;
    }

    try {
      const { data } = await api.get(`/products/branch/${branchId}/barcode/${encodeURIComponent(q)}`);
      addToCart(data);
      setBarcodeInput('');
    } catch (err: any) {
      alert(err.response?.data?.error || `Không tìm thấy sản phẩm khớp tên hoặc mã vạch '${q}'.`);
    }
  };

  const lookupLoyalty = async () => {
    if (!customerPhone.trim()) return;
    try {
      const { data } = await api.get(`/orders/loyalty/${encodeURIComponent(customerPhone.trim())}`);
      setLoyaltyInfo(data);
      setCustomerPhone(data.phoneNumber);
    } catch {
      alert('Không tra cứu được thông tin thành viên.');
    }
  };

  const totalPosQty = cart.reduce((sum, i) => sum + i.quantity, 0);
  const subTotal = cart.reduce((sum, i) => sum + i.product.effectivePrice * i.quantity, 0);
  const pointsDiscount = pointsToRedeem * 1000;
  const estimatedTotal = Math.max(0, subTotal - pointsDiscount);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const { data } = await api.post('/orders', {
        branchId,
        channel: 1, // POS
        fulfillmentType: 1, // InStore
        paymentMethod,
        customerPhone: customerPhone.trim() || null,
        voucherCode: voucherCode.trim() || null,
        pointsToRedeem,
        items: cart.map((c) => ({ productId: c.product.productId, quantity: c.quantity })),
      });
      setLastOrder(data);
      setCart([]);
      setPointsToRedeem(0);
      setVoucherCode('');
      loadCatalog();
      if (customerPhone.trim()) lookupLoyalty();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Thanh toán thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-0">
      {/* Mobile POS Panel Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => setMobilePanel('products')}
          className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            mobilePanel === 'products' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600'
          }`}
        >
          Sản phẩm ({filteredProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('cart')}
          className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            mobilePanel === 'cart' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600'
          }`}
        >
          Hóa đơn ({totalPosQty})
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Barcode Scanner + Product Grid */}
        <div className={`lg:col-span-7 space-y-4 ${mobilePanel === 'cart' ? 'hidden lg:block' : ''}`}>
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-2.5 items-center justify-between">
            <form onSubmit={handleBarcodeScan} className="flex-1 flex gap-2 min-w-0">
              <div className="relative flex-1 min-w-0">
                <ScanBarcode className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Tìm tên sản phẩm hoặc mã vạch..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 sm:px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Thêm
              </button>
            </form>

          {user.role === 'Admin' && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} - {b.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-1 md:flex-wrap md:overflow-visible md:pb-0">
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              selectedCategory === null
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-500'
            }`}
          >
            Tất cả
          </button>
          {categories.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                selectedCategory === c.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-500'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {loadingCatalog && products.length === 0 ? (
            <div className="col-span-full bg-white p-10 rounded-xl border border-slate-200 text-center text-sm text-slate-400">
              Đang tải sản phẩm chi nhánh...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="col-span-full bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-400 space-y-2">
              <p>Không tìm thấy sản phẩm khớp với bộ lọc hiện tại.</p>
              <button
                type="button"
                onClick={() => {
                  setBarcodeInput('');
                  setSelectedCategory(null);
                }}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Xóa bộ lọc để xem toàn bộ sản phẩm
              </button>
            </div>
          ) : (
            filteredProducts.map((p) => (
              <button
                key={p.productId}
                onClick={() => addToCart(p)}
                disabled={p.totalStock <= 0}
                className="bg-white p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:shadow-md text-left transition flex flex-col justify-between disabled:opacity-40 cursor-pointer"
              >
                <div>
                  <div className="relative h-24 w-full rounded-lg overflow-hidden mb-2 bg-slate-100">
                    <ProductImage
                      src={p.imageUrl}
                      alt={p.name}
                      categoryName={p.categoryName}
                      iconClassName="w-6 h-6"
                    />
                    {p.hasNearExpiryBatch && (
                      <span className="absolute top-1.5 right-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100/95 text-amber-800 font-semibold">
                        Cận date
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">{p.barcode}</span>
                  <p className="text-sm font-semibold text-slate-800 line-clamp-2 mt-0.5">{p.name}</p>
                </div>
                <div className="mt-2.5 flex items-end justify-between">
                  <span className="text-emerald-700 font-bold text-sm">{formatVnd(p.effectivePrice)}</span>
                  <span className="text-xs text-slate-500">Tồn: {p.totalStock}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: POS Cart & Loyalty Checkout */}
      <div className={`lg:col-span-5 space-y-4 ${mobilePanel === 'products' ? 'hidden lg:block' : ''}`}>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-lg text-slate-900">Hóa đơn tại quầy (POS - FEFO)</h2>

          {/* Member Phone / QR */}
          <div className="p-3 bg-slate-50 rounded-xl space-y-2 border border-slate-200">
            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              SĐT hoặc quét QR Thẻ thành viên O2O
            </label>
            <div className="flex gap-2">
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    lookupLoyalty();
                  }
                }}
                placeholder="0909123456 hoặc QR..."
                className="flex-1 min-w-0 px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
              />
              <button
                type="button"
                onClick={lookupLoyalty}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tra điểm
              </button>
            </div>
            {loyaltyInfo && (
              <div className="text-xs text-emerald-800 bg-emerald-50 p-2 rounded-lg flex justify-between items-center">
                <span>
                  <b>{loyaltyInfo.customerName}</b> ({loyaltyInfo.tier})
                </span>
                <span className="font-bold">{loyaltyInfo.pointsBalance} điểm</span>
              </div>
            )}
          </div>

          {/* Cart Items */}
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">Chưa có sản phẩm trong giỏ POS.</p>
            ) : (
              cart.map((item) => (
                <div key={item.product.productId} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{item.product.name}</p>
                    <p className="text-xs text-slate-500">{formatVnd(item.product.effectivePrice)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((i) =>
                              i.product.productId === item.product.productId
                                ? { ...i, quantity: i.quantity - 1 }
                                : i
                            )
                            .filter((i) => i.quantity > 0)
                        )
                      }
                      className="p-1 rounded bg-slate-100 hover:bg-slate-200 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
                    <button
                      onClick={() => addToCart(item.product)}
                      className="p-1 rounded bg-slate-100 hover:bg-slate-200 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() =>
                        setCart((prev) => prev.filter((i) => i.product.productId !== item.product.productId))
                      }
                      className="p-1 text-red-500 hover:bg-red-50 rounded ml-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Voucher & Points */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            <div>
              <label className="text-xs text-slate-500">Mã Voucher</label>
              <input
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                placeholder="CHAOMUNG2026"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs mt-1 uppercase"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Đổi điểm (1đ = 1.000đ)</label>
              <input
                type="number"
                min={0}
                max={loyaltyInfo?.pointsBalance || 0}
                value={pointsToRedeem}
                onChange={(e) => setPointsToRedeem(Math.max(0, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500">Phương thức thanh toán</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm mt-1"
            >
              <option value={1}>Tiền mặt</option>
              <option value={2}>Thẻ ngân hàng</option>
              <option value={3}>Chuyển khoản VietQR (TPBank)</option>
              <option value={4}>Ví điện tử</option>
            </select>
          </div>

          {paymentMethod === 3 && cart.length > 0 && (
            <VietQrPaymentCard
              amount={estimatedTotal}
              transferNote={`POS CN${branchId} ${customerPhone.trim() || 'KHACHLE'}`}
            />
          )}

          <div className="pt-3 border-t border-slate-200 space-y-1 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Tạm tính</span>
              <span>{formatVnd(subTotal)}</span>
            </div>
            {pointsDiscount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Giảm trừ đổi điểm</span>
                <span>-{formatVnd(pointsDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-slate-900 pt-1">
              <span>Tổng thanh toán</span>
              <span className="text-emerald-700">{formatVnd(estimatedTotal)}</span>
            </div>
          </div>

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || submitting}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            {submitting ? 'Đang xử lý trừ kho FEFO...' : 'Thanh toán & Xuất hóa đơn'}
          </button>
        </div>

        {/* Last Receipt showing FEFO Batch Deduction */}
        {lastOrder && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              Xuất hóa đơn thành công: {lastOrder.orderCode}
            </div>
            <p className="text-xs text-emerald-700">
              Tổng thu: <b>{formatVnd(lastOrder.totalAmount)}</b> • Điểm tích lũy: <b>+{lastOrder.pointsEarned} điểm</b>
            </p>
            {lastOrder.customerPhone && (
              <p className="text-xs text-emerald-800">
                SĐT tích điểm: <b>{lastOrder.customerPhone}</b> — Đã đồng bộ điểm thời gian thực về tài khoản khách hàng
              </p>
            )}
            <div className="text-xs bg-white p-2.5 rounded-lg border border-emerald-100 space-y-1">
              <p className="font-semibold text-slate-700">Chi tiết trừ kho tự động theo lô FEFO:</p>
              {lastOrder.items.map((it: any) => (
                <div key={it.id} className="flex justify-between text-slate-600">
                  <span>
                    {it.productName} × {it.quantity}
                  </span>
                  <span className="font-mono text-emerald-700">{it.batchCode}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      </div>

      {/* Mobile Sticky Bottom Cart Summary */}
      {mobilePanel === 'products' && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-3 inset-x-3 z-40">
          <button
            type="button"
            onClick={() => setMobilePanel('cart')}
            className="w-full px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl flex items-center justify-between text-xs font-bold cursor-pointer"
          >
            <span>
              {totalPosQty} sản phẩm · {formatVnd(estimatedTotal)}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px]">
              Xem hóa đơn →
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
