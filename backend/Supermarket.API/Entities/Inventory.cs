using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Supermarket.API.Entities;

public class InventoryBatch
{
    public int Id { get; set; }

    public int BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;

    [Required, MaxLength(50)]
    public string BatchCode { get; set; } = string.Empty;

    public DateTime ManufactureDate { get; set; }
    public DateTime ExpiryDate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal ImportPrice { get; set; }

    public int QuantityImported { get; set; }
    public int QuantityRemaining { get; set; }

    /// <summary>
    /// Optimistic Concurrency Token to prevent negative stock under concurrent POS/Online transactions
    /// </summary>
    [Timestamp]
    public byte[] RowVersion { get; set; } = Array.Empty<byte>();

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class InventoryTransaction
{
    public int Id { get; set; }

    public int BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public int? BatchId { get; set; }
    public InventoryBatch? Batch { get; set; }

    public InventoryTransactionType TransactionType { get; set; }
    public int QuantityChange { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal UnitPrice { get; set; }

    [MaxLength(60)]
    public string? ReferenceCode { get; set; }

    [MaxLength(400)]
    public string? Note { get; set; }

    public int? PerformedByUserId { get; set; }
    public User? PerformedByUser { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class StockAudit
{
    public int Id { get; set; }

    [Required, MaxLength(50)]
    public string AuditCode { get; set; } = string.Empty;

    public int BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;

    public StockAuditStatus Status { get; set; } = StockAuditStatus.Draft;

    [MaxLength(500)]
    public string? Note { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? FinalizedAt { get; set; }

    public ICollection<StockAuditItem> Items { get; set; } = new List<StockAuditItem>();
}

public class StockAuditItem
{
    public int Id { get; set; }

    public int StockAuditId { get; set; }
    public StockAudit StockAudit { get; set; } = null!;

    public int BatchId { get; set; }
    public InventoryBatch Batch { get; set; } = null!;

    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public int SystemQuantity { get; set; }
    public int ActualQuantity { get; set; }
    public int Discrepancy { get; set; }

    [MaxLength(300)]
    public string? Reason { get; set; }
}

public class GoodsReceiptRequest
{
    public int Id { get; set; }

    [Required, MaxLength(50)]
    public string ReceiptCode { get; set; } = string.Empty;

    public int BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;

    [Required, MaxLength(50)]
    public string BatchCode { get; set; } = string.Empty;

    public DateTime ManufactureDate { get; set; }
    public DateTime ExpiryDate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal ImportPrice { get; set; }

    public int Quantity { get; set; }

    [MaxLength(150)]
    public string? SupplierName { get; set; }

    [MaxLength(80)]
    public string? DocumentNumber { get; set; }

    [MaxLength(400)]
    public string? Note { get; set; }

    public GoodsReceiptStatus Status { get; set; } = GoodsReceiptStatus.PendingApproval;

    public int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;

    public int? ApprovedByUserId { get; set; }
    public User? ApprovedByUser { get; set; }

    [MaxLength(400)]
    public string? ReviewNote { get; set; }

    public int? CreatedBatchId { get; set; }
    public InventoryBatch? CreatedBatch { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReviewedAt { get; set; }
}
