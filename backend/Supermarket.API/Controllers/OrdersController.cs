using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
using Supermarket.API.Services;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class OrdersController : ControllerBase
{
    private readonly IOrderService _orderService;

    public OrdersController(IOrderService orderService)
    {
        _orderService = orderService;
    }

    private int GetCurrentUserId() => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private UserRole GetCurrentRole() => Enum.Parse<UserRole>(User.FindFirstValue(ClaimTypes.Role)!);
    private int? GetUserBranchId() => int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : null;

    [HttpPost]
    public async Task<ActionResult<OrderDto>> CreateOrder([FromBody] CreateOrderRequest request)
    {
        var role = GetCurrentRole();
        if (role == UserRole.Customer && request.Channel != OrderChannel.Online)
            throw new UnauthorizedAccessException("Khách hàng chỉ được đặt đơn qua kênh Online.");

        if ((role == UserRole.Staff || role == UserRole.StoreManager) && GetUserBranchId() != request.BranchId)
            throw new UnauthorizedAccessException("Nhân viên chỉ được tạo hóa đơn tại chi nhánh mình phụ trách.");

        var order = await _orderService.CreateOrderAsync(request, GetCurrentUserId(), role);
        return Ok(order);
    }

    [HttpGet]
    public async Task<ActionResult<List<OrderDto>>> GetOrders(
        [FromQuery] int? branchId,
        [FromQuery] OrderChannel? channel,
        [FromQuery] OrderStatus? status)
    {
        var role = GetCurrentRole();
        if (role == UserRole.Customer)
        {
            var phone = User.FindFirstValue(ClaimTypes.MobilePhone);
            return Ok(await _orderService.GetOrdersAsync(null, null, status, GetCurrentUserId(), phone));
        }

        int? effectiveBranch = role == UserRole.Admin ? branchId : GetUserBranchId();
        return Ok(await _orderService.GetOrdersAsync(effectiveBranch, channel, status, null, null));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<OrderDto>> GetById(int id)
    {
        return Ok(await _orderService.GetOrderByIdAsync(id));
    }

    [Authorize(Roles = "Admin,StoreManager,Staff")]
    [HttpPut("{id:int}/status")]
    public async Task<ActionResult<OrderDto>> UpdateStatus(int id, [FromBody] UpdateOrderStatusRequest request)
    {
        return Ok(await _orderService.UpdateOrderStatusAsync(id, request));
    }

    [HttpGet("loyalty/me")]
    public async Task<ActionResult<LoyaltyDto>> GetMyLoyalty()
    {
        var phone = User.FindFirstValue(ClaimTypes.MobilePhone)
            ?? throw new InvalidOperationException("Không xác định được số điện thoại thành viên.");
        return Ok(await _orderService.GetLoyaltyByPhoneAsync(phone));
    }

    [Authorize(Roles = "Admin,StoreManager,Staff")]
    [HttpGet("loyalty/{phone}")]
    public async Task<ActionResult<LoyaltyDto>> LookupLoyaltyByPhone(string phone)
    {
        // Support scanning QR payload "FRESHMART:MEMBER:0909123456" directly!
        var cleaned = phone.StartsWith("FRESHMART:MEMBER:", StringComparison.OrdinalIgnoreCase)
            ? phone.Replace("FRESHMART:MEMBER:", "", StringComparison.OrdinalIgnoreCase)
            : phone;
        return Ok(await _orderService.GetLoyaltyByPhoneAsync(cleaned));
    }
}
