import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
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
  Tag,
  ChevronDown,
  X,
  Map as MapIcon,
  Navigation,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  LocateFixed,
} from 'lucide-react';
import { api, formatDate, formatVnd } from '../../services/api';
import { createRealtimeConnection } from '../../services/realtime';
import { dispatchIncomingPushEvent } from '../../services/notifications';
import {
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  saveAuthSession,
  UserProfile,
} from '../../store/authStore';
import { LuxuryBackdrop } from '../../components/LuxuryBackdrop';
import { NotificationBell } from '../../components/NotificationBell';
import { ProductImage } from '../../components/ProductImage';
import { ProductCardSkeleton, ShopProductCard } from './ShopProductCard';
import {
  buildGoogleMapAddressEmbedUrl,
  buildGoogleMapCoordsEmbedUrl,
  buildGoogleMapUserLocationEmbedUrl,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  getBrowserCurrentLocation,
  reverseGeocodeCoords,
} from '../../utils/maps';

const CustomerAuthModal = lazy(() =>
  import('./CustomerAuthModal').then((m) => ({ default: m.CustomerAuthModal }))
);
const VietQrPaymentCard = lazy(() =>
  import('../../components/VietQrPaymentCard').then((m) => ({ default: m.VietQrPaymentCard }))
);
const CustomerBranchMap = lazy(() =>
  import('../../components/CustomerBranchMap').then((m) => ({ default: m.CustomerBranchMap }))
);

const SWR_PREFIX = 'wm_swr_v1_';
const SWR_TTL_MS = 5 * 60 * 1000;

function readSwrCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(`${SWR_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: T };
    if (Date.now() - parsed.ts > SWR_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeSwrCache<T>(key: string, data: T): void {
  try {
    sessionStorage.setItem(`${SWR_PREFIX}${key}`, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore storage quota / Safari private mode errors
  }
}

function normalizeSearchText(str: string): string {
  return str
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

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
  imageUrl?: string | null;
  categoryName?: string;
}

const DIET_GOALS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Tiết kiệm'];
const PROFILE_PREF_TAGS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Bữa sáng', 'Salad', 'Tiết kiệm'];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({ user, onAuthChange }) => {
  const [tab, setTab] = useState<'shop' | 'map' | 'ai' | 'cart' | 'member' | 'profile'>('shop');
  const [mapFocusBranchId, setMapFocusBranchId] = useState<number | null>(null);
  const [showDeliveryMapPreview, setShowDeliveryMapPreview] = useState(false);
  const [locatingDelivery, setLocatingDelivery] = useState(false);
  const [deliveryCoords, setDeliveryCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [branches, setBranches] = useState<any[]>(() => readSwrCache<any[]>('branches') || []);
  const [categories, setCategories] = useState<any[]>(() => readSwrCache<any[]>('categories') || []);
  const [branchId, setBranchId] = useState<number>(1);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [products, setProducts] = useState<any[]>(() => readSwrCache<any[]>('catalog_1') || []);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(() => !readSwrCache<any[]>('catalog_1'));
  const [productImageMap, setProductImageMap] = useState<Record<number, { imageUrl?: string | null; categoryName?: string }>>(() => {
    const cached = readSwrCache<any[]>('catalog_1');
    if (!cached) return {};
    const map: Record<number, { imageUrl?: string | null; categoryName?: string }> = {};
    cached.forEach((p: any) => {
      map[p.productId] = { imageUrl: p.imageUrl, categoryName: p.categoryName };
    });
    return map;
  });
  const productImageMapRef = useRef(productImageMap);
  productImageMapRef.current = productImageMap;
  const catalogSectionRef = useRef<HTMLElement | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 12;
  const [homeRecs, setHomeRecs] = useState<any[]>(
    () => readSwrCache<any[]>(`recs_1_${user?.preferenceTags || 'Eat Clean'}`) || []
  );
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
  const [availableVouchers, setAvailableVouchers] = useState<any[]>([]);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [voucherPickerOpen, setVoucherPickerOpen] = useState(false);
  const voucherBoxRef = useRef<HTMLDivElement | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [budget, setBudget] = useState(200000);
  const [servings, setServings] = useState(2);
  const [dietGoal, setDietGoal] = useState('Eat Clean');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [mealPlan, setMealPlan] = useState<any>(null);
  const [loadingMeal, setLoadingMeal] = useState(false);

  // Agent 1: Customer Shopping Agent state
  const [agentMode, setAgentMode] = useState<'chat' | 'form'>('chat');
  const [chatMessages, setChatMessages] = useState<
    Array<{
      role: 'user' | 'assistant';
      content: string;
      modelUsed?: string;
      toolTraces?: Array<{ tool: string; summary: string; resultCount: number }>;
      cartProposal?: {
        items: Array<{
          productId: number;
          productName: string;
          quantity: number;
          unit: string;
          unitPrice: number;
          lineTotal: number;
          stockAvailable: number;
        }>;
        voucherCode?: string | null;
        voucherName?: string | null;
        estimatedTotal: number;
        estimatedDiscount: number;
        recommendedPointsToRedeem: number;
        note: string;
      } | null;
    }>
  >([
    {
      role: 'assistant',
      content:
        'Xin chào! Tôi là AI Trợ lý mua sắm của WinMart. Bạn cần gợi ý thực đơn theo ngân sách, tìm hàng cận date ưu đãi hay áp mã giảm giá tối ưu? Hãy nhắn cho tôi nhé.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [loadingChat, setLoadingChat] = useState(false);

  const [loyalty, setLoyalty] = useState<any>(null);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [toast, setToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const hasScheduledRetryRef = useRef(false);
  const [apiError, setApiError] = useState<string>('');

  // Personal Profile & Password state
  const [profileName, setProfileName] = useState(user?.fullName || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [profileBranchId, setProfileBranchId] = useState<number>(user?.branchId || 1);
  const [profileTags, setProfileTags] = useState<string[]>(
    user?.preferenceTags ? user.preferenceTags.split(',').map((t) => t.trim()).filter(Boolean) : []
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
    };
  }, []);

  const isTransientServerWakeError = (err: any) => {
    const status = err?.response?.status;
    return !err?.response || status === 502 || status === 503 || status === 504;
  };

  const loadAvailableVouchers = useCallback(async () => {
    if (!branchId) return;
    setLoadingVouchers(true);
    try {
      const { data } = await api.get('/vouchers/available', { params: { branchId } });
      setAvailableVouchers(data);
    } catch (err: any) {
      if (err.response?.status === 404) {
        try {
          const { data } = await api.get('/vouchers', {
            params: { branchId, onlyActive: true },
          });
          setAvailableVouchers(data);
        } catch {
          setAvailableVouchers([]);
        }
      } else {
        setAvailableVouchers([]);
      }
    } finally {
      setLoadingVouchers(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadAvailableVouchers();
  }, [loadAvailableVouchers, user?.id]);

  useEffect(() => {
    if (tab === 'cart' && availableVouchers.length === 0) {
      loadAvailableVouchers();
    }
  }, [tab, availableVouchers.length, loadAvailableVouchers]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (voucherBoxRef.current && !voucherBoxRef.current.contains(e.target as Node)) {
        setVoucherPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadMeta = useCallback((isManualRetry = false) => {
    if (isManualRetry) {
      hasScheduledRetryRef.current = false;
    }
    Promise.all([api.get('/branches'), api.get('/products/categories')])
      .then(([bRes, cRes]) => {
        setApiError('');
        setBranches(bRes.data);
        setCategories(cRes.data);
        writeSwrCache('branches', bRes.data);
        writeSwrCache('categories', cRes.data);
        if (bRes.data.length > 0 && !bRes.data.some((b: any) => b.id === branchId)) {
          setBranchId(bRes.data[0].id);
        }
      })
      .catch((err: any) => {
        setApiError(
          err?.response?.data?.error ||
            'Máy chủ đang khởi động lại (khoảng 30 giây trên gói miễn phí) hoặc tạm mất kết nối. Vui lòng chờ giây lát hoặc bấm Thử lại.'
        );
        if (isTransientServerWakeError(err) && !hasScheduledRetryRef.current) {
          hasScheduledRetryRef.current = true;
          retryTimerRef.current = window.setTimeout(() => {
            loadMeta(false);
          }, 3500);
        }
      });
  }, [branchId]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const loadBranchCatalog = useCallback((targetBranchId = branchId) => {
    if (!targetBranchId) return;
    const cachedCatalog = readSwrCache<any[]>(`catalog_${targetBranchId}`);
    if (cachedCatalog) {
      setProducts(cachedCatalog);
      setLoadingCatalog(false);
      setProductImageMap((prev) => {
        const next = { ...prev };
        cachedCatalog.forEach((p: any) => {
          next[p.productId] = { imageUrl: p.imageUrl, categoryName: p.categoryName };
        });
        return next;
      });
    } else {
      setLoadingCatalog(true);
    }

    api
      .get(`/products/branch/${targetBranchId}`)
      .then((res) => {
        setApiError('');
        setProducts(res.data);
        setLoadingCatalog(false);
        writeSwrCache(`catalog_${targetBranchId}`, res.data);
        setProductImageMap((prev) => {
          const next = { ...prev };
          (res.data || []).forEach((p: any) => {
            next[p.productId] = { imageUrl: p.imageUrl, categoryName: p.categoryName };
          });
          return next;
        });
      })
      .catch((err: any) => {
        setLoadingCatalog(false);
        setApiError(
          err?.response?.data?.error ||
            'Máy chủ đang khởi động lại (khoảng 30 giây trên gói miễn phí) hoặc tạm mất kết nối. Vui lòng chờ giây lát hoặc bấm Thử lại.'
        );
        if (isTransientServerWakeError(err) && !hasScheduledRetryRef.current) {
          hasScheduledRetryRef.current = true;
          retryTimerRef.current = window.setTimeout(() => {
            loadBranchCatalog(targetBranchId);
          }, 3500);
        }
      });
  }, [branchId]);

  // Fetch full branch catalog once per branch change (filtering/search happens at 0ms on client)
  useEffect(() => {
    if (!branchId) return;
    loadBranchCatalog(branchId);
  }, [branchId, loadBranchCatalog]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [branchId, selectedCategory, deferredSearch]);

  // Decouple AI home recommendations from search & category clicks
  useEffect(() => {
    if (!branchId) return;
    const prefKey = user?.preferenceTags || 'Eat Clean';
    const cacheKey = `recs_${branchId}_${prefKey}`;
    const cachedRecs = readSwrCache<any[]>(cacheKey);
    if (cachedRecs) {
      setHomeRecs(cachedRecs);
    }
    api
      .post('/ai/recommend', {
        branchId,
        cartProductIds: [],
        preferenceTags: prefKey,
        topK: 4,
      })
      .then((res) => {
        const recs = res.data.recommendations || [];
        setHomeRecs(recs);
        writeSwrCache(cacheKey, recs);
      })
      .catch(() => {
        if (!cachedRecs) setHomeRecs([]);
      });
  }, [branchId, user?.preferenceTags]);

  const cartIdsKey = useMemo(
    () =>
      cart
        .map((c) => c.productId)
        .sort((a, b) => a - b)
        .join(','),
    [cart]
  );

  useEffect(() => {
    if (!cartIdsKey) {
      setAprioriRecs([]);
      return;
    }
    const cartProductIds = cartIdsKey.split(',').map(Number);
    api
      .post('/ai/recommend', {
        branchId,
        cartProductIds,
        preferenceTags: user?.preferenceTags || '',
        topK: 4,
      })
      .then((res) => {
        setAprioriRecs(res.data.recommendations || []);
        setAprioriStrategy(res.data.strategy || '');
      })
      .catch(() => setAprioriRecs([]));
  }, [cartIdsKey, branchId, user?.preferenceTags]);

  const loadMemberData = useCallback(() => {
    if (!user) return;
    Promise.all([api.get('/orders/loyalty/me'), api.get('/orders')])
      .then(([lRes, oRes]) => {
        setLoyalty(lRes.data);
        setMyOrders(oRes.data);
      })
      .catch(console.error);
  }, [user]);

  useEffect(() => {
    if (user) {
      loadMemberData();
      setProfileName(user.fullName || '');
      setProfileEmail(user.email || '');
      setProfileBranchId(user.branchId || branches[0]?.id || 1);
      setProfileTags(
        user.preferenceTags
          ? user.preferenceTags.split(',').map((t) => t.trim()).filter(Boolean)
          : []
      );
    }
  }, [user?.id]);

  useEffect(() => {
    if (user && (tab === 'member' || tab === 'profile')) {
      loadMemberData();
    }
  }, [tab, user?.id]);

  useEffect(() => {
    const disconnect = createRealtimeConnection({
      phoneNumber: user?.phoneNumber,
      branchId,
      role: user?.role || 'Customer',
      onStatusChange: setRealtimeConnected,
      onPushNotification: (notif) => {
        dispatchIncomingPushEvent(notif);
      },
      onLoyaltyUpdated: (payload) => {
        setLoyalty((prev: any) => ({
          ...(prev || {}),
          phoneNumber: payload.phoneNumber,
          pointsBalance: payload.pointsBalance,
          totalSpent: payload.totalSpent,
          tier: payload.tier,
        }));
        loadMemberData();
        if (payload.message) showToast(payload.message);
      },
      onOrderCreated: (order) => {
        if (user) {
          setMyOrders((prev) =>
            prev.some((o) => o.id === order.id) ? prev : [order, ...prev]
          );
        }
      },
      onOrderStatusUpdated: (order) => {
        if (user) {
          setMyOrders((prev) => prev.map((o) => (o.id === order.id ? order : o)));
          setSelectedOrder((prev: any) => (prev && prev.id === order.id ? order : prev));
        }
      },
      onStockUpdated: () => {
        loadBranchCatalog(branchId);
      },
    });
    return disconnect;
  }, [user?.phoneNumber, branchId, loadBranchCatalog, loadMemberData, showToast]);

  const addToCart = useCallback((item: Omit<CartItem, 'quantity'>, qty = 1) => {
    if (item.stock <= 0) return;
    const mapped = productImageMapRef.current[item.productId];
    const enrichedItem: Omit<CartItem, 'quantity'> = {
      ...item,
      imageUrl: item.imageUrl ?? mapped?.imageUrl ?? null,
      categoryName: item.categoryName ?? mapped?.categoryName,
    };
    setCart((prev) => {
      const ex = prev.find((c) => c.productId === enrichedItem.productId);
      if (ex) {
        return prev.map((c) =>
          c.productId === enrichedItem.productId
            ? {
                ...c,
                imageUrl: c.imageUrl ?? enrichedItem.imageUrl,
                categoryName: c.categoryName ?? enrichedItem.categoryName,
                quantity: Math.min(c.stock, c.quantity + qty),
              }
            : c
        );
      }
      return [...prev, { ...enrichedItem, quantity: Math.min(enrichedItem.stock, qty) }];
    });
    showToast(`Đã thêm ${enrichedItem.name}`);
  }, [showToast]);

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
      if (paymentMethod === 1) {
        showToast(
          `Đặt hàng COD thành công ${data.orderCode}. Điểm thưởng (+${data.pointsEarned} điểm) sẽ tự động cộng khi hoàn tất thanh toán!`
        );
      } else {
        showToast(
          `Thanh toán thành công ${data.orderCode}! Đã cộng +${data.pointsEarned} điểm vào thẻ thành viên.`
        );
      }
      setTab('member');
      loadMemberData();
      loadAvailableVouchers();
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

  const handleSendShoppingMessage = async (presetText?: string) => {
    const content = (presetText ?? chatInput).trim();
    if (!content || loadingChat) return;

    const nextHistory = [...chatMessages, { role: 'user' as const, content }];
    setChatMessages(nextHistory);
    if (!presetText) setChatInput('');
    setLoadingChat(true);

    try {
      const { data } = await api.post('/ai/agents/shopping', {
        branchId,
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        currentCartProductIds: cart.map((c) => c.productId),
        customerPhone: user?.phoneNumber || null,
      });
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          modelUsed: data.modelUsed,
          toolTraces: data.toolTraces,
          cartProposal: data.cartProposal,
        },
      ]);
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err.response?.data?.error || 'Không thể kết nối AI Trợ lý lúc này. Vui lòng thử lại.',
        },
      ]);
    } finally {
      setLoadingChat(false);
    }
  };

  const handleApplyCartProposal = (proposal: NonNullable<(typeof chatMessages)[number]['cartProposal']>) => {
    if (!proposal?.items?.length) return;
    for (const ing of proposal.items) {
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
    if (proposal.voucherCode) {
      setVoucherCode(proposal.voucherCode);
    }
    if (user && proposal.recommendedPointsToRedeem > 0) {
      setPointsToRedeem(proposal.recommendedPointsToRedeem);
    }
    showToast(
      `Đã áp dụng ${proposal.items.length} sản phẩm` +
        (proposal.voucherCode ? ` và mã ${proposal.voucherCode}` : '') +
        ' vào giỏ hàng!'
    );
    setTab('cart');
  };

  const handleLogout = () => {
    clearAuthSession('customer');
    onAuthChange(null);
    setLoyalty(null);
    setMyOrders([]);
    setTab('shop');
  };

  const toggleProfileTag = (tag: string) => {
    setProfileTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      const { data } = await api.put('/auth/profile', {
        fullName: profileName,
        email: profileEmail || null,
        branchId: profileBranchId || null,
        preferenceTags: profileTags.join(','),
      });
      const access = getAccessToken('customer') || '';
      const refresh = getRefreshToken('customer') || '';
      saveAuthSession('customer', access, refresh, data);
      onAuthChange(data);
      loadMemberData();
      showToast('Đã cập nhật thông tin tài khoản!');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Không thể cập nhật thông tin cá nhân.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      alert('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (newPassword.trim().length < 6) {
      alert('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    setChangingPassword(true);
    try {
      await api.put('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Đổi mật khẩu thành công!');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Đổi mật khẩu thất bại.');
    } finally {
      setChangingPassword(false);
    }
  };

  const totalCartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);
  const subTotal = useMemo(() => cart.reduce((s, c) => s + c.price * c.quantity, 0), [cart]);

  const evaluateVoucher = useCallback(
    (v: any) => {
      const minOrder = v.minOrderAmount || 0;
      const meetsMin = subTotal >= minOrder;
      const meetsTarget =
        !v.targetProductId || cart.some((c) => c.productId === v.targetProductId);
      let discount =
        v.discountType === 'Percentage'
          ? Math.round((subTotal * (v.discountValue || 0)) / 100)
          : v.discountValue || 0;
      if (v.maxDiscountAmount && discount > v.maxDiscountAmount) {
        discount = v.maxDiscountAmount;
      }
      discount = Math.min(subTotal, Math.max(0, discount));
      return {
        eligible: meetsMin && meetsTarget,
        meetsMin,
        meetsTarget,
        shortfall: Math.max(0, minOrder - subTotal),
        estimatedDiscount: discount,
      };
    },
    [subTotal, cart]
  );

  const normalizedVoucherCode = voucherCode.trim().toUpperCase();
  const selectedVoucher = useMemo(
    () => availableVouchers.find((v) => v.code?.toUpperCase() === normalizedVoucherCode) || null,
    [availableVouchers, normalizedVoucherCode]
  );
  const selectedVoucherEval = useMemo(
    () => (selectedVoucher ? evaluateVoucher(selectedVoucher) : null),
    [selectedVoucher, evaluateVoucher]
  );
  const voucherDiscount =
    selectedVoucher && selectedVoucherEval?.eligible
      ? selectedVoucherEval.estimatedDiscount
      : 0;
  const maxRedeemablePoints = loyalty
    ? Math.min(loyalty.pointsBalance, Math.floor(Math.max(0, subTotal - voucherDiscount) / 1000))
    : 0;
  const effectivePointsDiscount = Math.min(
    pointsToRedeem * 1000,
    Math.max(0, subTotal - voucherDiscount)
  );
  const finalTotal = Math.max(0, subTotal - voucherDiscount - effectivePointsDiscount);

  const visibleVouchers = useMemo(() => {
    return [...availableVouchers]
      .filter((v) => {
        if (!normalizedVoucherCode) return true;
        if (selectedVoucher) return true;
        return (
          v.code?.toUpperCase().includes(normalizedVoucherCode) ||
          v.name?.toLowerCase().includes(normalizedVoucherCode.toLowerCase())
        );
      })
      .sort((a, b) => {
        const ea = evaluateVoucher(a);
        const eb = evaluateVoucher(b);
        if (ea.eligible !== eb.eligible) return ea.eligible ? -1 : 1;
        return eb.estimatedDiscount - ea.estimatedDiscount;
      });
  }, [availableVouchers, normalizedVoucherCode, selectedVoucher, evaluateVoucher]);

  const filteredProducts = useMemo(() => {
    const qRaw = deferredSearch.trim();
    const qLower = qRaw.toLowerCase();
    const qNorm = normalizeSearchText(qRaw);
    return products.filter((p) => {
      if (selectedCategory !== null && p.categoryId !== selectedCategory) return false;
      if (!qRaw) return true;
      return (
        normalizeSearchText(p.name || '').includes(qNorm) ||
        (p.barcode || '').toLowerCase().includes(qLower) ||
        normalizeSearchText(p.categoryName || '').includes(qNorm)
      );
    });
  }, [products, selectedCategory, deferredSearch]);

  const activeBranch = useMemo(() => branches.find((b) => b.id === branchId), [branches, branchId]);
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const paginatedProducts = useMemo(
    () => filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredProducts, currentPage]
  );
  const activeCategoryName =
    selectedCategory === null
      ? 'Tất cả nhóm sản phẩm'
      : categories.find((c) => c.id === selectedCategory)?.name || 'Nhóm sản phẩm';

  const tabs = [
    { key: 'shop' as const, label: 'Mua sắm', icon: ShoppingBag },
    { key: 'map' as const, label: 'Bản đồ', icon: MapIcon },
    { key: 'ai' as const, label: 'AI Trợ lý', icon: Sparkles },
    { key: 'cart' as const, label: 'Giỏ hàng', icon: ShoppingCart, badge: totalCartCount },
    { key: 'member' as const, label: 'Lịch sử', icon: CreditCard },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9fb] flex flex-col overflow-x-clip pb-20 lg:pb-0">
      {/* Minimalist Frosted Glass Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200/70 shadow-[0_1px_12px_rgba(15,23,42,0.06)]">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-5 h-14 lg:h-16 flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-3 lg:gap-4 min-w-0">
            <button onClick={() => setTab('shop')} className="flex items-center gap-2 cursor-pointer shrink-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-600/25">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-base tracking-tight text-slate-900">WinMart</span>
            </button>

            <div className="hidden lg:flex items-center gap-1.5 bg-slate-100/90 px-3 py-1.5 rounded-full text-xs max-w-[185px] xl:max-w-[235px]">
              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(Number(e.target.value));
                  setCart([]);
                  setVoucherCode('');
                  setVoucherPickerOpen(false);
                }}
                className="bg-transparent text-slate-700 font-semibold outline-none cursor-pointer w-full truncate"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Desktop Tabs */}
          <nav className="hidden lg:flex items-center gap-1 bg-slate-100/80 p-1 rounded-full shrink-0">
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
                  className={`relative px-3 xl:px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
                    <span>{t.label}</span>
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

          {/* Right User (Opens Personal Profile & Loyalty) + Push Notification Bell */}
          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell
              phoneNumber={user?.phoneNumber}
              branchId={branchId}
              role={user?.role || 'Customer'}
              manageRealtime={false}
              onNotificationToast={showToast}
            />
            {user ? (
              <button
                onClick={() => setTab('profile')}
                title="Thông tin tài khoản & Điểm tích lũy"
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 ${
                  tab === 'profile'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap max-w-[130px] sm:max-w-none truncate">{user.fullName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuth(true)}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-transform duration-150 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile/Tablet Slim Branch Picker (keeps sticky top bar compact) */}
        <div className="lg:hidden border-t border-slate-100 px-3 py-1.5 bg-white/95">
          {branches.length > 0 && (
            <div className="flex items-center gap-1.5 bg-slate-100/90 px-3 py-1 rounded-xl text-xs">
              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(Number(e.target.value));
                  setCart([]);
                  setVoucherCode('');
                  setVoucherPickerOpen(false);
                }}
                className="bg-transparent text-slate-700 font-semibold outline-none flex-1 min-w-0 truncate"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      {/* Main API Offline Warning Banner */}
      {apiError && (
        <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-5 pt-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-start sm:items-center gap-2.5 flex-1 min-w-[220px]">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
              <span>{apiError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                loadMeta(true);
                loadBranchCatalog(branchId);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-900 text-white text-[11px] font-semibold hover:bg-amber-800 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" /> Thử lại
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 bg-slate-900/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-2xl text-xs font-medium flex items-center gap-2 border border-white/10 max-w-[calc(100vw-2rem)]"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-5 py-5 sm:py-7">
          {/* TAB 1: SHOP */}
          {tab === 'shop' && (
            <div key="tab-shop" className="animate-tab-in space-y-8">
              {/* Luxury CSS Aurora Hero */}
              <div className="relative rounded-3xl overflow-hidden min-h-[165px] sm:min-h-[220px] flex items-center p-5 sm:p-10 shadow-xl">
                <LuxuryBackdrop theme="crimson" />
                <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-4 sm:gap-6 text-white">
                  <div className="max-w-xl">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-rose-200/90">
                      {activeBranch?.name || 'WinMart Đà Nẵng'}
                    </p>
                    <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mt-1.5 sm:mt-2 leading-tight">
                      Tươi mới chuẩn vị.
                      <br />
                      Đi chợ thông minh cùng AI.
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('ai')}
                    className="px-5 py-2.5 sm:px-6 sm:py-3 rounded-full bg-white text-slate-900 font-bold text-xs sm:text-sm shadow-2xl inline-flex items-center gap-2 transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-rose-600" /> Trò chuyện AI Trợ lý
                  </button>
                </div>
              </div>

              {/* Clean Search + Category Filter (single horizontal row on mobile) */}
              <div className="flex flex-col md:flex-row md:flex-wrap gap-3 md:items-center md:justify-between">
                <div className="relative min-w-0 w-full md:flex-1 md:max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm sản phẩm..."
                    className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200/80 rounded-full text-sm outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition"
                  />
                </div>
                <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-1 -mx-1 px-1 md:mx-0 md:px-0 md:pb-0 md:flex-wrap md:overflow-visible">
                  <button
                    onClick={() => setSelectedCategory(null)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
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
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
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
                    {homeRecs.map((r) => {
                      const imgMeta = productImageMap[r.productId];
                      return (
                        <div
                          key={r.productId}
                          className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 flex flex-col justify-between"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-slate-100">
                              <ProductImage
                                src={imgMeta?.imageUrl}
                                alt={r.name}
                                categoryName={imgMeta?.categoryName}
                                iconClassName="w-5 h-5"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm text-slate-900 line-clamp-2 leading-snug">{r.name}</p>
                              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{r.reason}</p>
                            </div>
                          </div>
                          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                            <span className="font-extrabold text-slate-900 text-sm">{formatVnd(r.price)}</span>
                            <button
                              onClick={() =>
                                addToCart({
                                  productId: r.productId,
                                  name: r.name,
                                  unit: r.unit,
                                  price: r.price,
                                  stock: r.stockAvailable,
                                  imageUrl: imgMeta?.imageUrl,
                                  categoryName: imgMeta?.categoryName,
                                })
                              }
                              className="w-8 h-8 rounded-full bg-slate-900 hover:bg-rose-600 text-white flex items-center justify-center transition-all duration-150 active:scale-90 cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Grouped & Paginated Product Grid */}
              <section ref={catalogSectionRef} className="space-y-4 scroll-mt-28 lg:scroll-mt-20">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">{activeCategoryName}</h3>
                  <span className="text-xs text-slate-400">
                    Hiển thị {filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} / {filteredProducts.length} sản phẩm
                  </span>
                </div>

                {loadingCatalog && filteredProducts.length === 0 ? (
                  <ProductCardSkeleton count={8} />
                ) : paginatedProducts.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/70 p-12 text-center text-sm text-slate-400">
                    Không tìm thấy sản phẩm phù hợp trong nhóm này.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                    {paginatedProducts.map((p, idx) => (
                      <ShopProductCard
                        key={p.productId}
                        product={p}
                        priority={currentPage === 1 && idx < 4}
                        onAdd={addToCart}
                      />
                    ))}
                  </div>
                )}

                {totalPages > 1 && (
                  <div className="pt-4 flex items-center justify-center gap-1.5">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => {
                        setCurrentPage((p) => Math.max(1, p - 1));
                        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      Trước
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <button
                        key={page}
                        onClick={() => {
                          setCurrentPage(page);
                          catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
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
                      onClick={() => {
                        setCurrentPage((p) => Math.min(totalPages, p + 1));
                        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      Sau
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 1B: GOOGLE MAPS BRANCH LOCATOR */}
          {tab === 'map' && (
            <div key="tab-map" className="animate-tab-in">
              <Suspense
                fallback={
                  <div className="bg-white rounded-3xl border border-slate-200/80 p-16 text-center text-xs text-slate-400">
                    Đang tải bản đồ chi nhánh...
                  </div>
                }
              >
                <CustomerBranchMap
                  branches={branches}
                  activeBranchId={branchId}
                  initialFocusBranchId={mapFocusBranchId}
                  onSelectBranch={(nextBranchId) => {
                    if (nextBranchId !== branchId) {
                      setBranchId(nextBranchId);
                      setCart([]);
                      setVoucherCode('');
                      setVoucherPickerOpen(false);
                    }
                    const chosen = branches.find((b) => b.id === nextBranchId);
                    showToast(`Đã chọn ${chosen?.name || 'chi nhánh'}`);
                    setTab('shop');
                  }}
                />
              </Suspense>
            </div>
          )}

          {/* TAB 2: AI SHOPPING AGENT + QUICK MEAL FORM */}
          {tab === 'ai' && (
            <div key="tab-ai" className="animate-tab-in space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">AI Trợ lý mua sắm WinMart</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tra cứu tồn kho thực tế tại <b>{activeBranch?.name}</b>, mã giảm giá và thẻ tích điểm.
                  </p>
                </div>
                <div className="inline-flex bg-white border border-slate-200/80 p-1 rounded-full">
                  <button
                    onClick={() => setAgentMode('chat')}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      agentMode === 'chat' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Trò chuyện AI Agent
                  </button>
                  <button
                    onClick={() => setAgentMode('form')}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      agentMode === 'form' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Form Thực đơn nhanh
                  </button>
                </div>
              </div>

              {agentMode === 'chat' ? (
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                  {/* Quick Prompts */}
                  <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap gap-2 bg-slate-50/60">
                    {[
                      'Gợi ý bữa tối Eat Clean cho 2 người ngân sách 180k kèm mã giảm giá',
                      'Chi nhánh có sản phẩm nào cận date đang ưu đãi không?',
                      'Lên combo bữa sáng nhanh dưới 120k và kiểm tra điểm của tôi',
                    ].map((preset) => (
                      <button
                        key={preset}
                        onClick={() => handleSendShoppingMessage(preset)}
                        disabled={loadingChat}
                        className="px-3.5 py-1.5 rounded-full bg-white border border-slate-200 hover:border-slate-900 text-xs font-medium text-slate-700 transition cursor-pointer disabled:opacity-50"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Conversation Stream */}
                  <div className="p-4 sm:p-6 space-y-5 min-h-[320px] max-h-[56vh] overflow-y-auto">
                    {chatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        } space-y-2.5`}
                      >
                        <div
                          className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                            msg.role === 'user'
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-50 border border-slate-200/70 text-slate-800'
                          }`}
                        >
                          {msg.content}
                        </div>

                        {/* Tool Traces */}
                        {msg.role === 'assistant' && msg.toolTraces && msg.toolTraces.length > 0 && (
                          <div className="max-w-2xl flex flex-wrap items-center gap-1.5">
                            {msg.modelUsed && (
                              <span className="text-[11px] font-mono text-slate-400 mr-1">
                                {msg.modelUsed}
                              </span>
                            )}
                            {msg.toolTraces.map((tr, tIdx) => (
                              <span
                                key={tIdx}
                                className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] text-slate-600"
                              >
                                <span className="font-mono text-slate-900">{tr.tool}</span> · {tr.summary}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Interactive 1-Tap Cart & Voucher Proposal Card */}
                        {msg.role === 'assistant' &&
                          msg.cartProposal &&
                          msg.cartProposal.items.length > 0 && (
                            <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
                                  Đề xuất giỏ hàng 1 chạm
                                </span>
                                <span className="text-xs text-slate-500">{msg.cartProposal.note}</span>
                              </div>

                              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                                {msg.cartProposal.items.map((ing) => (
                                  <div
                                    key={ing.productId}
                                    className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                                  >
                                    <span className="text-slate-700 font-medium">
                                      {ing.productName} × <b>{ing.quantity}</b> {ing.unit}
                                    </span>
                                    <span className="font-bold text-slate-900">
                                      {formatVnd(ing.lineTotal)}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                <div className="space-y-0.5 text-xs">
                                  <p className="text-slate-600">
                                    Tổng dự kiến:{' '}
                                    <b className="text-slate-900 text-sm">
                                      {formatVnd(msg.cartProposal.estimatedTotal)}
                                    </b>
                                    {msg.cartProposal.estimatedDiscount > 0 && (
                                      <span className="ml-2 text-emerald-700 font-semibold">
                                        (-{formatVnd(msg.cartProposal.estimatedDiscount)})
                                      </span>
                                    )}
                                  </p>
                                  {msg.cartProposal.voucherCode && (
                                    <p className="text-emerald-700 font-medium">
                                      Mã áp dụng: <span className="font-mono font-bold">{msg.cartProposal.voucherCode}</span>
                                    </p>
                                  )}
                                  {msg.cartProposal.recommendedPointsToRedeem > 0 && user && (
                                    <p className="text-slate-500">
                                      Gợi ý dùng {msg.cartProposal.recommendedPointsToRedeem} điểm thưởng
                                    </p>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleApplyCartProposal(msg.cartProposal!)}
                                  className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-transform duration-150 active:scale-95 cursor-pointer"
                                >
                                  Áp dụng giỏ hàng & mã giảm giá
                                </button>
                              </div>
                            </div>
                          )}
                      </div>
                    ))}

                    {loadingChat && (
                      <p className="text-xs text-slate-400">
                        AI Trợ lý đang kiểm tra tồn kho, voucher và điểm thưởng tại {activeBranch?.name}...
                      </p>
                    )}
                  </div>

                  {/* Chat Input */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendShoppingMessage();
                    }}
                    className="px-6 py-4 border-t border-slate-100 flex items-center gap-3 bg-slate-50/50"
                  >
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Nhập nhu cầu (VD: Bữa tối 150k, đồ cận date...)"
                      className="flex-1 min-w-0 h-11 px-4 rounded-full bg-white border border-slate-200 text-sm outline-none focus:border-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={loadingChat || !chatInput.trim()}
                      className="h-11 px-6 rounded-full bg-slate-900 hover:bg-rose-600 text-white text-xs font-bold transition-all duration-150 active:scale-95 cursor-pointer disabled:opacity-40"
                    >
                      Gửi
                    </button>
                  </form>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleGenerateMealPlan}
                    className="lg:col-span-5 bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm space-y-5 h-fit"
                  >
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900">Lên thực đơn theo ngân sách</h3>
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

                    <button
                      type="submit"
                      disabled={loadingMeal}
                      className="w-full py-3 rounded-xl bg-slate-900 hover:bg-rose-600 text-white font-semibold text-sm transition-all duration-150 active:scale-98 cursor-pointer disabled:opacity-50"
                    >
                      {loadingMeal ? 'AI đang thiết kế thực đơn...' : 'Tạo thực đơn thông minh'}
                    </button>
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
                          <button
                            type="button"
                            onClick={handleAddMealPlanToCart}
                            className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-lg shadow-rose-600/25 transition-transform duration-150 active:scale-95 cursor-pointer"
                          >
                            Thêm tất cả vào giỏ (1 chạm)
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CART */}
          {tab === 'cart' && (
            <div key="tab-cart" className="animate-tab-in grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-5">
                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
                  <h2 className="font-bold text-lg text-slate-900 mb-4">Giỏ hàng</h2>
                  {cart.length === 0 ? (
                    <p className="text-sm text-slate-400 py-10 text-center">Giỏ hàng đang trống.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {cart.map((item) => {
                        const imgMeta = productImageMap[item.productId];
                        return (
                          <div key={item.productId} className="py-3.5 flex items-center justify-between gap-3">
                            <div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-100 shrink-0">
                              <ProductImage
                                src={item.imageUrl ?? imgMeta?.imageUrl}
                                alt={item.name}
                                categoryName={item.categoryName ?? imgMeta?.categoryName}
                                iconClassName="w-5 h-5"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-sm text-slate-900 truncate">{item.name}</p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {formatVnd(item.price)} / {item.unit}
                              </p>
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
                        );
                      })}
                    </div>
                  )}
                </div>

                {aprioriRecs.length > 0 && (
                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <p className="text-xs font-bold text-slate-900">
                        Gợi ý thường mua kèm
                      </p>
                      <span
                        title={aprioriStrategy}
                        className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-semibold"
                      >
                        Gợi ý thông minh
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {aprioriRecs.map((r) => {
                        const imgMeta = productImageMap[r.productId];
                        return (
                          <div key={r.productId} className="p-3 rounded-2xl bg-slate-50 flex justify-between items-center gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200/70 shrink-0">
                                <ProductImage
                                  src={imgMeta?.imageUrl}
                                  alt={r.name}
                                  categoryName={imgMeta?.categoryName}
                                  iconClassName="w-4 h-4"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">{r.name}</p>
                                <p className="text-[11px] text-slate-500 mt-0.5">{formatVnd(r.price)}</p>
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                addToCart({
                                  productId: r.productId,
                                  name: r.name,
                                  unit: r.unit,
                                  price: r.price,
                                  stock: r.stockAvailable,
                                  imageUrl: imgMeta?.imageUrl,
                                  categoryName: imgMeta?.categoryName,
                                })
                              }
                              className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-semibold shrink-0 cursor-pointer"
                            >
                              + Thêm
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm space-y-4 h-fit">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-slate-900">Tóm tắt đơn hàng</h3>
                  {availableVouchers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoucherPickerOpen((o) => !o);
                        if (!voucherPickerOpen && availableVouchers.length === 0) loadAvailableVouchers();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                      {availableVouchers.length} voucher khả dụng
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div ref={voucherBoxRef} className="relative">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Mã giảm giá (Voucher)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        value={voucherCode}
                        onFocus={() => {
                          setVoucherPickerOpen(true);
                          if (availableVouchers.length === 0) loadAvailableVouchers();
                        }}
                        onClick={() => {
                          setVoucherPickerOpen(true);
                        }}
                        onChange={(e) => {
                          setVoucherCode(e.target.value.toUpperCase());
                          setVoucherPickerOpen(true);
                        }}
                        placeholder="Mã Voucher"
                        className="w-full pl-3.5 pr-12 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase font-mono outline-none focus:bg-white focus:border-slate-400"
                      />
                      <div className="absolute right-2 flex items-center gap-1">
                        {voucherCode && (
                          <button
                            type="button"
                            onClick={() => setVoucherCode('')}
                            title="Bỏ mã voucher"
                            className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !voucherPickerOpen;
                            setVoucherPickerOpen(next);
                            if (next && availableVouchers.length === 0) loadAvailableVouchers();
                          }}
                          title="Chọn voucher khả dụng"
                          className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              voucherPickerOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <AnimatePresence>
                      {voucherPickerOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.98 }}
                          transition={{ duration: 0.15 }}
                          className="absolute left-0 right-0 sm:right-auto w-full sm:w-[360px] mt-2 z-30 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                              <Tag className="w-3.5 h-3.5 text-rose-600" />
                              Voucher khả dụng ({visibleVouchers.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => setVoucherPickerOpen(false)}
                              className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              Đóng
                            </button>
                          </div>

                          <div className="max-h-72 overflow-y-auto p-2.5 space-y-2">
                            {loadingVouchers ? (
                              <p className="text-xs text-slate-400 text-center py-6">
                                Đang tải voucher khả dụng...
                              </p>
                            ) : visibleVouchers.length === 0 ? (
                              <p className="text-xs text-slate-400 text-center py-6 px-3">
                                Không còn voucher nào khả dụng cho tài khoản của bạn tại chi nhánh này.
                              </p>
                            ) : (
                              visibleVouchers.map((v) => {
                                const evalRes = evaluateVoucher(v);
                                const isSelected =
                                  normalizedVoucherCode === v.code?.toUpperCase();
                                const remaining = Math.max(
                                  0,
                                  (v.usageLimit || 0) - (v.usedCount || 0)
                                );
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    disabled={!evalRes.eligible}
                                    onClick={() => {
                                      setVoucherCode(isSelected ? '' : v.code);
                                      setVoucherPickerOpen(false);
                                    }}
                                    className={`w-full text-left p-3 rounded-xl border transition ${
                                      isSelected
                                        ? 'border-rose-500 bg-rose-50/70'
                                        : evalRes.eligible
                                        ? 'border-slate-200 bg-white hover:border-slate-900 cursor-pointer'
                                        : 'border-slate-100 bg-slate-50/80 opacity-65 cursor-not-allowed'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold">
                                          {v.code}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">
                                          {v.voucherType === 'NearExpiryClearance'
                                            ? 'Xả cận date'
                                            : v.voucherType === 'Holiday'
                                            ? 'Dịp lễ'
                                            : 'Ưu đãi'}
                                        </span>
                                      </div>
                                      <span className="text-[11px] font-bold text-rose-600 shrink-0">
                                        {v.discountType === 'Percentage'
                                          ? `-${v.discountValue}%`
                                          : `-${formatVnd(v.discountValue)}`}
                                      </span>
                                    </div>

                                    <p className="text-xs font-semibold text-slate-900 mt-1.5">
                                      {v.name}
                                    </p>

                                    <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 text-[11px] text-slate-500">
                                      <span>
                                        Đơn tối thiểu {formatVnd(v.minOrderAmount)}
                                        {v.maxDiscountAmount
                                          ? ` · Tối đa ${formatVnd(v.maxDiscountAmount)}`
                                          : ''}
                                      </span>
                                      <span>
                                        HSD {formatDate(v.endDate)} · Còn {remaining} lượt
                                      </span>
                                    </div>

                                    {v.targetProductName && (
                                      <p className="text-[11px] text-slate-600 mt-1">
                                        Áp dụng SP: <b>{v.targetProductName}</b>
                                      </p>
                                    )}

                                    <div className="mt-2 flex items-center justify-between">
                                      {evalRes.eligible ? (
                                        <>
                                          <span className="text-[11px] font-bold text-emerald-700">
                                            Tiết kiệm {formatVnd(evalRes.estimatedDiscount)}
                                          </span>
                                          <span
                                            className={`text-[11px] font-bold ${
                                              isSelected ? 'text-rose-600' : 'text-slate-900'
                                            }`}
                                          >
                                            {isSelected ? 'Đang chọn (Bỏ chọn)' : 'Áp dụng'}
                                          </span>
                                        </>
                                      ) : (
                                        <span className="text-[11px] font-semibold text-amber-700">
                                          {!evalRes.meetsMin
                                            ? `Mua thêm ${formatVnd(evalRes.shortfall)} để dùng mã`
                                            : `Cần thêm "${v.targetProductName || 'sản phẩm chỉ định'}" vào giỏ`}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="relative">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Đổi điểm (1đ = 1.000đ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={loyalty?.pointsBalance ?? 0}
                      value={pointsToRedeem}
                      onChange={(e) =>
                        setPointsToRedeem(
                          Math.min(loyalty?.pointsBalance ?? 999999, Math.max(0, Number(e.target.value)))
                        )
                      }
                      placeholder="Số điểm muốn đổi"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white"
                    />
                  </div>
                </div>

                {selectedVoucher && selectedVoucherEval && (
                  <div
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs ${
                      selectedVoucherEval.eligible
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                        : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                    }`}
                  >
                    {selectedVoucherEval.eligible ? (
                      <span>
                        Áp dụng <b>{selectedVoucher.code}</b>: giảm{' '}
                        <b>{formatVnd(voucherDiscount)}</b>
                      </span>
                    ) : (
                      <span>
                        Mã <b>{selectedVoucher.code}</b>:{' '}
                        {!selectedVoucherEval.meetsMin
                          ? `cần mua thêm ${formatVnd(selectedVoucherEval.shortfall)}`
                          : `cần có "${selectedVoucher.targetProductName || 'sản phẩm chỉ định'}" trong giỏ`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setVoucherCode('')}
                      className="font-semibold underline ml-2 shrink-0 cursor-pointer"
                    >
                      Bỏ mã
                    </button>
                  </div>
                )}

                {user && loyalty && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span>
                      Khả dụng: <b className="text-emerald-700">{loyalty.pointsBalance} điểm</b> (1đ = 1.000đ)
                    </span>
                    {loyalty.pointsBalance > 0 && (
                      <button
                        type="button"
                        onClick={() => setPointsToRedeem(maxRedeemablePoints)}
                        className="font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Dùng tối đa
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Tạm tính ({totalCartCount} sản phẩm)</span>
                    <span>{formatVnd(subTotal)}</span>
                  </div>
                  {voucherDiscount > 0 && selectedVoucher && (
                    <div className="flex justify-between text-xs text-emerald-700">
                      <span>Giảm Voucher ({selectedVoucher.code})</span>
                      <span>-{formatVnd(voucherDiscount)}</span>
                    </div>
                  )}
                  {effectivePointsDiscount > 0 && (
                    <div className="flex justify-between text-xs text-emerald-700">
                      <span>Giảm từ đổi điểm</span>
                      <span>-{formatVnd(effectivePointsDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-2">
                    <span className="text-sm font-semibold text-slate-800">Tổng thanh toán</span>
                    <span className="text-2xl font-extrabold text-slate-900">
                      {formatVnd(finalTotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={openCheckoutModal}
                  disabled={cart.length === 0}
                  className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-rose-600 text-white font-bold text-sm transition-all duration-150 active:scale-98 cursor-pointer disabled:opacity-40"
                >
                  {user ? 'Tiến hành thanh toán' : 'Đăng nhập để đặt hàng'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: ORDER HISTORY */}
          {tab === 'member' && user && (
            <div key="tab-member" className="animate-tab-in space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <h2 className="text-xl font-extrabold text-slate-900">Lịch sử đơn hàng O2O</h2>
                  <span className="text-xs text-slate-400">{myOrders.length} đơn hàng</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="px-4 py-2 rounded-full bg-white border border-slate-200 hover:border-slate-900 text-xs font-semibold text-slate-700 transition cursor-pointer"
                >
                  Xem tài khoản cá nhân & điểm tích lũy ({loyalty?.pointsBalance ?? 0} điểm) →
                </button>
              </div>

              {myOrders.length === 0 ? (
                <div className="bg-white p-12 rounded-3xl border border-slate-200/80 text-center text-slate-400 text-sm">
                  Chưa có hóa đơn nào.
                </div>
              ) : (
                <div className="space-y-3">
                  {myOrders.map((o) => (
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
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PERSONAL ACCOUNT & LOYALTY POINTS */}
          {tab === 'profile' && user && (
            <div key="tab-profile" className="animate-tab-in grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Loyalty Points, Tier Progress, Member QR & Point History */}
              <div className="lg:col-span-5 space-y-5">
                <div className="relative rounded-3xl overflow-hidden text-white p-7 shadow-2xl">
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

                    <div className="grid grid-cols-2 gap-3 text-center">
                      <div className="bg-white/10 backdrop-blur rounded-2xl p-3.5">
                        <p className="text-2xl font-extrabold">{loyalty?.pointsBalance ?? 0}</p>
                        <p className="text-[11px] text-white/80 mt-0.5">
                          Điểm (= {formatVnd((loyalty?.pointsBalance ?? 0) * 1000)})
                        </p>
                      </div>
                      <div className="bg-white/10 backdrop-blur rounded-2xl p-3.5">
                        <p className="text-base font-extrabold mt-1">{formatVnd(loyalty?.totalSpent ?? 0)}</p>
                        <p className="text-[11px] text-white/80 mt-0.5">Tổng chi tiêu O2O</p>
                      </div>
                    </div>

                    {/* Tier Progress */}
                    {(() => {
                      const spent = Number(loyalty?.totalSpent ?? 0);
                      const nextTarget = spent < 2_000_000 ? 2_000_000 : 5_000_000;
                      const nextLabel = spent < 2_000_000 ? 'Silver (2.000.000đ)' : 'Gold (5.000.000đ)';
                      const pct = Math.min(100, Math.round((spent / nextTarget) * 100));
                      return (
                        <div className="bg-black/20 rounded-2xl p-3.5 space-y-1.5">
                          <div className="flex justify-between text-[11px] text-white/80">
                            <span>{spent >= 5_000_000 ? 'Đã đạt hạng cao nhất (Gold)' : `Tiến trình lên ${nextLabel}`}</span>
                            <span className="font-bold">{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
                            <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })()}

                    <div className="bg-white text-slate-900 rounded-2xl p-5 flex flex-col items-center gap-2 shadow-inner">
                      <QrCode className="w-24 h-24 text-slate-900" />
                      <p className="font-mono text-[11px] font-bold text-slate-600">
                        {loyalty?.memberQrPayload || `FRESHMART:MEMBER:${user.phoneNumber}`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Live Point Transactions History inside Personal Account */}
                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Biến động điểm thưởng</h3>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          realtimeConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'
                        }`}
                      />
                      {realtimeConnected ? 'Đang đồng bộ trực tiếp' : 'Đang kết nối...'}
                    </span>
                  </div>

                  {!loyalty?.recentTransactions?.length ? (
                    <p className="py-6 text-center text-slate-400 text-xs">
                      Chưa có biến động điểm thưởng nào.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {loyalty.recentTransactions.map((pt: any) => (
                        <div key={pt.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate">{pt.description}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {formatDate(pt.createdAt)} · Sau GD: {pt.balanceAfter} điểm
                            </p>
                          </div>
                          <span
                            className={`font-mono font-bold shrink-0 ${
                              pt.pointsChange >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {pt.pointsChange > 0 ? `+${pt.pointsChange}` : pt.pointsChange}đ
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Personal Info Form + Change Password + Logout */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-xl font-extrabold text-slate-900">Thông tin tài khoản cá nhân</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Quản lý hồ sơ thành viên O2O và sở thích mua sắm AI
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white text-xs font-bold transition cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Đăng xuất
                    </button>
                  </div>

                  <form onSubmit={handleSaveProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">Họ và tên</label>
                        <input
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-900"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Số điện thoại (Khóa đồng bộ điểm O2O)
                        </label>
                        <input
                          value={user.phoneNumber}
                          disabled
                          className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-mono text-slate-500 cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email</label>
                        <input
                          type="email"
                          value={profileEmail}
                          onChange={(e) => setProfileEmail(e.target.value)}
                          placeholder="email@winmart-dn.vn"
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">Chi nhánh mặc định</label>
                        <select
                          value={profileBranchId}
                          onChange={(e) => setProfileBranchId(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-900"
                        >
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-2">
                        Thẻ nhu cầu dinh dưỡng (AI cá nhân hóa)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {PROFILE_PREF_TAGS.map((tag) => {
                          const active = profileTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleProfileTag(tag)}
                              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-rose-600 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        {savingProfile ? 'Đang lưu...' : 'Lưu thông tin cá nhân'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Change Password Card */}
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-4">
                  <h3 className="text-base font-bold text-slate-900">Đổi mật khẩu</h3>
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Mật khẩu hiện tại
                        </label>
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-900"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Mật khẩu mới
                        </label>
                        <input
                          type="password"
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-900"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Xác nhận mật khẩu mới
                        </label>
                        <input
                          type="password"
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-900"
                          required
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="px-5 py-2.5 rounded-xl border border-slate-300 hover:border-slate-900 hover:bg-slate-900 text-slate-800 hover:text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        {changingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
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
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setMapFocusBranchId(b.id);
                  setTab('map');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="block w-full text-left truncate hover:text-rose-600 transition cursor-pointer"
              >
                <span className="font-mono font-semibold text-slate-700 mr-1.5">{b.code}</span>
                {b.name} — {b.address}
              </button>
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

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-sm border-t border-slate-200/80 shadow-[0_-2px_12px_rgba(15,23,42,0.06)] px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-5 gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  if (t.key === 'member' && !user) setShowAuth(true);
                  else setTab(t.key);
                }}
                className={`relative py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full">{t.label}</span>
                {t.badge ? (
                  <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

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
                  <div className="space-y-3">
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
                          onChange={(e) => {
                            setAddress(e.target.value);
                            setDeliveryCoords(null);
                          }}
                          placeholder="45 Bạch Đằng..."
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-slate-900"
                          required
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={locatingDelivery}
                          onClick={async () => {
                            setLocatingDelivery(true);
                            try {
                              const coords = await getBrowserCurrentLocation();
                              setDeliveryCoords({ lat: coords.lat, lng: coords.lng });
                              setShowDeliveryMapPreview(true);
                              const place = await reverseGeocodeCoords(coords.lat, coords.lng);
                              if (place?.shortAddress) {
                                setAddress(place.shortAddress);
                              } else {
                                setAddress(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
                              }
                              if (place?.district) {
                                const dnDistricts = [
                                  'Quận Hải Châu, TP. Đà Nẵng',
                                  'Quận Sơn Trà, TP. Đà Nẵng',
                                  'Quận Thanh Khê, TP. Đà Nẵng',
                                  'Quận Ngũ Hành Sơn, TP. Đà Nẵng',
                                  'Quận Cẩm Lệ, TP. Đà Nẵng',
                                  'Quận Liên Chiểu, TP. Đà Nẵng',
                                ];
                                const normalized = normalizeSearchText(place.district);
                                const matched = dnDistricts.find((d) =>
                                  normalized.includes(
                                    normalizeSearchText(d.replace('Quận ', '').replace(', TP. Đà Nẵng', ''))
                                  )
                                );
                                if (matched) setDistrict(matched);
                              }
                              showToast('Đã lấy vị trí GPS hiện tại của bạn');
                            } catch {
                              alert(
                                'Không đọc được vị trí hiện tại. Vui lòng cấp quyền Vị trí trên trình duyệt và thử lại.'
                              );
                            } finally {
                              setLocatingDelivery(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer disabled:opacity-50"
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          <span>{locatingDelivery ? 'Đang đọc GPS...' : 'Lấy vị trí hiện tại'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowDeliveryMapPreview((v) => !v)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          <MapIcon className="w-3.5 h-3.5" />
                          <span>
                            {showDeliveryMapPreview
                              ? 'Ẩn bản đồ vị trí giao'
                              : 'Xem vị trí giao trên Google Maps'}
                          </span>
                        </button>
                      </div>

                      {address.trim() && (
                        <a
                          href={
                            deliveryCoords
                              ? buildGoogleMapsSearchUrl(`${deliveryCoords.lat},${deliveryCoords.lng}`)
                              : buildGoogleMapsSearchUrl(`${address.trim()}, ${district}`)
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-950"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Mở Google Maps
                        </a>
                      )}
                    </div>

                    {showDeliveryMapPreview && (deliveryCoords || address.trim()) && (
                      <div className="h-[200px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                        <iframe
                          title="Google Maps - Địa chỉ giao hàng"
                          src={
                            deliveryCoords
                              ? buildGoogleMapUserLocationEmbedUrl(deliveryCoords.lat, deliveryCoords.lng)
                              : buildGoogleMapAddressEmbedUrl(`${address.trim()}, ${district}`)
                          }
                          className="w-full h-full border-0"
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Nhận trực tiếp tại quầy: <b>{activeBranch?.name}</b> ({activeBranch?.address})
                      </span>
                      {activeBranch && (
                        <a
                          href={buildGoogleMapsDirectionsUrl(
                            activeBranch.latitude,
                            activeBranch.longitude
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          Chỉ đường Google Maps
                        </a>
                      )}
                    </div>

                    {activeBranch && (
                      <div className="h-[200px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                        <iframe
                          title={`Google Maps - ${activeBranch.name}`}
                          src={buildGoogleMapCoordsEmbedUrl(
                            activeBranch.latitude,
                            activeBranch.longitude
                          )}
                          className="w-full h-full border-0"
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                        />
                      </div>
                    )}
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
                  <Suspense fallback={<div className="p-4 text-center text-xs text-slate-400">Đang tạo mã VietQR...</div>}>
                    <VietQrPaymentCard
                      amount={finalTotal}
                      transferNote={paymentRefCode}
                    />
                  </Suspense>
                )}
              </div>

              {/* 3. Summary & Confirm */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">Tổng thanh toán ({totalCartCount} sản phẩm)</p>
                  <p className="text-2xl font-extrabold text-slate-950">
                    {formatVnd(finalTotal)}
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
        <Suspense fallback={null}>
          <CustomerAuthModal
            onClose={() => setShowAuth(false)}
            onSuccess={(u, msg) => {
              onAuthChange(u);
              setShowAuth(false);
              if (msg) showToast(msg);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
