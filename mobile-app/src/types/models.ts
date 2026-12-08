export type UserRole = 'Admin' | 'StoreManager' | 'Staff' | 'Customer';
export type TabKey = 'home' | 'ai' | 'cart' | 'member' | 'ops' | 'scanner';

export interface MobileUser {
  id: number;
  fullName: string;
  username?: string | null;
  email?: string | null;
  phoneNumber: string;
  role: UserRole;
  branchId?: number | null;
  branchName?: string | null;
  preferenceTags?: string | null;
  isActive?: boolean;
  createdAt?: string;
}

export interface BranchDto {
  id: number;
  code: string;
  name: string;
  address: string;
  phoneNumber?: string | null;
  latitude: number;
  longitude: number;
  isActive: boolean;
}

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
  productCount?: number;
}

export interface BranchProductStockDto {
  productId: number;
  barcode: string;
  name: string;
  categoryId: number;
  categoryName: string;
  unit: string;
  effectivePrice: number;
  basePrice: number;
  imageUrl?: string | null;
  description?: string | null;
  nutritionTags?: string | null;
  isAvailable: boolean;
  totalStock: number;
  nearestExpiryDate?: string | null;
  hasNearExpiryBatch: boolean;
}

export interface CartEntry {
  productId: number;
  name: string;
  unit: string;
  price: number;
  stock: number;
  quantity: number;
  categoryName?: string;
  imageUrl?: string | null;
}

export interface VoucherDto {
  id: number;
  code: string;
  name: string;
  branchId?: number | null;
  branchName?: string | null;
  voucherType: string;
  discountType: 'Percentage' | 'FixedAmount' | string;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number | null;
  targetProductId?: number | null;
  startDate: string;
  endDate: string;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  targetProductName?: string | null;
}

export interface OrderItemDto {
  id: number;
  productId: number;
  productName: string;
  batchId?: number | null;
  batchCode?: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDto {
  id: number;
  orderCode: string;
  branchId: number;
  branchName: string;
  customerUserId?: number | null;
  customerPhone?: string | null;
  staffUserId?: number | null;
  channel: 'POS' | 'Online' | string;
  fulfillmentType: string;
  status: string;
  paymentMethod: string;
  shippingAddress?: string | null;
  subTotal: number;
  voucherDiscount: number;
  pointsRedeemed: number;
  pointsDiscount: number;
  totalAmount: number;
  pointsEarned: number;
  note?: string | null;
  createdAt: string;
  items: OrderItemDto[];
}

export interface PointTransactionDto {
  id: number;
  orderId?: number | null;
  transactionType: string;
  pointsChange: number;
  balanceAfter: number;
  description?: string | null;
  createdAt: string;
}

export interface LoyaltyDto {
  id: number;
  phoneNumber: string;
  userId?: number | null;
  customerName?: string | null;
  pointsBalance: number;
  totalSpent: number;
  tier: string;
  memberQrPayload: string;
  recentTransactions: PointTransactionDto[];
}

export interface AiRecommendedItemDto {
  productId: number;
  name: string;
  price: number;
  unit: string;
  stockAvailable: number;
  reason: string;
  score: number;
}

export interface AiMealDishDto {
  dishName: string;
  mealTime: string;
  briefRecipe: string;
}

export interface AiMealIngredientDto {
  productId: number;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
  stockAvailable: number;
}

export interface AiMealPlanResponse {
  summary: string;
  estimatedCost: number;
  budget: number;
  modelUsed: string;
  dishes: AiMealDishDto[];
  ingredients: AiMealIngredientDto[];
}

export interface AgentToolTraceDto {
  tool: string;
  summary: string;
  resultCount: number;
}

export interface ShoppingCartProposalDto {
  items: AiMealIngredientDto[];
  voucherCode?: string | null;
  voucherName?: string | null;
  estimatedTotal: number;
  estimatedDiscount: number;
  recommendedPointsToRedeem: number;
  note: string;
}

export interface ShoppingChatMessage {
  role: 'user' | 'assistant';
  content: string;
  modelUsed?: string;
  toolTraces?: AgentToolTraceDto[];
  cartProposal?: ShoppingCartProposalDto | null;
}

export interface InventoryBatchDto {
  id: number;
  branchId: number;
  branchName: string;
  productId: number;
  barcode: string;
  productName: string;
  unit?: string;
  batchCode: string;
  manufactureDate: string;
  expiryDate: string;
  importPrice: number;
  quantityImported: number;
  quantityRemaining: number;
  daysUntilExpiry: number;
  isNearExpiry: boolean;
  isExpired: boolean;
}

export interface BranchRevenueDto {
  branchId: number;
  branchCode: string;
  branchName: string;
  totalOrders: number;
  posOrders: number;
  onlineOrders: number;
  revenue: number;
  estimatedProfit: number;
}

export interface TopProductDto {
  productId: number;
  barcode: string;
  productName: string;
  totalQuantitySold: number;
  totalRevenue: number;
}

export interface DashboardSummaryDto {
  totalRevenue: number;
  estimatedProfit: number;
  totalOrders: number;
  posOrders: number;
  onlineOrders: number;
  nearExpiryBatchCount: number;
  lowStockProductCount: number;
  branchRevenues: BranchRevenueDto[];
  topProducts: TopProductDto[];
}

export interface GoodsReceiptDto {
  id: number;
  receiptCode: string;
  branchId: number;
  branchName: string;
  productId: number;
  productName: string;
  batchCode: string;
  manufactureDate: string;
  expiryDate: string;
  importPrice: number;
  quantity: number;
  supplierName?: string | null;
  documentNumber?: string | null;
  note?: string | null;
  status: string;
  createdByUserId: number;
  createdByName: string;
  createdByUsername?: string | null;
  approvedByUserId?: number | null;
  approvedByName?: string | null;
  reviewNote?: string | null;
  createdAt: string;
}
