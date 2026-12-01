import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  Sparkles,
  ShoppingCart,
  CreditCard,
  MapPin,
  Search,
  Plus,
  Minus,
  Trash2,
  LogOut,
  User,
  QrCode,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { api, formatDate, formatVnd } from '../../services/api';
import { clearAuthSession, UserProfile } from '../../store/authStore';
import { CustomerAuthModal } from './CustomerAuthModal';
import { LuxuryBackdrop } from '../../components/LuxuryBackdrop';
import { VietQrPaymentCard } from '../../components/VietQrPaymentCard';

interface CustomerPortalProps {
  user: UserProfile | null;
  onAuthChange: (user: UserProfile | null) => void;
}

interface CartItem {
  productId: number;
  name: string;
  unit: string;
  price: number;
  stock: number;
  quantity: number;
}

const DIET_GOALS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Tiết kiệm'];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({ user, onAuthChange }) => {
  const [tab, setTab] = useState<'shop' | 'ai' | 'cart' | 'member'>('shop');
  const [showAuth, setShowAuth] = useState(false);
  const [branches, setBranches] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [branchId, setBranchId] = useState<number>(1);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;
  const [homeRecs, setHomeRecs] = useState<any[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [aprioriRecs, setAprioriRecs] = useState<any[]>([]);
  const [aprioriStrategy, setAprioriStrategy] = useState('');

  const [fulfillment, setFulfillment] = useState<2 | 3>(2);
  const [address, setAddress] = useState('45 Bạch Đằng, Phường Hải Châu 1');
  const [district, setDistrict] = useState('Quận Hải Châu, TP. Đà Nẵng');
  const [recipientName, setRecipientName] = useState(user?.fullName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phoneNumber || '');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<1 | 2 | 3 | 4>(3); // 3=BankTransfer VietQR
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentRefCode, setPaymentRefCode] = useState('');
  const [voucherCode, setVoucherCode] = useState('');
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [budget, setBudget] = useState(200000);
  const [servings, setServings] = useState(2);
  const [dietGoal, setDietGoal] = useState('Eat Clean');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [mealPlan, setMealPlan] = useState<any>(null);
  const [loadingMeal, setLoadingMeal] = useState(false);

  const [loyalty, setLoyalty] = useState<any>(null);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [toast, setToast] = useState<string>('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    Promise.all([api.get('/branches'), api.get('/products/categories')]).then(([bRes, cRes]) => {
      setBranches(bRes.data);
      setCategories(cRes.data);
      if (bRes.data.length > 0) setBranchId(bRes.data[0].id);
    });
  }, []);

  useEffect(() => {
    setCurrentPage(1);
    if (!branchId) return;
    api
      .get(`/products/branch/${branchId}`, {
        params: { search: search || undefined, categoryId: selectedCategory || undefined },
      })
      .then((res) => setProducts(res.data));

    api
      .post('/ai/recommend', {
        branchId,
        cartProductIds: [],
        preferenceTags: user?.preferenceTags || 'Eat Clean',
        topK: 4,
      })
      .then((res) => setHomeRecs(res.data.recommendations || []))
      .catch(() => setHomeRecs([]));
  }, [branchId, search, selectedCategory, user?.preferenceTags]);

  useEffect(() => {
    if (cart.length === 0) {
      setAprioriRecs([]);
      return;
    }
    api
      .post('/ai/recommend', {
        branchId,
        cartProductIds: cart.map((c) => c.productId),
        preferenceTags: user?.preferenceTags || '',
        topK: 4,
      })
      .then((res) => {
        setAprioriRecs(res.data.recommendations || []);
        setAprioriStrategy(res.data.strategy || '');
      })
      .catch(() => setAprioriRecs([]));
  }, [cart.length, branchId]);

  const loadMemberData = () => {
    if (!user) return;
    Promise.all([api.get('/orders/loyalty/me'), api.get('/orders')])
      .then(([lRes, oRes]) => {
        setLoyalty(lRes.data);
        setMyOrders(oRes.data);
      })
      .catch(console.error);
  };

  useEffect(() => {
    if (tab === 'member' && user) loadMemberData();
  }, [tab, user]);

  const addToCart = (item: Omit<CartItem, 'quantity'>, qty = 1) => {
    if (item.stock <= 0) return;
    setCart((prev) => {
      const ex = prev.find((c) => c.productId === item.productId);
      if (ex) {
        return prev.map((c) =>
          c.productId === item.productId ? { ...c, quantity: Math.min(c.stock, c.quantity + qty) } : c
        );
      }
      return [...prev, { ...item, quantity: Math.min(item.stock, qty) }];
    });
    showToast(`Đã thêm ${item.name}`);
  };

  const openCheckoutModal = () => {
    if (!user) {
      setShowAuth(true);
      return;
    }
    if (cart.length === 0) return;
    setRecipientName((prev) => prev || user.fullName);
    setRecipientPhone((prev) => prev || user.phoneNumber);
    setPaymentRefCode(`WINMART ${Date.now().toString().slice(-6)}`);
    setCheckoutOpen(true);
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      setShowAuth(true);
      return;
    }
    if (cart.length === 0) return;
    if (fulfillment === 2 && !address.trim()) {
      alert('Vui lòng nhập địa chỉ giao hàng.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const fullShippingAddress =
        fulfillment === 2
          ? `${recipientName} (${recipientPhone}) - ${address.trim()}, ${district}`
          : null;
      const { data } = await api.post('/orders', {
        branchId,
        channel: 2,
        fulfillmentType: fulfillment,
        paymentMethod,
        customerPhone: recipientPhone.trim() || user.phoneNumber,
        shippingAddress: fullShippingAddress,
        voucherCode: voucherCode.trim() || null,
        pointsToRedeem,
        note:
          [
            paymentMethod === 3 ? `VietQR TPBank (${paymentRefCode})` : null,
            deliveryNote.trim() || null,
          ]
            .filter(Boolean)
            .join(' · ') || null,
        items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
      });
      setCart([]);
      setVoucherCode('');
      setPointsToRedeem(0);
      setDeliveryNote('');
      setCheckoutOpen(false);
      showToast(`Đặt hàng thành công ${data.orderCode} (+${data.pointsEarned} điểm)`);
      setTab('member');
      loadMemberData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Đặt hàng thất bại.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleGenerateMealPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingMeal(true);
    try {
      const { data } = await api.post('/ai/meal-plan', {
        branchId,
        budget: Number(budget),
        servings: Number(servings),
        dietGoal,
        extraPrompt,
      });
      setMealPlan(data);
    } catch {
      alert('Không thể tạo thực đơn AI lúc này.');
    } finally {
      setLoadingMeal(false);
    }
  };

  const handleAddMealPlanToCart = () => {
    if (!mealPlan?.ingredients?.length) return;
    for (const ing of mealPlan.ingredients) {
      addToCart(
        {
          productId: ing.productId,
          name: ing.productName,
          unit: ing.unit,
          price: ing.unitPrice,
          stock: ing.stockAvailable,
        },
        ing.quantity
      );
    }
    showToast(`Đã thêm ${mealPlan.ingredients.length} nguyên liệu vào giỏ`);
    setTab('cart');
  };

  const handleLogout = () => {
    clearAuthSession('customer');
    onAuthChange(null);
    setLoyalty(null);
    setMyOrders([]);
  };

  const totalCartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const subTotal = cart.reduce((s, c) => s + c.price * c.quantity, 0);
  const activeBranch = branches.find((b) => b.id === branchId);
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const paginatedProducts = products.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const activeCategoryName =
    selectedCategory === null
      ? 'Tất cả nhóm sản phẩm'
      : categories.find((c) => c.id === selectedCategory)?.name || 'Nhóm sản phẩm';

  const tabs = [
    { key: 'shop' as const, label: 'Mua sắm', icon: ShoppingBag },
    { key: 'ai' as const, label: 'AI Thực đơn', icon: Sparkles },
    { key: 'cart' as const, label: 'Giỏ hàng', icon: ShoppingCart, badge: totalCartCount },
    { key: 'member' as const, label: 'Lịch sử', icon: CreditCard },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9fb] flex flex-col">
      {/* Minimalist Frosted Glass Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <button onClick={() => setTab('shop')} className="flex items-center gap-2.5 cursor-pointer">
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-600/25">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-base tracking-tight text-slate-900">WinMart</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5 bg-slate-100/90 px-3 py-1.5 rounded-full text-xs">
              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(Number(e.target.value));
                  setCart([]);
                }}
                className="bg-transparent text-slate-700 font-semibold outline-none cursor-pointer"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Shared-Layout Animated Tabs */}
          <nav className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-full">
            {tabs.map((t) => {
              const Icon = t.icon;
              const isActive = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => {
                    if (t.key === 'member' && !user) setShowAuth(true);
                    else setTab(t.key);
                  }}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="customer-tab-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                      className="absolute inset-0 rounded-full bg-slate-900 shadow-sm"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.label}</span>
                    {t.badge ? (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                        {t.badge}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right User + Subtle Portal Link */}
          <div className="flex items-center gap-2.5">
            <Link
              to="/store/login"
              className="hidden xl:inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-900 transition"
            >
              Nội bộ <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            {user ? (
              <button
                onClick={handleLogout}
                title="Đăng xuất"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 text-xs font-semibold transition cursor-pointer shrink-0"
              >
                <span className="whitespace-nowrap">{user.fullName}</span>
                <LogOut className="w-3.5 h-3.5 shrink-0" />
              </button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowAuth(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <User className="w-3.5 h-3.5" /> Đăng nhập
              </motion.button>
            )}
          </div>
        </div>
      </header>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 bg-slate-900/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-2xl text-xs font-medium flex items-center gap-2 border border-white/10"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-5 py-7">
        <AnimatePresence mode="wait">
          {/* TAB 1: SHOP */}
          {tab === 'shop' && (
            <motion.div
              key="tab-shop"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="space-y-8"
            >
              {/* Luxury ThreeUI WebGL Hero */}
              <div className="relative rounded-3xl overflow-hidden min-h-[220px] flex items-center p-8 sm:p-10 shadow-xl">
                <LuxuryBackdrop theme="crimson" />
                <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-6 text-white">
                  <div className="max-w-xl">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-rose-200/90">
                      {activeBranch?.name || 'WinMart Đà Nẵng'}
                    </p>
                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-2 leading-tight">
                      Tươi mới chuẩn vị.
                      <br />
                      Đi chợ thông minh cùng AI.
                    </h2>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setTab('ai')}
                    className="px-6 py-3 rounded-full bg-white text-slate-900 font-bold text-sm shadow-2xl inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-rose-600" /> Lên thực đơn AI
                  </motion.button>
                </div>
              </div>

              {/* Clean Search + Category Filter */}
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm sản phẩm..."
                    className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200/80 rounded-full text-sm outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setSelectedCategory(null)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      selectedCategory === null
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200/80 text-slate-600 hover:border-slate-400'
                    }`}
                  >
                    Tất cả
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setSelectedCategory(c.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        selectedCategory === c.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200/80 text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Minimal AI Picks */}
              {homeRecs.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="w-4 h-4 text-rose-600" />
                    <h3 className="font-bold text-sm text-slate-900">Gợi ý riêng cho bạn</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {homeRecs.map((r) => (
                      <motion.div
                        key={r.productId}
                        whileHover={{ y: -3 }}
                        className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                      >
                        <div>
                          <p className="font-bold text-sm text-slate-900">{r.name}</p>
                          <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{r.reason}</p>
                        </div>
                        <div className="mt-4 flex items-center justify-between">
                          <span className="font-extrabold text-slate-900 text-sm">{formatVnd(r.price)}</span>
                          <button
                            onClick={() =>
                              addToCart({
                                productId: r.productId,
                                name: r.name,
                                unit: r.unit,
                                price: r.price,
                                stock: r.stockAvailable,
                              })
                            }
                            className="w-8 h-8 rounded-full bg-slate-900 hover:bg-rose-600 text-white flex items-center justify-center transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </section>
              )}

              {/* Grouped & Paginated Product Grid */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">{activeCategoryName}</h3>
                  <span className="text-xs text-slate-400">
                    Hiển thị {products.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(currentPage * PAGE_SIZE, products.length)} / {products.length} sản phẩm
                  </span>
                </div>

                {paginatedProducts.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/70 p-12 text-center text-sm text-slate-400">
                    Không tìm thấy sản phẩm phù hợp trong nhóm này.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {paginatedProducts.map((p) => (
                      <motion.div
                        key={p.productId}
                        whileHover={{ y: -4 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                        className="bg-white rounded-2xl border border-slate-200/70 p-5 flex flex-col justify-between shadow-sm hover:shadow-xl hover:shadow-slate-200/50 transition-shadow"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <span className="text-[11px] font-medium text-slate-400">{p.categoryName}</span>
                            {p.hasNearExpiryBatch && (
                              <span className="w-2 h-2 rounded-full bg-amber-500" title="Ưu đãi xả kho cận date" />
                            )}
                          </div>
                          <h4 className="font-bold text-slate-900 text-sm leading-snug">{p.name}</h4>
                          <p className="text-xs text-slate-400 mt-1.5">
                            Còn {p.totalStock} {p.unit}
                          </p>
                        </div>
                        <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <span className="font-extrabold text-base text-slate-900">{formatVnd(p.effectivePrice)}</span>
                          <motion.button
                            whileTap={{ scale: 0.92 }}
                            disabled={p.totalStock <= 0}
                            onClick={() =>
                              addToCart({
                                productId: p.productId,
                                name: p.name,
                                unit: p.unit,
                                price: p.effectivePrice,
                                stock: p.totalStock,
                              })
                            }
                            className="px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-rose-600 text-white text-xs font-semibold transition disabled:opacity-30 cursor-pointer"
                          >
                            + Thêm
                          </motion.button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}

                {totalPages > 1 && (
                  <div className="pt-4 flex items-center justify-center gap-1.5">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      Trước
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`w-8 h-8 rounded-full text-xs font-semibold transition cursor-pointer ${
                          currentPage === page
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-900'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      Sau
                    </button>
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {/* TAB 2: AI MEAL PLANNER */}
          {tab === 'ai' && (
            <motion.div
              key="tab-ai"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <form
                onSubmit={handleGenerateMealPlan}
                className="lg:col-span-5 bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm space-y-5 h-fit"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">AI Trợ lý đi chợ</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Tự động chọn nguyên liệu còn hàng tại <b>{activeBranch?.name}</b>.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Ngân sách (VND)</label>
                    <input
                      type="number"
                      min={50000}
                      step={10000}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full mt-1.5 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Số người ăn</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={servings}
                      onChange={(e) => setServings(Number(e.target.value))}
                      className="w-full mt-1.5 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600">Mục tiêu</label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {DIET_GOALS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setDietGoal(g)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                          dietGoal === g ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600">Ghi chú thêm</label>
                  <input
                    value={extraPrompt}
                    onChange={(e) => setExtraPrompt(e.target.value)}
                    placeholder="VD: Không ăn cay, ít dầu mỡ..."
                    className="w-full mt-1.5 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-400"
                  />
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={loadingMeal}
                  className="w-full py-3 rounded-xl bg-slate-900 hover:bg-rose-600 text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50"
                >
                  {loadingMeal ? 'AI đang thiết kế thực đơn...' : 'Tạo thực đơn thông minh'}
                </motion.button>
              </form>

              <div className="lg:col-span-7">
                {!mealPlan ? (
                  <div className="bg-white p-16 rounded-3xl border border-dashed border-slate-200 text-center text-slate-400 text-sm">
                    Thực đơn AI và danh sách nguyên liệu 1 chạm sẽ hiển thị tại đây.
                  </div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm space-y-6"
                  >
                    <div>
                      <span className="text-[11px] font-mono text-slate-400">{mealPlan.modelUsed}</span>
                      <h3 className="text-lg font-bold text-slate-900 mt-1">{mealPlan.summary}</h3>
                    </div>

                    <div className="space-y-2.5">
                      {mealPlan.dishes?.map((d: any, i: number) => (
                        <div key={i} className="p-4 rounded-2xl bg-slate-50">
                          <p className="font-bold text-sm text-slate-900">
                            {d.dishName} <span className="text-xs font-normal text-slate-400">• {d.mealTime}</span>
                          </p>
                          <p className="text-xs text-slate-600 mt-1">{d.briefRecipe}</p>
                        </div>
                      ))}
                    </div>

                    <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
                      {mealPlan.ingredients?.map((ing: any) => (
                        <div key={ing.productId} className="px-4 py-3 flex justify-between text-sm">
                          <span className="text-slate-700">
                            {ing.productName} × <b>{ing.quantity}</b> {ing.unit}
                          </span>
                          <span className="font-bold text-slate-900">{formatVnd(ing.lineTotal)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <div>
                        <p className="text-xs text-slate-400">Tổng dự kiến</p>
                        <p className="text-2xl font-extrabold text-slate-900">{formatVnd(mealPlan.estimatedCost)}</p>
                      </div>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={handleAddMealPlanToCart}
                        className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-lg shadow-rose-600/25 cursor-pointer"
                      >
                        Thêm tất cả vào giỏ (1 chạm)
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 3: CART */}
          {tab === 'cart' && (
            <motion.div
              key="tab-cart"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-7 space-y-5">
                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
                  <h2 className="font-bold text-lg text-slate-900 mb-4">Giỏ hàng</h2>
                  {cart.length === 0 ? (
                    <p className="text-sm text-slate-400 py-10 text-center">Giỏ hàng đang trống.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {cart.map((item) => (
                        <div key={item.productId} className="py-3.5 flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <p className="font-semibold text-sm text-slate-900">{item.name}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{formatVnd(item.price)}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                setCart((prev) =>
                                  prev
                                    .map((c) => (c.productId === item.productId ? { ...c, quantity: c.quantity - 1 } : c))
                                    .filter((c) => c.quantity > 0)
                                )
                              }
                              className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center font-bold text-sm">{item.quantity}</span>
                            <button
                              onClick={() => addToCart(item, 1)}
                              className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setCart((prev) => prev.filter((c) => c.productId !== item.productId))}
                              className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {aprioriRecs.length > 0 && (
                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm">
                    <p className="text-xs font-bold text-slate-900 mb-3">
                      Thường mua kèm <span className="font-normal text-slate-400">({aprioriStrategy})</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {aprioriRecs.map((r) => (
                        <div key={r.productId} className="p-3.5 rounded-2xl bg-slate-50 flex justify-between items-center gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-900">{r.name}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{formatVnd(r.price)}</p>
                          </div>
                          <button
                            onClick={() =>
                              addToCart({
                                productId: r.productId,
                                name: r.name,
                                unit: r.unit,
                                price: r.price,
                                stock: r.stockAvailable,
                              })
                            }
                            className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            + Thêm
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm space-y-4 h-fit">
                <h3 className="font-bold text-base text-slate-900">Tóm tắt đơn hàng</h3>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="Mã Voucher"
                    className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase outline-none focus:bg-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={pointsToRedeem}
                    onChange={(e) => setPointsToRedeem(Math.max(0, Number(e.target.value)))}
                    placeholder="Đổi điểm (1đ = 1.000đ)"
                    className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white"
                  />
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Tạm tính ({totalCartCount} sản phẩm)</span>
                    <span>{formatVnd(subTotal)}</span>
                  </div>
                  {pointsToRedeem > 0 && (
                    <div className="flex justify-between text-xs text-emerald-700">
                      <span>Giảm từ đổi điểm</span>
                      <span>-{formatVnd(pointsToRedeem * 1000)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-2">
                    <span className="text-sm font-semibold text-slate-800">Tổng thanh toán</span>
                    <span className="text-2xl font-extrabold text-slate-900">
                      {formatVnd(Math.max(0, subTotal - pointsToRedeem * 1000))}
                    </span>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={openCheckoutModal}
                  disabled={cart.length === 0}
                  className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-rose-600 text-white font-bold text-sm transition cursor-pointer disabled:opacity-40"
                >
                  {user ? 'Tiến hành thanh toán' : 'Đăng nhập để đặt hàng'}
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* TAB 4: MEMBER QR */}
          {tab === 'member' && user && (
            <motion.div
              key="tab-member"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-4 relative rounded-3xl overflow-hidden text-white p-7 shadow-2xl h-fit">
                <LuxuryBackdrop theme="crimson" />
                <div className="relative z-10 space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">
                      WinMart Member
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur text-xs font-bold">
                      {loyalty?.tier || 'Bronze'}
                    </span>
                  </div>
                  <div>
                    <p className="text-xl font-extrabold">{user.fullName}</p>
                    <p className="text-xs text-white/70 mt-0.5">{user.phoneNumber}</p>
                  </div>
                  <div className="bg-white text-slate-900 rounded-2xl p-5 flex flex-col items-center gap-2 shadow-inner">
                    <QrCode className="w-24 h-24 text-slate-900" />
                    <p className="font-mono text-[11px] font-bold text-slate-600">
                      {loyalty?.memberQrPayload || `FRESHMART:MEMBER:${user.phoneNumber}`}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="bg-white/10 backdrop-blur rounded-2xl p-3">
                      <p className="text-xl font-extrabold">{loyalty?.pointsBalance ?? 0}</p>
                      <p className="text-[11px] text-white/70">Điểm</p>
                    </div>
                    <div className="bg-white/10 backdrop-blur rounded-2xl p-3">
                      <p className="text-sm font-extrabold mt-1">{formatVnd(loyalty?.totalSpent ?? 0)}</p>
                      <p className="text-[11px] text-white/70">Chi tiêu O2O</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">Lịch sử đơn hàng O2O</h2>
                  <span className="text-xs text-slate-400">{myOrders.length} đơn hàng</span>
                </div>
                {myOrders.length === 0 ? (
                  <div className="bg-white p-10 rounded-3xl border border-slate-200/80 text-center text-slate-400 text-sm">
                    Chưa có hóa đơn nào.
                  </div>
                ) : (
                  myOrders.map((o) => (
                    <div
                      key={o.id}
                      onClick={() => setSelectedOrder(o)}
                      className="bg-white p-5 rounded-2xl border border-slate-200/70 hover:border-slate-900 shadow-sm hover:shadow-md transition cursor-pointer flex flex-wrap justify-between items-center gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">{o.orderCode}</span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                            {o.channel} · {o.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {o.branchName} · {formatDate(o.createdAt)} · {o.items?.length || 0} mặt hàng
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold text-slate-900">{formatVnd(o.totalAmount)}</p>
                        <div className="flex items-center justify-end gap-2 mt-0.5">
                          <span className="text-xs text-emerald-600 font-semibold">+{o.pointsEarned} điểm</span>
                          <span className="text-xs font-semibold text-slate-500 underline underline-offset-2">
                            Xem chi tiết
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Editorial Footer */}
      <footer className="mt-12 bg-white border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-5 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs text-slate-500">
          <div className="space-y-2">
            <p className="text-sm font-extrabold text-slate-900">WinMart Đà Nẵng O2O</p>
            <p className="leading-relaxed">
              Hệ thống siêu thị đa chi nhánh đồng bộ tồn kho FEFO thời gian thực, tích điểm liên thông POS và trợ lý AI lên thực đơn.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">Hệ thống cơ sở Đà Nẵng</p>
            {branches.map((b) => (
              <p key={b.id} className="truncate">
                <span className="font-mono font-semibold text-slate-700 mr-1.5">{b.code}</span>
                {b.name} — {b.address}
              </p>
            ))}
          </div>
          <div className="space-y-1.5 md:text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">Hỗ trợ & Giờ mở cửa</p>
            <p>Mở cửa: 08:00 – 22:00 (Thứ 2 – Chủ nhật)</p>
            <p>Tổng đài CSKH: 1900 636 789</p>
            <p className="pt-2 text-slate-400">© 2026 WinMart Đà Nẵng O2O</p>
          </div>
        </div>
      </footer>

      {/* Full Checkout & VietQR Payment Modal */}
      <AnimatePresence>
        {checkoutOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl p-6 sm:p-7 space-y-5 my-8 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-950">Xác nhận đặt hàng & Thanh toán</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cơ sở xuất hàng: {activeBranch?.name}
                  </p>
                </div>
                <button
                  onClick={() => setCheckoutOpen(false)}
                  className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  Đóng
                </button>
              </div>

              {/* 1. Delivery / Pickup */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. Hình thức & Địa chỉ nhận hàng
                </p>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFulfillment(2)}
                    className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      fulfillment === 2 ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Giao hàng tận nơi
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillment(3)}
                    className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      fulfillment === 3 ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Nhận tại quầy (Click & Collect)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Người nhận</label>
                    <input
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                    <input
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono outline-none focus:border-slate-900"
                      required
                    />
                  </div>
                </div>

                {fulfillment === 2 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Quận / Huyện (Đà Nẵng)</label>
                      <select
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-slate-900"
                      >
                        <option>Quận Hải Châu, TP. Đà Nẵng</option>
                        <option>Quận Sơn Trà, TP. Đà Nẵng</option>
                        <option>Quận Thanh Khê, TP. Đà Nẵng</option>
                        <option>Quận Ngũ Hành Sơn, TP. Đà Nẵng</option>
                        <option>Quận Cẩm Lệ, TP. Đà Nẵng</option>
                        <option>Quận Liên Chiểu, TP. Đà Nẵng</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Số nhà, tên đường</label>
                      <input
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="45 Bạch Đằng..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-slate-900"
                        required
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                    Nhận trực tiếp tại quầy: <b>{activeBranch?.name}</b> ({activeBranch?.address})
                  </div>
                )}

                <input
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder="Ghi chú giao hàng (VD: Gọi trước khi giao, nhận lúc 17h30)..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-slate-900"
                />
              </div>

              {/* 2. Payment Method Selection */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Phương thức thanh toán
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 3 as const, label: 'Chuyển khoản QR' },
                    { id: 1 as const, label: 'Tiền mặt (COD)' },
                    { id: 2 as const, label: 'Thẻ ngân hàng' },
                    { id: 4 as const, label: 'Ví điện tử' },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        paymentMethod === pm.id
                          ? 'border-slate-950 bg-slate-950 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 3 && (
                  <VietQrPaymentCard
                    amount={Math.max(0, subTotal - pointsToRedeem * 1000)}
                    transferNote={paymentRefCode}
                  />
                )}
              </div>

              {/* 3. Summary & Confirm */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">Tổng thanh toán ({totalCartCount} sản phẩm)</p>
                  <p className="text-2xl font-extrabold text-slate-950">
                    {formatVnd(Math.max(0, subTotal - pointsToRedeem * 1000))}
                  </p>
                </div>
                <button
                  onClick={handlePlaceOrder}
                  disabled={submittingOrder}
                  className="px-6 py-3 rounded-xl bg-slate-950 hover:bg-rose-600 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50"
                >
                  {submittingOrder
                    ? 'Đang tạo đơn...'
                    : paymentMethod === 3
                    ? 'Tôi đã chuyển khoản — Đặt hàng'
                    : 'Xác nhận đặt hàng'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Customer Order Detail Modal */}
      <AnimatePresence>
        {selectedOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedOrder(null)}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Chi tiết hóa đơn
                  </p>
                  <h3 className="text-lg font-extrabold font-mono text-slate-950 mt-0.5">
                    {selectedOrder.orderCode}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedOrder.branchName} · {formatDate(selectedOrder.createdAt)}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-semibold">
                  {selectedOrder.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-2xl p-4">
                <div>
                  <span className="text-slate-400 block">Kênh mua hàng</span>
                  <span className="font-semibold text-slate-800">
                    {selectedOrder.channel === 'POS' ? 'Mua tại quầy (POS)' : 'Đặt Online O2O'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Thanh toán</span>
                  <span className="font-semibold text-slate-800">{selectedOrder.paymentMethod}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Hình thức nhận</span>
                  <span className="font-semibold text-slate-800">
                    {selectedOrder.fulfillmentType === 'ClickAndCollect'
                      ? 'Nhận tại quầy'
                      : selectedOrder.fulfillmentType === 'Delivery'
                      ? 'Giao tận nơi'
                      : 'Mua trực tiếp'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Điểm tích lũy</span>
                  <span className="font-semibold text-emerald-700">+{selectedOrder.pointsEarned} điểm</span>
                </div>
                {selectedOrder.shippingAddress && (
                  <div className="col-span-2 pt-2 border-t border-slate-200/70">
                    <span className="text-slate-400 block">Địa chỉ giao hàng</span>
                    <span className="font-medium text-slate-800">{selectedOrder.shippingAddress}</span>
                  </div>
                )}
                {selectedOrder.note && (
                  <div className="col-span-2">
                    <span className="text-slate-400 block">Ghi chú</span>
                    <span className="text-slate-700">{selectedOrder.note}</span>
                  </div>
                )}
              </div>

              <div className="border border-slate-200/80 rounded-2xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200/80">
                    <tr>
                      <th className="px-4 py-2.5">Sản phẩm</th>
                      <th className="px-3 py-2.5">Mã lô FEFO</th>
                      <th className="px-3 py-2.5 text-right">Đơn giá</th>
                      <th className="px-3 py-2.5 text-right">SL</th>
                      <th className="px-4 py-2.5 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedOrder.items?.map((it: any) => (
                      <tr key={it.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{it.productName}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-400">{it.batchCode || '—'}</td>
                        <td className="px-3 py-2.5 text-right text-slate-500">{formatVnd(it.unitPrice)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold">{it.quantity}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-950">
                          {formatVnd(it.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex justify-between text-slate-500">
                  <span>Tạm tính</span>
                  <span>{formatVnd(selectedOrder.subTotal)}</span>
                </div>
                {selectedOrder.voucherDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Giảm Voucher</span>
                    <span>-{formatVnd(selectedOrder.voucherDiscount)}</span>
                  </div>
                )}
                {selectedOrder.pointsDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Đổi điểm ({selectedOrder.pointsRedeemed} điểm)</span>
                    <span>-{formatVnd(selectedOrder.pointsDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-slate-950 pt-2 border-t border-slate-100">
                  <span>Tổng thanh toán</span>
                  <span>{formatVnd(selectedOrder.totalAmount)}</span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-5 py-2 rounded-xl bg-slate-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showAuth && (
        <CustomerAuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={(u, msg) => {
            onAuthChange(u);
            setShowAuth(false);
            if (msg) showToast(msg);
          }}
        />
      )}
    </div>
  );
};
