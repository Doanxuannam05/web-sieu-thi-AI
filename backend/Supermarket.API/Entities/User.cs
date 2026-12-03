using System.ComponentModel.DataAnnotations;

namespace Supermarket.API.Entities;

public class User
{
    public int Id { get; set; }

    [Required, MaxLength(120)]
    public string FullName { get; set; } = string.Empty;

    [MaxLength(60)]
    public string? Username { get; set; }

    [MaxLength(150)]
    public string? Email { get; set; }

    [Required, MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    [Required]
    public string PasswordHash { get; set; } = string.Empty;

    public UserRole Role { get; set; } = UserRole.Customer;
    public int? BranchId { get; set; }
    public Branch? Branch { get; set; }

    [Required, MaxLength(64)]
    public string SecurityStamp { get; set; } = Guid.NewGuid().ToString("N");

    /// <summary>
    /// Comma-separated cold-start preference tags (e.g., "Eat Clean,Gia đình có trẻ nhỏ,Nấu ăn nhanh")
    /// </summary>
    [MaxLength(300)]
    public string? PreferenceTags { get; set; }

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public CustomerLoyalty? Loyalty { get; set; }
}

public class RefreshToken
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;

    [Required, MaxLength(256)]
    public string Token { get; set; } = string.Empty;

    public DateTime ExpiresAt { get; set; }
    public bool IsRevoked { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [MaxLength(200)]
    public string? RevokedReason { get; set; }
}
