using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
using Supermarket.API.Repositories;

namespace Supermarket.API.Services;

public interface IOrderService
{
    Task<OrderDto> CreateOrderAsync(CreateOrderRequest request, int? actorUserId, UserRole actorRole);
    Task<List<OrderDto>> GetOrdersAsync(int? branchId, OrderChannel? channel, OrderStatus? status, int? customerUserId, string? customerPhone);
    Task<OrderDto> GetOrderByIdAsync(int orderId);
    Task<OrderDto> UpdateOrderStatusAsync(int orderId, UpdateOrderStatusRequest request);
    Task<LoyaltyDto> GetLoyaltyByPhoneAsync(string phoneNumber);
}

public class OrderService : IOrderService
{
    private readonly AppDbContext _context;
    private readonly IUnitOfWork _uow;
    private readonly IInventoryService _inventoryService;

    public OrderService(AppDbContext context, IUnitOfWork uow, IInventoryService inventoryService)
    {
        _context = context;
        _uow = uow;
        _inventoryService = inventoryService;
    }

    public async Task<OrderDto> CreateOrderAsync(CreateOrderRequest request, int? actorUserId, UserRole actorRole)
    {
        if (request.Items == null || request.Items.Count == 0)
            throw new ArgumentException("Đơn hàng phải có ít nhất 1 sản phẩm.");

        var branch = await _context.Branches.FindAsync(request.BranchId)
            ?? throw new KeyNotFoundException("Không tìm thấy chi nhánh.");
        if (!branch.IsActive)
            throw new InvalidOperationException("Chi nhánh này hiện đang tạm ngưng hoạt động.");

        string? customerPhone = request.CustomerPhone?.Trim();
        int? customerUserId = null;
        int? staffUserId = null;

        if (actorRole == UserRole.Customer && actorUserId.HasValue)
        {
            customerUserId = actorUserId;
            if (string.IsNullOrWhiteSpace(customerPhone))
            {
                customerPhone = await _context.Users
                    .Where(u => u.Id == actorUserId.Value)
                    .Select(u => u.PhoneNumber)
                    .FirstOrDefaultAsync();
            }
        }
        else if (actorUserId.HasValue)
        {
            staffUserId = actorUserId;
            if (!string.IsNullOrWhiteSpace(customerPhone))
            {
                customerUserId = await _context.Users
                    .Where(u => u.PhoneNumber == customerPhone)
                    .Select(u => (int?)u.Id)
                    .FirstOrDefaultAsync();
            }
        }

        // Retry loop for Optimistic Concurrency on InventoryBatch.RowVersion
        const int maxRetries = 3;
        for (int attempt = 1; attempt <= maxRetries; attempt++)
        {
            await _uow.BeginTransactionAsync();
            try
            {
                var orderCode = $"ORD-{DateTime.UtcNow:yyyyMMddHHmmss}-{Random.Shared.Next(100, 999)}";
                var order = new Order
                {
                    OrderCode = orderCode,
                    BranchId = request.BranchId,
                    CustomerUserId = customerUserId,
                    CustomerPhone = customerPhone,
                    StaffUserId = staffUserId,
                    Channel = request.Channel,
                    FulfillmentType = request.FulfillmentType,
                    Status = request.Channel == OrderChannel.POS ? OrderStatus.Completed : OrderStatus.Pending,
                    PaymentMethod = request.PaymentMethod,
                    ShippingAddress = request.ShippingAddress,
                    Note = request.Note,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow
                };

                decimal subTotal = 0;
                var txType = request.Channel == OrderChannel.POS
                    ? InventoryTransactionType.SalePOS
                    : InventoryTransactionType.SaleOnline;

                foreach (var itemReq in request.Items)
                {
                    if (itemReq.Quantity <= 0)
                        throw new ArgumentException("Số lượng sản phẩm phải lớn hơn 0.");

                    var product = await _context.Products.FindAsync(itemReq.ProductId)
                        ?? throw new KeyNotFoundException($"Không tìm thấy sản phẩm #{itemReq.ProductId}.");

                    var branchProduct = await _context.BranchProducts
                        .FirstOrDefaultAsync(bp => bp.BranchId == request.BranchId && bp.ProductId == itemReq.ProductId);

                    if (branchProduct != null && !branchProduct.IsAvailable)
                        throw new InvalidOperationException($"Sản phẩm '{product.Name}' hiện không kinh doanh tại chi nhánh này.");

                    decimal unitPrice = branchProduct?.BranchPrice ?? product.BasePrice;

                    // Deduct stock via FEFO
                    var deductions = await _inventoryService.DeductStockFefoAsync(
                        request.BranchId,
                        itemReq.ProductId,
                        itemReq.Quantity,
                        txType,
                        orderCode,
                        actorUserId
                    );

                    foreach (var d in deductions)
                    {
                        decimal lineTotal = unitPrice * d.QuantityDeducted;
                        subTotal += lineTotal;
                        order.Items.Add(new OrderItem
                        {
                            ProductId = product.Id,
                            BatchId = d.BatchId,
                            ProductName = product.Name,
                            BatchCode = d.BatchCode,
                            UnitPrice = unitPrice,
                            CostPrice = d.ImportPrice,
                            Quantity = d.QuantityDeducted,
                            LineTotal = lineTotal
                        });
                    }
                }

                order.SubTotal = subTotal;

                // Apply Voucher if provided
                decimal voucherDiscount = 0;
                if (!string.IsNullOrWhiteSpace(request.VoucherCode))
                {
                    var code = request.VoucherCode.Trim().ToUpperInvariant();
                    var now = DateTime.UtcNow;
                    var voucher = await _context.Vouchers.FirstOrDefaultAsync(v => v.Code == code)
                        ?? throw new InvalidOperationException($"Mã giảm giá '{code}' không tồn tại.");

                    if (!voucher.IsActive || voucher.StartDate > now || voucher.EndDate < now)
                        throw new InvalidOperationException("Mã giảm giá đã hết hạn hoặc chưa đến thời gian áp dụng.");

                    if (voucher.BranchId.HasValue && voucher.BranchId.Value != request.BranchId)
                        throw new InvalidOperationException("Mã giảm giá này không áp dụng tại chi nhánh đã chọn.");

                    if (voucher.UsedCount >= voucher.UsageLimit)
                        throw new InvalidOperationException("Mã giảm giá đã hết lượt sử dụng.");

                    if (subTotal < voucher.MinOrderAmount)
                        throw new InvalidOperationException($"Đơn hàng cần tối thiểu {voucher.MinOrderAmount:N0}đ để áp dụng mã này.");

                    if (voucher.TargetProductId.HasValue && !order.Items.Any(i => i.ProductId == voucher.TargetProductId.Value))
                        throw new InvalidOperationException("Mã giảm giá xả hàng chỉ áp dụng cho sản phẩm chỉ định trong giỏ.");

                    voucherDiscount = voucher.DiscountType == DiscountType.Percentage
                        ? Math.Round(subTotal * voucher.DiscountValue / 100m, 0)
                        : voucher.DiscountValue;

                    if (voucher.MaxDiscountAmount.HasValue && voucherDiscount > voucher.MaxDiscountAmount.Value)
                        voucherDiscount = voucher.MaxDiscountAmount.Value;

                    voucher.UsedCount += 1;
                    order.VoucherId = voucher.Id;
                    order.VoucherDiscount = voucherDiscount;
                }

                // Loyalty Points Redemption & Earning (O2O phone-linked)
                decimal pointsDiscount = 0;
                int pointsRedeemed = 0;
                CustomerLoyalty? loyalty = null;

                if (!string.IsNullOrWhiteSpace(customerPhone))
                {
                    loyalty = await _context.CustomerLoyalties
                        .FirstOrDefaultAsync(cl => cl.PhoneNumber == customerPhone);

                    if (loyalty == null)
                    {
                        loyalty = new CustomerLoyalty
                        {
                            PhoneNumber = customerPhone,
                            UserId = customerUserId,
                            CustomerName = customerUserId.HasValue
                                ? await _context.Users.Where(u => u.Id == customerUserId).Select(u => u.FullName).FirstOrDefaultAsync()
                                : $"Khách thành viên ({customerPhone})",
                            PointsBalance = 0,
                            TotalSpent = 0,
                            Tier = "Bronze"
                        };
                        _context.CustomerLoyalties.Add(loyalty);
                        await _context.SaveChangesAsync();
                    }

                    if (request.PointsToRedeem > 0)
                    {
                        if (loyalty.PointsBalance < request.PointsToRedeem)
                            throw new InvalidOperationException($"Điểm thưởng không đủ (hiện có {loyalty.PointsBalance} điểm).");

                        // 1 point = 1,000 VND
                        pointsRedeemed = request.PointsToRedeem;
                        pointsDiscount = Math.Min(pointsRedeemed * 1000m, Math.Max(0, subTotal - voucherDiscount));
                        loyalty.PointsBalance -= pointsRedeemed;
                    }
                }

                order.PointsRedeemed = pointsRedeemed;
                order.PointsDiscount = pointsDiscount;
                order.TotalAmount = Math.Max(0, subTotal - voucherDiscount - pointsDiscount);
                order.PointsEarned = (int)(order.TotalAmount / 10000m); // 1 point per 10,000 VND

                _context.Orders.Add(order);
                await _context.SaveChangesAsync();

                if (loyalty != null)
                {
                    if (pointsRedeemed > 0)
                    {
                        _context.PointTransactions.Add(new PointTransaction
                        {
                            CustomerLoyaltyId = loyalty.Id,
                            OrderId = order.Id,
                            TransactionType = PointTransactionType.Redeem,
                            PointsChange = -pointsRedeemed,
                            BalanceAfter = loyalty.PointsBalance,
                            Description = $"Đổi điểm cho đơn {order.OrderCode}"
                        });
                    }

                    if (order.PointsEarned > 0)
                    {
                        loyalty.PointsBalance += order.PointsEarned;
                        loyalty.TotalSpent += order.TotalAmount;
                        loyalty.Tier = loyalty.TotalSpent >= 10000000 ? "Platinum"
                            : loyalty.TotalSpent >= 5000000 ? "Gold"
                            : loyalty.TotalSpent >= 2000000 ? "Silver" : "Bronze";
                        loyalty.UpdatedAt = DateTime.UtcNow;

                        _context.PointTransactions.Add(new PointTransaction
                        {
                            CustomerLoyaltyId = loyalty.Id,
                            OrderId = order.Id,
                            TransactionType = PointTransactionType.Earn,
                            PointsChange = order.PointsEarned,
                            BalanceAfter = loyalty.PointsBalance,
                            Description = $"Tích điểm từ đơn {order.Channel} {order.OrderCode}"
                        });
                    }

                    await _context.SaveChangesAsync();
                }

                await _uow.CommitTransactionAsync();
                return await GetOrderByIdAsync(order.Id);
            }
            catch (DbUpdateConcurrencyException) when (attempt < maxRetries)
            {
                await _uow.RollbackTransactionAsync();
                _context.ChangeTracker.Clear();
            }
            catch
            {
                await _uow.RollbackTransactionAsync();
                throw;
            }
        }

        throw new DbUpdateConcurrencyException("Hệ thống bận do có nhiều giao dịch trừ kho cùng lúc. Vui lòng thử lại.");
    }

