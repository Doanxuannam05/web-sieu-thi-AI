using Supermarket.API.Entities;

namespace Supermarket.API.DTOs;

public record InventoryBatchDto(
    int Id,
    int BranchId,
    string BranchName,
    int ProductId,
    string ProductName,
    string Barcode,
    string BatchCode,
    DateTime ManufactureDate,
    DateTime ExpiryDate,
    int DaysUntilExpiry,
    decimal ImportPrice,
    int QuantityImported,
    int QuantityRemaining,
    bool IsNearExpiry,
    bool IsExpired
);

public record ImportBatchRequest(
    int BranchId,
    int ProductId,
    string BatchCode,
    DateTime ManufactureDate,
    DateTime ExpiryDate,
    decimal ImportPrice,
    int Quantity,
    string? Note
);

public record DisposeOrTransferBatchRequest(
    int BatchId,
    int Quantity,
    InventoryTransactionType TransactionType, // DisposeExpired, DisposeDamaged, TransferOut
    int? TargetBranchId,
    string? Note
);

public record StockAuditItemInput(
    int BatchId,
    int ActualQuantity,
    string? Reason
);

public record CreateStockAuditRequest(
    int BranchId,
    string? Note,
    List<StockAuditItemInput> Items
);

public record StockAuditItemDto(
    int Id,
    int BatchId,
    string BatchCode,
    int ProductId,
    string ProductName,
    int SystemQuantity,
    int ActualQuantity,
    int Discrepancy,
    string? Reason
);

public record StockAuditDto(
    int Id,
    string AuditCode,
    int BranchId,
    string BranchName,
    string CreatedByName,
    string Status,
    string? Note,
    DateTime CreatedAt,
    DateTime? FinalizedAt,
    List<StockAuditItemDto> Items
);

public record InventoryTransactionDto(
    int Id,
    int BranchId,
    int ProductId,
    string ProductName,
    int? BatchId,
    string? BatchCode,
    string TransactionType,
    int QuantityChange,
    decimal UnitPrice,
    string? ReferenceCode,
    string? Note,
    string? PerformedByName,
    DateTime CreatedAt
);

public record CreateGoodsReceiptRequest(
    int BranchId,
    int ProductId,
    string BatchCode,
    DateTime ManufactureDate,
    DateTime ExpiryDate,
    decimal ImportPrice,
    int Quantity,
    string? SupplierName,
    string? DocumentNumber,
    string? Note
);

public record ReviewGoodsReceiptRequest(string? ReviewNote);

public record GoodsReceiptDto(
    int Id,
    string ReceiptCode,
    int BranchId,
    string BranchName,
    int ProductId,
    string ProductName,
    string BatchCode,
    DateTime ManufactureDate,
    DateTime ExpiryDate,
    decimal ImportPrice,
    int Quantity,
    string? SupplierName,
    string? DocumentNumber,
    string? Note,
    string Status,
    int CreatedByUserId,
    string CreatedByName,
    string? CreatedByUsername,
    int? ApprovedByUserId,
    string? ApprovedByName,
    string? ApprovedByUsername,
    string? ReviewNote,
    int? CreatedBatchId,
    DateTime CreatedAt,
    DateTime? ReviewedAt
);
