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
    string Password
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
    string? Email,
    string PhoneNumber,
    string Role,
    int? BranchId,
    string? BranchName,
    string? PreferenceTags,
    bool IsActive,
    DateTime CreatedAt
);

public record UpdateUserRoleRequest(
    UserRole Role,
    int? BranchId,
    bool? IsActive
);

public record UpdatePreferencesRequest(string PreferenceTags);

public class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.PhoneNumber).NotEmpty().Matches(@"^[0-9]{9,15}$").WithMessage("Số điện thoại không hợp lệ.");
        RuleFor(x => x.Password).NotEmpty().MinimumLength(6);
    }
}
