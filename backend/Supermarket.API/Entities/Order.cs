using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Supermarket.API.Entities;

public class Order
{
    public int Id { get; set; }

    [Required, MaxLength(50)]
    public string OrderCode { get; set; } = string.Empty;

    public int BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public int? CustomerUserId { get; set; }
    public User? CustomerUser { get; set; }

    [MaxLength(20)]
    public string? CustomerPhone { get; set; }

    public int? StaffUserId { get; set; }
    public User? StaffUser { get; set; }

    public OrderChannel Channel { get; set; } = OrderChannel.POS;
    public OrderFulfillmentType FulfillmentType { get; set; } = OrderFulfillmentType.InStore;
    public OrderStatus Status { get; set; } = OrderStatus.Completed;
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash;

    [MaxLength(300)]
    public string? ShippingAddress { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal SubTotal { get; set; }

    public int? VoucherId { get; set; }
    public Voucher? Voucher { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal VoucherDiscount { get; set; }

    public int PointsRedeemed { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal PointsDiscount { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalAmount { get; set; }

    public int PointsEarned { get; set; }

    [MaxLength(400)]
    public string? Note { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
}

public class OrderItem
{
    public int Id { get; set; }

    public int OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public int? BatchId { get; set; }
    public InventoryBatch? Batch { get; set; }

    [Required, MaxLength(200)]
    public string ProductName { get; set; } = string.Empty;

    [MaxLength(50)]
    public string? BatchCode { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal UnitPrice { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal CostPrice { get; set; }

    public int Quantity { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal LineTotal { get; set; }
}
