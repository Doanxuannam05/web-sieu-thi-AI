namespace Supermarket.API.DTOs;

public record UserNotificationDto(
    int Id,
    string Title,
    string Body,
    string Type,
    string TargetAudience,
    string? TargetPhone,
    int? TargetBranchId,
    string? ActionUrl,
    bool IsRead,
    DateTime CreatedAt
);

public record BroadcastNotificationRequest(
    string Title,
    string Body,
    string Type = "Promotion",
    string TargetAudience = "All",
    int? TargetBranchId = null,
    string? TargetPhone = null,
    string? ActionUrl = null
);

public record TestNotificationRequest(
    string? PhoneNumber = null,
    int? BranchId = null,
    string? Role = null
);
