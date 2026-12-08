using Supermarket.API.Entities;

namespace Supermarket.API.DTOs;

public record OrderItemRequest(int ProductId, int Quantity);

public record CreateOrderRequest(
    int BranchId,
    OrderChannel Channel,
    OrderFulfillmentType FulfillmentType,
    PaymentMethod PaymentMethod,
    string? CustomerPhone,
    string? ShippingAddress,
    string? VoucherCode,
    int PointsToRedeem,
    string? Note,
    List<OrderItemRequest> Items
);

public record UpdateOrderStatusRequest(OrderStatus Status, string? Note);

public record OrderItemDto(
    int Id,
    int ProductId,
    string ProductName,
    int? BatchId,
    string? BatchCode,
    decimal UnitPrice,
    int Quantity,
    decimal LineTotal
);

public record OrderDto(
    int Id,
    string OrderCode,
    int BranchId,
    string BranchName,
    int? CustomerUserId,
    string? CustomerPhone,
    int? StaffUserId,
    string Channel,
    string FulfillmentType,
    string Status,
    string PaymentMethod,
    string? ShippingAddress,
    decimal SubTotal,
    decimal VoucherDiscount,
    int PointsRedeemed,
    decimal PointsDiscount,
    decimal TotalAmount,
    int PointsEarned,
    string? Note,
    DateTime CreatedAt,
    List<OrderItemDto> Items
);

public record VoucherDto(
    int Id,
    string Code,
    string Name,
    int? BranchId,
    string? BranchName,
    string VoucherType,
    string DiscountType,
    decimal DiscountValue,
    decimal MinOrderAmount,
    decimal? MaxDiscountAmount,
    int? TargetProductId,
    DateTime StartDate,
    DateTime EndDate,
    int UsageLimit,
    int UsedCount,
    bool IsActive,
    string? TargetProductName = null
);

public record CreateVoucherRequest(
    string Code,
    string Name,
    int? BranchId,
    VoucherType VoucherType,
    DiscountType DiscountType,
    decimal DiscountValue,
    decimal MinOrderAmount,
    decimal? MaxDiscountAmount,
    int? TargetProductId,
    DateTime StartDate,
    DateTime EndDate,
    int UsageLimit
);

public record PointTransactionDto(
    int Id,
    int? OrderId,
    string TransactionType,
    int PointsChange,
    int BalanceAfter,
    string? Description,
    DateTime CreatedAt
);

public record LoyaltyDto(
    int Id,
    string PhoneNumber,
    int? UserId,
    string? CustomerName,
    int PointsBalance,
    decimal TotalSpent,
    string Tier,
    string MemberQrPayload,
    List<PointTransactionDto> RecentTransactions
);