    public async Task<List<OrderDto>> GetOrdersAsync(int? branchId, OrderChannel? channel, OrderStatus? status, int? customerUserId, string? customerPhone)
    {
        var query = _context.Orders
            .Include(o => o.Branch)
            .Include(o => o.Items)
            .AsQueryable();

        if (branchId.HasValue)
            query = query.Where(o => o.BranchId == branchId.Value);
        if (channel.HasValue)
            query = query.Where(o => o.Channel == channel.Value);
        if (status.HasValue)
            query = query.Where(o => o.Status == status.Value);
        if (customerUserId.HasValue || !string.IsNullOrWhiteSpace(customerPhone))
        {
            query = query.Where(o =>
                (customerUserId.HasValue && o.CustomerUserId == customerUserId.Value) ||
                (!string.IsNullOrWhiteSpace(customerPhone) && o.CustomerPhone == customerPhone));
        }

        var orders = await query.OrderByDescending(o => o.CreatedAt).Take(100).ToListAsync();
        return orders.Select(MapOrderDto).ToList();
    }

    public async Task<OrderDto> GetOrderByIdAsync(int orderId)
    {
        var order = await _context.Orders
            .Include(o => o.Branch)
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == orderId)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn hàng.");

        return MapOrderDto(order);
    }

    public async Task<OrderDto> UpdateOrderStatusAsync(int orderId, UpdateOrderStatusRequest request)
    {
        var order = await _context.Orders
            .Include(o => o.Branch)
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == orderId)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn hàng.");

        order.Status = request.Status;
        if (!string.IsNullOrWhiteSpace(request.Note))
            order.Note = request.Note;
        order.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return MapOrderDto(order);
    }

    public async Task<LoyaltyDto> GetLoyaltyByPhoneAsync(string phoneNumber)
    {
        var phone = phoneNumber.Trim();
        var loyalty = await _context.CustomerLoyalties
            .Include(cl => cl.PointTransactions)
            .FirstOrDefaultAsync(cl => cl.PhoneNumber == phone);

        if (loyalty == null)
        {
            return new LoyaltyDto(
                0, phone, null, $"Khách mới ({phone})", 0, 0, "Bronze",
                $"FRESHMART:MEMBER:{phone}", new List<PointTransactionDto>()
            );
        }

        return new LoyaltyDto(
            loyalty.Id,
            loyalty.PhoneNumber,
            loyalty.UserId,
            loyalty.CustomerName,
            loyalty.PointsBalance,
            loyalty.TotalSpent,
            loyalty.Tier,
            $"FRESHMART:MEMBER:{loyalty.PhoneNumber}",
            loyalty.PointTransactions
                .OrderByDescending(pt => pt.CreatedAt)
                .Take(20)
                .Select(pt => new PointTransactionDto(
                    pt.Id, pt.OrderId, pt.TransactionType.ToString(),
                    pt.PointsChange, pt.BalanceAfter, pt.Description, pt.CreatedAt
                )).ToList()
        );
    }

    private static OrderDto MapOrderDto(Order o) => new(
        o.Id, o.OrderCode, o.BranchId, o.Branch.Name,
        o.CustomerUserId, o.CustomerPhone, o.StaffUserId,
        o.Channel.ToString(), o.FulfillmentType.ToString(), o.Status.ToString(),
        o.PaymentMethod.ToString(), o.ShippingAddress,
        o.SubTotal, o.VoucherDiscount, o.PointsRedeemed, o.PointsDiscount,
        o.TotalAmount, o.PointsEarned, o.Note, o.CreatedAt,
        o.Items.Select(i => new OrderItemDto(
            i.Id, i.ProductId, i.ProductName, i.BatchId, i.BatchCode,
            i.UnitPrice, i.Quantity, i.LineTotal
        )).ToList()
    );
}
