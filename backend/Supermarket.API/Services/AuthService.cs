using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Mail;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
using Supermarket.API.Hubs;

namespace Supermarket.API.Services;

public interface IAuthService
{
    Task<AuthResponse> RegisterAsync(RegisterRequest request);
    Task<AuthResponse> LoginAsync(LoginRequest request);
    Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request);
    Task<List<UserDto>> GetAllUsersAsync();
    Task<List<AdminCustomerDto>> GetCustomersAsync();
    Task<UserDto> CreateInternalUserAsync(CreateInternalUserRequest request);
    Task<UserDto> UpdateUserRoleAsync(int userId, UpdateUserRoleRequest request);
    Task<UserDto> UpdatePreferencesAsync(int userId, string preferenceTags);
    Task<UserDto> UpdateProfileAsync(int userId, UpdateProfileRequest request);
    Task ChangePasswordAsync(int userId, ChangePasswordRequest request);
    Task<ForgotPasswordResponse> RequestPasswordResetAsync(ForgotPasswordRequest request);
    Task ResetPasswordAsync(ResetPasswordRequest request);
    Task AdminResetPasswordAsync(int userId, AdminResetPasswordRequest request);
    Task<UserDto> GetProfileAsync(int userId);
}

public class AuthService : IAuthService
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _config;
    private readonly ILogger<AuthService> _logger;

    public AuthService(AppDbContext context, IConfiguration config, ILogger<AuthService> logger)
    {
        _context = context;
        _config = config;
        _logger = logger;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request)
    {
        var phone = PhoneNormalizer.Normalize(request.PhoneNumber) ?? request.PhoneNumber.Trim();
        if (await _context.Users.AnyAsync(u => u.PhoneNumber == phone))
            throw new InvalidOperationException("Số điện thoại này đã được đăng ký tài khoản.");

        var user = new User
        {
            FullName = request.FullName.Trim(),
            PhoneNumber = phone,
            Email = request.Email?.Trim(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            Role = UserRole.Customer,
            BranchId = request.BranchId,
            PreferenceTags = request.PreferenceTags,
            SecurityStamp = Guid.NewGuid().ToString("N"),
            IsActive = true
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        // O2O Phone-linked Loyalty & Order History Auto-Sync
        bool loyaltySynced = false;
        int syncedPoints = 0;

        var existingLoyalty = await _context.CustomerLoyalties
            .FirstOrDefaultAsync(cl => cl.PhoneNumber == phone);

        if (existingLoyalty != null)
        {
            existingLoyalty.UserId = user.Id;
            existingLoyalty.CustomerName = user.FullName;
            existingLoyalty.UpdatedAt = DateTime.UtcNow;
            loyaltySynced = true;
            syncedPoints = existingLoyalty.PointsBalance;
        }
        else
        {
            _context.CustomerLoyalties.Add(new CustomerLoyalty
            {
                PhoneNumber = phone,
                UserId = user.Id,
                CustomerName = user.FullName,
                PointsBalance = 0,
                TotalSpent = 0,
                Tier = "Bronze"
            });
        }

        // Link previous walk-in POS orders made with this phone number
        var walkInOrders = await _context.Orders
            .Where(o => o.CustomerPhone == phone && o.CustomerUserId == null)
            .ToListAsync();
        foreach (var order in walkInOrders)
        {
            order.CustomerUserId = user.Id;
        }

        await _context.SaveChangesAsync();

        return await GenerateAuthResponseAsync(user, loyaltySynced, syncedPoints);
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request)
    {
        var id = request.Identifier.Trim();
        var lowerId = id.ToLowerInvariant();
        var normalizedPhone = PhoneNormalizer.Normalize(id) ?? id;
        var user = await _context.Users
            .Include(u => u.Branch)
            .FirstOrDefaultAsync(u =>
                (u.Username != null && u.Username.ToLower() == lowerId)
                || u.PhoneNumber == normalizedPhone
                || (u.Email != null && u.Email.ToLower() == lowerId));

        if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            throw new UnauthorizedAccessException("Thông tin đăng nhập không chính xác.");

        if (!user.IsActive)
            throw new UnauthorizedAccessException("Tài khoản đã bị khóa.");

        if (request.BranchId.HasValue
            && (user.Role == UserRole.StoreManager || user.Role == UserRole.Staff)
            && user.BranchId != request.BranchId.Value)
        {
            throw new UnauthorizedAccessException(
                $"Tài khoản không thuộc chi nhánh đã chọn (tài khoản hiện thuộc {user.Branch?.Name ?? "chi nhánh khác"}). Vui lòng chọn đúng chi nhánh."
            );
        }

        return await GenerateAuthResponseAsync(user, false, 0);
    }

    public async Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request)
    {
        var tokenEntity = await _context.RefreshTokens
            .Include(rt => rt.User)
            .ThenInclude(u => u.Branch)
            .FirstOrDefaultAsync(rt => rt.Token == request.RefreshToken);

        if (tokenEntity == null || tokenEntity.IsRevoked || tokenEntity.ExpiresAt < DateTime.UtcNow)
            throw new UnauthorizedAccessException("Refresh token không hợp lệ hoặc đã bị thu hồi.");

        if (!tokenEntity.User.IsActive)
            throw new UnauthorizedAccessException("Tài khoản đã bị khóa.");

        tokenEntity.IsRevoked = true;
        tokenEntity.RevokedReason = "Rotated";
        await _context.SaveChangesAsync();

        return await GenerateAuthResponseAsync(tokenEntity.User, false, 0);
    }

    public async Task<List<UserDto>> GetAllUsersAsync()
    {
        return await _context.Users
            .Include(u => u.Branch)
            .OrderByDescending(u => u.CreatedAt)
            .Select(u => MapUserDto(u))
            .ToListAsync();
    }

    public async Task<List<AdminCustomerDto>> GetCustomersAsync()
    {
        var customerUsers = await _context.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Customer)
            .OrderByDescending(u => u.CreatedAt)
            .ToListAsync();

        var loyalties = await _context.CustomerLoyalties
            .AsNoTracking()
            .ToListAsync();

        var orders = await _context.Orders
            .AsNoTracking()
            .Where(o => o.Status != OrderStatus.Cancelled)
            .Select(o => new { o.CustomerUserId, o.CustomerPhone })
            .ToListAsync();

        var loyaltyByUserId = loyalties
            .Where(l => l.UserId.HasValue)
            .GroupBy(l => l.UserId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        var loyaltyByPhone = loyalties
            .GroupBy(l => l.PhoneNumber)
            .ToDictionary(g => g.Key, g => g.First());

        var result = new List<AdminCustomerDto>();
        var matchedLoyaltyIds = new HashSet<int>();

        foreach (var u in customerUsers)
        {
            CustomerLoyalty? loy = null;
            if (!loyaltyByUserId.TryGetValue(u.Id, out loy))
                loyaltyByPhone.TryGetValue(u.PhoneNumber, out loy);

            if (loy != null)
                matchedLoyaltyIds.Add(loy.Id);

            int orderCount = orders.Count(o =>
                o.CustomerUserId == u.Id
                || (!string.IsNullOrEmpty(o.CustomerPhone) && o.CustomerPhone == u.PhoneNumber));

            result.Add(new AdminCustomerDto(
                u.Id,
                u.FullName,
                u.PhoneNumber,
                u.Email,
                u.PreferenceTags,
                true,
                u.IsActive,
                loy?.PointsBalance ?? 0,
                loy?.TotalSpent ?? 0m,
                loy?.Tier ?? "Bronze",
                orderCount,
                u.CreatedAt
            ));
        }

        // Include walk-in POS loyalty profiles without registered User accounts
        foreach (var loy in loyalties)
        {
            if (matchedLoyaltyIds.Contains(loy.Id)) continue;
            if (loy.UserId.HasValue && customerUsers.Any(u => u.Id == loy.UserId.Value)) continue;

            int orderCount = orders.Count(o => o.CustomerPhone == loy.PhoneNumber);
            result.Add(new AdminCustomerDto(
                null,
                string.IsNullOrWhiteSpace(loy.CustomerName) ? $"Khách POS ({loy.PhoneNumber})" : loy.CustomerName!,
                loy.PhoneNumber,
                null,
                null,
                false,
                true,
                loy.PointsBalance,
                loy.TotalSpent,
                loy.Tier,
                orderCount,
                loy.CreatedAt
            ));
        }

        return result
            .OrderByDescending(c => c.TotalSpent)
            .ThenByDescending(c => c.CreatedAt)
            .ToList();
    }

    public async Task<UserDto> CreateInternalUserAsync(CreateInternalUserRequest request)
    {
        var rawUsername = (request.Username ?? "").Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(rawUsername))
            throw new ArgumentException("Vui lòng nhập tên đăng nhập.");

        if (request.Role == UserRole.StoreManager && !rawUsername.EndsWith(".ql"))
            rawUsername = rawUsername.Split('.')[0] + ".ql";
        else if (request.Role == UserRole.Staff && !rawUsername.EndsWith(".nv"))
            rawUsername = rawUsername.Split('.')[0] + ".nv";

        var phone = PhoneNormalizer.Normalize(request.PhoneNumber) ?? request.PhoneNumber.Trim();
        if (string.IsNullOrWhiteSpace(phone))
            throw new ArgumentException("Số điện thoại không hợp lệ.");

        if (await _context.Users.AnyAsync(u => u.Username != null && u.Username.ToLower() == rawUsername))
            throw new InvalidOperationException($"Tên đăng nhập '{rawUsername}' đã tồn tại.");
        if (await _context.Users.AnyAsync(u => u.PhoneNumber == phone))
            throw new InvalidOperationException($"Số điện thoại '{phone}' đã tồn tại.");

        if (request.Role != UserRole.Admin && !request.BranchId.HasValue)
            throw new ArgumentException("Quản lý và nhân viên phải được gán vào một chi nhánh cụ thể.");

        var baseName = rawUsername.Split('.')[0];
        var plainPassword = string.IsNullOrWhiteSpace(request.Password)
            ? $"{baseName}1@"
            : request.Password.Trim();

        var user = new User
        {
            FullName = request.FullName.Trim(),
            Username = rawUsername,
            PhoneNumber = phone,
            Email = request.Email?.Trim(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(plainPassword),
            Role = request.Role,
            BranchId = request.Role == UserRole.Admin ? null : request.BranchId,
            IsActive = true
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();
        if (user.BranchId.HasValue)
            await _context.Entry(user).Reference(u => u.Branch).LoadAsync();

        return MapUserDto(user);
    }

    public async Task<UserDto> UpdateUserRoleAsync(int userId, UpdateUserRoleRequest request)
    {
        var user = await _context.Users
            .Include(u => u.Branch)
            .Include(u => u.RefreshTokens)
            .FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

        user.Role = request.Role;
        user.BranchId = request.Role == UserRole.Admin ? null : request.BranchId;
        if (request.IsActive.HasValue)
            user.IsActive = request.IsActive.Value;

        // Rotate SecurityStamp and revoke all active RefreshTokens so new role takes effect immediately
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        foreach (var rt in user.RefreshTokens.Where(t => !t.IsRevoked))
        {
            rt.IsRevoked = true;
            rt.RevokedReason = $"Role/Branch updated to {request.Role}";
        }

        await _context.SaveChangesAsync();
        await _context.Entry(user).Reference(u => u.Branch).LoadAsync();
        return MapUserDto(user);
    }

    public async Task<UserDto> UpdatePreferencesAsync(int userId, string preferenceTags)
    {
        var user = await _context.Users.Include(u => u.Branch).FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

        user.PreferenceTags = preferenceTags;
        await _context.SaveChangesAsync();
        return MapUserDto(user);
    }

    public async Task<UserDto> GetProfileAsync(int userId)
    {
        var user = await _context.Users.Include(u => u.Branch).FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");
        return MapUserDto(user);
    }

    public async Task<UserDto> UpdateProfileAsync(int userId, UpdateProfileRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.FullName))
            throw new ArgumentException("Họ và tên không được để trống.");

        var user = await _context.Users.Include(u => u.Branch).FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

        user.FullName = request.FullName.Trim();
        user.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        user.BranchId = request.BranchId;
        user.PreferenceTags = string.IsNullOrWhiteSpace(request.PreferenceTags) ? null : request.PreferenceTags.Trim();

        var loyalty = await _context.CustomerLoyalties
            .FirstOrDefaultAsync(cl => cl.UserId == user.Id || cl.PhoneNumber == user.PhoneNumber);
        if (loyalty != null)
        {
            loyalty.CustomerName = user.FullName;
            loyalty.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        if (user.BranchId.HasValue)
            await _context.Entry(user).Reference(u => u.Branch).LoadAsync();

        return MapUserDto(user);
    }

    public async Task ChangePasswordAsync(int userId, ChangePasswordRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Trim().Length < 6)
            throw new ArgumentException("Mật khẩu mới phải có ít nhất 6 ký tự.");

        var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
            throw new InvalidOperationException("Mật khẩu hiện tại không chính xác.");

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword.Trim());
        await _context.SaveChangesAsync();
    }

    public async Task<ForgotPasswordResponse> RequestPasswordResetAsync(ForgotPasswordRequest request)
    {
        var rawId = (request.Identifier ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(rawId))
            throw new ArgumentException("Vui lòng nhập số điện thoại, email hoặc tên đăng nhập.");

        var user = await FindUserByIdentifierAsync(rawId)
            ?? throw new KeyNotFoundException("Không tìm thấy tài khoản khớp với số điện thoại, email hoặc tên đăng nhập này.");

        if (!user.IsActive)
            throw new UnauthorizedAccessException("Tài khoản hiện đang bị khóa. Vui lòng liên hệ quản trị viên.");

        var now = DateTime.UtcNow;
        var activeTokens = await _context.PasswordResetTokens
            .Where(t => t.UserId == user.Id && !t.IsUsed)
            .ToListAsync();
        foreach (var existing in activeTokens)
        {
            existing.IsUsed = true;
            existing.UsedAt = now;
        }

        var otp = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        var codeHash = ComputeOtpHash(user.Id, otp);

        _context.PasswordResetTokens.Add(new PasswordResetToken
        {
            UserId = user.Id,
            CodeHash = codeHash,
            ExpiresAt = now.AddMinutes(10),
            IsUsed = false,
            FailedAttempts = 0,
            CreatedAt = now
        });

        await _context.SaveChangesAsync();

        var sentViaEmail = await TrySendResetEmailAsync(user, otp);
        if (sentViaEmail && !string.IsNullOrWhiteSpace(user.Email))
        {
            var maskedEmail = MaskEmail(user.Email);
            return new ForgotPasswordResponse(
                $"Đã gửi mã OTP 6 chữ số tới email {maskedEmail}. Mã có hiệu lực trong 10 phút.",
                maskedEmail,
                600,
                "email",
                null
            );
        }

        var maskedPhone = MaskPhone(user.PhoneNumber);
        return new ForgotPasswordResponse(
            $"Đã tạo mã OTP xác thực cho tài khoản {maskedPhone}. Mã có hiệu lực trong 10 phút.",
            maskedPhone,
            600,
            "demo",
            otp
        );
    }

    public async Task ResetPasswordAsync(ResetPasswordRequest request)
    {
        var rawId = (request.Identifier ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(rawId))
            throw new ArgumentException("Vui lòng nhập số điện thoại, email hoặc tên đăng nhập.");

        var otpCode = (request.OtpCode ?? string.Empty).Trim();
        if (otpCode.Length != 6 || !otpCode.All(char.IsDigit))
            throw new ArgumentException("Mã xác nhận OTP phải gồm đúng 6 chữ số.");

        var newPassword = (request.NewPassword ?? string.Empty).Trim();
        if (newPassword.Length < 6)
            throw new ArgumentException("Mật khẩu mới phải có ít nhất 6 ký tự.");

        var user = await FindUserByIdentifierAsync(rawId)
            ?? throw new KeyNotFoundException("Không tìm thấy tài khoản.");

        if (!user.IsActive)
            throw new UnauthorizedAccessException("Tài khoản hiện đang bị khóa. Vui lòng liên hệ quản trị viên.");

        var now = DateTime.UtcNow;
        var token = await _context.PasswordResetTokens
            .Where(t => t.UserId == user.Id && !t.IsUsed)
            .OrderByDescending(t => t.CreatedAt)
            .FirstOrDefaultAsync();

        if (token == null || token.ExpiresAt < now)
            throw new InvalidOperationException("Mã xác nhận OTP không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu mã mới.");

        var expectedBytes = Encoding.UTF8.GetBytes(token.CodeHash);
        var actualBytes = Encoding.UTF8.GetBytes(ComputeOtpHash(user.Id, otpCode));
        var isMatch = expectedBytes.Length == actualBytes.Length
            && CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);

        if (!isMatch)
        {
            token.FailedAttempts += 1;
            if (token.FailedAttempts >= 5)
            {
                token.IsUsed = true;
                token.UsedAt = now;
            }
            await _context.SaveChangesAsync();

            throw new InvalidOperationException(
                token.FailedAttempts >= 5
                    ? "Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới."
                    : $"Mã OTP không chính xác (còn {5 - token.FailedAttempts} lần thử)."
            );
        }

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(newPassword);
        user.SecurityStamp = Guid.NewGuid().ToString("N");

        var activeRefreshTokens = await _context.RefreshTokens
            .Where(rt => rt.UserId == user.Id && !rt.IsRevoked)
            .ToListAsync();
        foreach (var rt in activeRefreshTokens)
        {
            rt.IsRevoked = true;
            rt.RevokedReason = "Password reset";
        }

        token.IsUsed = true;
        token.UsedAt = now;

        await _context.SaveChangesAsync();
    }

    public async Task AdminResetPasswordAsync(int userId, AdminResetPasswordRequest request)
    {
        var newPassword = (request.NewPassword ?? string.Empty).Trim();
        if (newPassword.Length < 6)
            throw new ArgumentException("Mật khẩu mới phải có ít nhất 6 ký tự.");

        var user = await _context.Users
            .Include(u => u.RefreshTokens)
            .FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new KeyNotFoundException("Không tìm thấy tài khoản người dùng.");

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(newPassword);
        user.SecurityStamp = Guid.NewGuid().ToString("N");

        foreach (var rt in user.RefreshTokens.Where(t => !t.IsRevoked))
        {
            rt.IsRevoked = true;
            rt.RevokedReason = "Admin reset password";
        }

        await _context.SaveChangesAsync();
    }

    private async Task<User?> FindUserByIdentifierAsync(string identifier)
    {
        var id = identifier.Trim();
        var lowerId = id.ToLowerInvariant();
        var normalizedPhone = PhoneNormalizer.Normalize(id) ?? id;

        return await _context.Users
            .Include(u => u.Branch)
            .FirstOrDefaultAsync(u =>
                (u.Username != null && u.Username.ToLower() == lowerId)
                || u.PhoneNumber == normalizedPhone
                || (u.Email != null && u.Email.ToLower() == lowerId));
    }

    private static string ComputeOtpHash(int userId, string otp)
    {
        var payload = Encoding.UTF8.GetBytes($"{userId}:{otp.Trim()}");
        var hash = SHA256.HashData(payload);
        return Convert.ToHexString(hash);
    }

    private static string MaskPhone(string phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return "***";
        if (phone.Length <= 5) return $"{phone[0]}***";
        return $"{phone[..3]}****{phone[^3..]}";
    }

    private static string MaskEmail(string email)
    {
        var parts = email.Split('@');
        if (parts.Length != 2) return MaskPhone(email);
        var local = parts[0];
        var maskedLocal = local.Length <= 2 ? $"{local[0]}***" : $"{local[..2]}***{local[^1]}";
        return $"{maskedLocal}@{parts[1]}";
    }

    private async Task<bool> TrySendResetEmailAsync(User user, string otp)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
            return false;

        var smtpSection = _config.GetSection("Smtp");
        var host = smtpSection["Host"];
        var smtpUser = smtpSection["User"];
        var smtpPass = smtpSection["Password"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(smtpUser) || string.IsNullOrWhiteSpace(smtpPass))
            return false;

        var port = int.TryParse(smtpSection["Port"], out var p) ? p : 587;
        var fromEmail = string.IsNullOrWhiteSpace(smtpSection["FromEmail"]) ? smtpUser : smtpSection["FromEmail"]!;
        var fromName = string.IsNullOrWhiteSpace(smtpSection["FromName"]) ? "WinMart Đà Nẵng O2O" : smtpSection["FromName"]!;

        try
        {
            using var client = new SmtpClient(host, port)
            {
                EnableSsl = true,
                Credentials = new NetworkCredential(smtpUser, smtpPass),
                Timeout = 10000
            };

            using var message = new MailMessage
            {
                From = new MailAddress(fromEmail, fromName),
                Subject = "[WinMart Đà Nẵng] Mã OTP đặt lại mật khẩu",
                Body = $"Xin chào {user.FullName},\n\nMã OTP xác thực đặt lại mật khẩu của bạn là: {otp}\nMã có hiệu lực trong 10 phút.\n\nNếu bạn không yêu cầu thao tác này, vui lòng bỏ qua email này.",
                IsBodyHtml = false
            };
            message.To.Add(user.Email);

            await client.SendMailAsync(message);
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to send password reset email to {Email}, falling back to demo OTP response.", user.Email);
            return false;
        }
    }

    private async Task<AuthResponse> GenerateAuthResponseAsync(User user, bool loyaltySynced, int syncedPoints)
    {
        var jwtSection = _config.GetSection("Jwt");
        var secretKey = jwtSection["SecretKey"] ?? "SuperSecretKeyForGraduationThesisSupermarketO2O2026!";
        var issuer = jwtSection["Issuer"] ?? "SupermarketAPI";
        var audience = jwtSection["Audience"] ?? "SupermarketClients";
        var expMinutes = int.TryParse(jwtSection["AccessTokenExpirationMinutes"], out var m) ? m : 60;
        var refreshDays = int.TryParse(jwtSection["RefreshTokenExpirationDays"], out var d) ? d : 7;

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.MobilePhone, user.PhoneNumber),
            new(ClaimTypes.Role, user.Role.ToString()),
            new("security_stamp", user.SecurityStamp)
        };

        if (user.BranchId.HasValue)
            claims.Add(new Claim("branch_id", user.BranchId.Value.ToString()));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expiresAt = DateTime.UtcNow.AddMinutes(expMinutes);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: creds
        );

        var accessToken = new JwtSecurityTokenHandler().WriteToken(token);
        var refreshTokenValue = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));

        _context.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            Token = refreshTokenValue,
            ExpiresAt = DateTime.UtcNow.AddDays(refreshDays),
            IsRevoked = false
        });
        await _context.SaveChangesAsync();

        if (user.Branch == null && user.BranchId.HasValue)
            await _context.Entry(user).Reference(u => u.Branch).LoadAsync();

        return new AuthResponse(
            accessToken,
            refreshTokenValue,
            expiresAt,
            MapUserDto(user),
            loyaltySynced,
            syncedPoints
        );
    }

    private static UserDto MapUserDto(User u) => new(
        u.Id,
        u.FullName,
        u.Username,
        u.Email,
        u.PhoneNumber,
        u.Role.ToString(),
        u.BranchId,
        u.Branch?.Name,
        u.PreferenceTags,
        u.IsActive,
        u.CreatedAt
    );
}
