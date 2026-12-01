using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Supermarket.API.Entities;

public class Voucher
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    public int? BranchId { get; set; }
    public Branch? Branch { get; set; }

    public VoucherType VoucherType { get; set; } = VoucherType.General;
    public DiscountType DiscountType { get; set; } = DiscountType.Percentage;

    [Column(TypeName = "decimal(18,2)")]
    public decimal DiscountValue { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal MinOrderAmount { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? MaxDiscountAmount { get; set; }

    public int? TargetProductId { get; set; }
    public Product? TargetProduct { get; set; }

    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public int UsageLimit { get; set; } = 100;
    public int UsedCount { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class CustomerLoyalty
{
    public int Id { get; set; }

    [Required, MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    public int? UserId { get; set; }
    public User? User { get; set; }

    [MaxLength(120)]
    public string? CustomerName { get; set; }

    public int PointsBalance { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalSpent { get; set; }

    [MaxLength(30)]
    public string Tier { get; set; } = "Bronze";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<PointTransaction> PointTransactions { get; set; } = new List<PointTransaction>();
}

public class PointTransaction
{
    public int Id { get; set; }

    public int CustomerLoyaltyId { get; set; }
    public CustomerLoyalty CustomerLoyalty { get; set; } = null!;

    public int? OrderId { get; set; }
    public Order? Order { get; set; }

    public PointTransactionType TransactionType { get; set; }
    public int PointsChange { get; set; }
    public int BalanceAfter { get; set; }

    [MaxLength(300)]
    public string? Description { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
