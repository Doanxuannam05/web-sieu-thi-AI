using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;

namespace Supermarket.API.Services;

public interface IAuthService
{
    Task<AuthResponse> RegisterAsync(RegisterRequest request);
    Task<AuthResponse> LoginAsync(LoginRequest request);
    Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request);
    Task<List<UserDto>> GetAllUsersAsync();
    Task<UserDto> UpdateUserRoleAsync(int userId, UpdateUserRoleRequest request);
    Task<UserDto> UpdatePreferencesAsync(int userId, string preferenceTags);
    Task<UserDto> GetProfileAsync(int userId);
}

public class AuthService : IAuthService
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _config;

    public AuthService(AppDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request)
    {
        var phone = request.PhoneNumber.Trim();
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
        var user = await _context.Users
            .Include(u => u.Branch)
            .FirstOrDefaultAsync(u => u.PhoneNumber == id || (u.Email != null && u.Email == id));

        if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            throw new UnauthorizedAccessException("Thông tin đăng nhập không chính xác.");

        if (!user.IsActive)
            throw new UnauthorizedAccessException("Tài khoản đã bị khóa.");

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
