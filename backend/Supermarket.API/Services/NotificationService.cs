using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
using Supermarket.API.Hubs;

namespace Supermarket.API.Services;

public interface INotificationService
{
    Task<UserNotificationDto> CreateAndPushAsync(
        string title,
        string body,
        string type = "System",
        string targetAudience = "All",
        string? targetPhone = null,
        int? targetBranchId = null,
        string? actionUrl = null);

    Task<List<UserNotificationDto>> GetForRecipientAsync(
        string? phoneNumber,
        string? role,
        int? branchId,
        int take = 30);

    Task MarkReadAsync(int id);
    Task MarkAllReadAsync(string? phoneNumber, string? role, int? branchId);
    Task<UserNotificationDto> BroadcastAsync(
        BroadcastNotificationRequest request,
        string senderRole,
        int? senderBranchId);
}

public class NotificationService : INotificationService
{
    private readonly AppDbContext _context;
    private readonly IHubContext<RealtimeHub> _hubContext;

    public NotificationService(AppDbContext context, IHubContext<RealtimeHub> hubContext)
    {
        _context = context;
        _hubContext = hubContext;
    }

    public async Task<UserNotificationDto> CreateAndPushAsync(
        string title,
        string body,
        string type = "System",
        string targetAudience = "All",
        string? targetPhone = null,
        int? targetBranchId = null,
        string? actionUrl = null)
    {
        var normalizedPhone = PhoneNormalizer.Normalize(targetPhone);
        var entity = new UserNotification
        {
            Title = title.Trim(),
            Body = body.Trim(),
            Type = string.IsNullOrWhiteSpace(type) ? "System" : type.Trim(),
            TargetAudience = string.IsNullOrWhiteSpace(targetAudience) ? "All" : targetAudience.Trim(),
            TargetPhone = normalizedPhone,
            TargetBranchId = targetBranchId,
            ActionUrl = string.IsNullOrWhiteSpace(actionUrl) ? null : actionUrl.Trim(),
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };

        _context.UserNotifications.Add(entity);
        await _context.SaveChangesAsync();

        var dto = MapDto(entity);
        await DispatchSignalRAsync(dto);
        return dto;
    }

    public async Task<List<UserNotificationDto>> GetForRecipientAsync(
        string? phoneNumber,
        string? role,
        int? branchId,
        int take = 30)
    {
        var normalizedPhone = PhoneNormalizer.Normalize(phoneNumber);
        var cleanRole = (role ?? string.Empty).Trim();
        var isInternal = cleanRole is "Admin" or "StoreManager" or "Staff";
        var limit = Math.Clamp(take, 1, 100);

        var query = BuildRecipientFilter(_context.UserNotifications.AsNoTracking(), normalizedPhone, cleanRole, isInternal, branchId);

        return await query
            .OrderByDescending(n => n.CreatedAt)
            .ThenByDescending(n => n.Id)
            .Take(limit)
            .Select(n => new UserNotificationDto(
                n.Id,
                n.Title,
                n.Body,
                n.Type,
                n.TargetAudience,
                n.TargetPhone,
                n.TargetBranchId,
                n.ActionUrl,
                n.IsRead,
                n.CreatedAt
            ))
            .ToListAsync();
    }

    public async Task MarkReadAsync(int id)
    {
        var notif = await _context.UserNotifications.FirstOrDefaultAsync(n => n.Id == id)
            ?? throw new KeyNotFoundException("Không tìm thấy thông báo.");
        if (!notif.IsRead)
        {
            notif.IsRead = true;
            await _context.SaveChangesAsync();
        }
    }

    public async Task MarkAllReadAsync(string? phoneNumber, string? role, int? branchId)
    {
        var normalizedPhone = PhoneNormalizer.Normalize(phoneNumber);
        var cleanRole = (role ?? string.Empty).Trim();
        var isInternal = cleanRole is "Admin" or "StoreManager" or "Staff";

        var unread = await BuildRecipientFilter(_context.UserNotifications, normalizedPhone, cleanRole, isInternal, branchId)
            .Where(n => !n.IsRead)
            .ToListAsync();

        if (unread.Count == 0) return;

        foreach (var item in unread)
        {
            item.IsRead = true;
        }
        await _context.SaveChangesAsync();
    }

