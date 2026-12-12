using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.API.DTOs;
using Supermarket.API.Services;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class NotificationsController : ControllerBase
{
    private readonly INotificationService _notificationService;

    public NotificationsController(INotificationService notificationService)
    {
        _notificationService = notificationService;
    }

    [HttpGet]
    public async Task<ActionResult<List<UserNotificationDto>>> GetNotifications(
        [FromQuery] string? phone,
        [FromQuery] int? branchId,
        [FromQuery] string? role,
        [FromQuery] int take = 30)
    {
        var effectivePhone = User.FindFirstValue(ClaimTypes.MobilePhone) ?? phone;
        var effectiveRole = User.FindFirstValue(ClaimTypes.Role) ?? role;
        var effectiveBranch = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : branchId;

        return Ok(await _notificationService.GetForRecipientAsync(effectivePhone, effectiveRole, effectiveBranch, take));
    }

    [HttpPut("{id:int}/read")]
    public async Task<ActionResult> MarkRead(int id)
    {
        await _notificationService.MarkReadAsync(id);
        return Ok(new { message = "Đã đánh dấu đã đọc." });
    }

    [HttpPut("read-all")]
    public async Task<ActionResult> MarkAllRead(
        [FromQuery] string? phone,
        [FromQuery] int? branchId,
        [FromQuery] string? role)
    {
        var effectivePhone = User.FindFirstValue(ClaimTypes.MobilePhone) ?? phone;
        var effectiveRole = User.FindFirstValue(ClaimTypes.Role) ?? role;
        var effectiveBranch = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : branchId;

        await _notificationService.MarkAllReadAsync(effectivePhone, effectiveRole, effectiveBranch);
        return Ok(new { message = "Đã đánh dấu tất cả thông báo là đã đọc." });
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("broadcast")]
    public async Task<ActionResult<UserNotificationDto>> Broadcast([FromBody] BroadcastNotificationRequest request)
    {
        var senderRole = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        var senderBranch = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : (int?)null;

        return Ok(await _notificationService.BroadcastAsync(request, senderRole, senderBranch));
    }

    [HttpPost("test")]
    public async Task<ActionResult<UserNotificationDto>> SendTest([FromBody] TestNotificationRequest? request)
    {
        var effectivePhone = User.FindFirstValue(ClaimTypes.MobilePhone) ?? request?.PhoneNumber;
        var effectiveBranch = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : request?.BranchId;
        var effectiveRole = User.FindFirstValue(ClaimTypes.Role) ?? request?.Role;

        var audience = !string.IsNullOrWhiteSpace(effectivePhone)
            ? "Phone"
            : effectiveBranch.HasValue && (effectiveRole is "StoreManager" or "Staff")
                ? "Branch"
                : "All";

        var dto = await _notificationService.CreateAndPushAsync(
            "Thông báo đẩy hoạt động tốt!",
            "Bạn sẽ nhận được cập nhật đơn hàng, điểm thưởng và ưu đãi WinMart Đà Nẵng ngay lập tức.",
            "System",
            audience,
            effectivePhone,
            effectiveBranch,
            "/customer"
        );
        return Ok(dto);
    }
}
