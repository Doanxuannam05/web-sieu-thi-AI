using FluentValidation;
using Supermarket.API.Entities;

namespace Supermarket.API.DTOs;

public record RegisterRequest(
    string FullName,
    string PhoneNumber,
    string Password,
    string? Email,
    int? BranchId,
    string? PreferenceTags
);

public record LoginRequest(
    string Identifier, // PhoneNumber or Email
    string Password,
    int? BranchId = null
);

public record RefreshTokenRequest(string RefreshToken);

public record AuthResponse(
    string AccessToken,
    string RefreshToken,
    DateTime ExpiresAt,
    UserDto User,
    bool LoyaltySynced,
    int SyncedPoints
);

public record UserDto(
    int Id,
    string FullName,
    string? Username,
    string? Email,
    string PhoneNumber,
    string Role,
    int? BranchId,
    string? BranchName,
    string? PreferenceTags,
    bool IsActive,
    DateTime CreatedAt
);

public record CreateInternalUserRequest(
    string FullName,
    string Username,
    string PhoneNumber,
    string? Password,
    string? Email,
    UserRole Role,
    int? BranchId
);

public record AdminCustomerDto(
    int? UserId,
    string FullName,
    string PhoneNumber,
    string? Email,
    string? PreferenceTags,
    bool HasAccount,
    bool IsActive,
    int PointsBalance,
    decimal TotalSpent,
    string Tier,
    int OrderCount,
    DateTime CreatedAt
);

public record UpdateUserRoleRequest(
    UserRole Role,
    int? BranchId,
    bool? IsActive
);

public record UpdatePreferencesRequest(string PreferenceTags);

public record UpdateProfileRequest(
    string FullName,
    string? Email,
    int? BranchId,
    string? PreferenceTags
);

public record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword
);

public record ForgotPasswordRequest(string Identifier);

public record ForgotPasswordResponse(
    string Message,
    string MaskedTarget,
    int ExpiresInSeconds,
    string DeliveryChannel,
    string? DemoOtp
);

public record ResetPasswordRequest(
    string Identifier,
    string NewPassword,
    string? OtpCode = null
);

public record AdminResetPasswordRequest(string NewPassword);

public class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.PhoneNumber).NotEmpty().Matches(@"^[0-9]{9,15}$").WithMessage("Số điện thoại không hợp lệ.");
        RuleFor(x => x.Password).NotEmpty().MinimumLength(6);
    }
}