    public async Task<UserNotificationDto> BroadcastAsync(
        BroadcastNotificationRequest request,
        string senderRole,
        int? senderBranchId)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
            throw new ArgumentException("Tiêu đề thông báo không được để trống.");
        if (string.IsNullOrWhiteSpace(request.Body))
            throw new ArgumentException("Nội dung thông báo không được để trống.");

        var audience = string.IsNullOrWhiteSpace(request.TargetAudience) ? "All" : request.TargetAudience.Trim();
        int? targetBranchId = request.TargetBranchId;

        if (senderRole == "StoreManager" && audience == "Branch")
        {
            targetBranchId = senderBranchId ?? throw new UnauthorizedAccessException("Quản lý chưa được gán chi nhánh.");
        }

        if (audience == "Branch" && !targetBranchId.HasValue)
            throw new ArgumentException("Vui lòng chọn chi nhánh nhận thông báo.");

        if (audience == "Phone" && string.IsNullOrWhiteSpace(request.TargetPhone))
            throw new ArgumentException("Vui lòng nhập số điện thoại nhận thông báo.");

        return await CreateAndPushAsync(
            request.Title,
            request.Body,
            request.Type,
            audience,
            request.TargetPhone,
            targetBranchId,
            request.ActionUrl
        );
    }

    private static IQueryable<UserNotification> BuildRecipientFilter(
        IQueryable<UserNotification> source,
        string? normalizedPhone,
        string cleanRole,
        bool isInternal,
        int? branchId)
    {
        if (cleanRole == "Admin")
        {
            return source.Where(n =>
                n.TargetAudience == "All"
                || n.TargetAudience == "Internal"
                || n.TargetAudience == "Branch"
                || (normalizedPhone != null && n.TargetPhone == normalizedPhone));
        }

        return source.Where(n =>
            n.TargetAudience == "All"
            || (n.TargetAudience == "Customer" && (!isInternal || string.IsNullOrEmpty(cleanRole)))
            || (n.TargetAudience == "Internal" && isInternal)
            || (n.TargetAudience == "Branch" && isInternal && branchId.HasValue && n.TargetBranchId == branchId.Value)
            || (normalizedPhone != null && n.TargetPhone == normalizedPhone));
    }

    private async Task DispatchSignalRAsync(UserNotificationDto dto)
    {
        try
        {
            switch (dto.TargetAudience)
            {
                case "Phone" when !string.IsNullOrEmpty(dto.TargetPhone):
                    await _hubContext.Clients.Group($"phone:{dto.TargetPhone}").SendAsync("PushNotification", dto);
                    break;
                case "Branch" when dto.TargetBranchId.HasValue:
                    await _hubContext.Clients.Group($"staff-branch:{dto.TargetBranchId.Value}").SendAsync("PushNotification", dto);
                    await _hubContext.Clients.Group("admin").SendAsync("PushNotification", dto);
                    break;
                case "Customer":
                    await _hubContext.Clients.Group("role:Customer").SendAsync("PushNotification", dto);
                    break;
                case "Internal":
                    await _hubContext.Clients.Group("role:Internal").SendAsync("PushNotification", dto);
                    await _hubContext.Clients.Group("admin").SendAsync("PushNotification", dto);
                    break;
                default:
                    await _hubContext.Clients.Group("all").SendAsync("PushNotification", dto);
                    break;
            }
        }
        catch
        {
            // Push dispatch failures must not abort API requests
        }
    }

    private static UserNotificationDto MapDto(UserNotification n) => new(
        n.Id,
        n.Title,
        n.Body,
        n.Type,
        n.TargetAudience,
        n.TargetPhone,
        n.TargetBranchId,
        n.ActionUrl,
        n.IsRead,
        n.CreatedAt
    );
}
