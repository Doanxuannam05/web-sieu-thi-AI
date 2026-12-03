using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
using Supermarket.API.Hubs;
using Supermarket.API.Repositories;

namespace Supermarket.API.Services;

public record FefoDeductionResult(int BatchId, string BatchCode, decimal ImportPrice, int QuantityDeducted);

public interface IInventoryService
{
    Task<List<InventoryBatchDto>> GetBatchesAsync(int? branchId, int? productId, int? nearExpiryDays);
    Task<InventoryBatchDto> ImportBatchAsync(ImportBatchRequest request, int performedByUserId);
    Task<InventoryBatchDto> DisposeOrTransferBatchAsync(DisposeOrTransferBatchRequest request, int performedByUserId);
    Task<List<FefoDeductionResult>> DeductStockFefoAsync(int branchId, int productId, int quantity, InventoryTransactionType txType, string referenceCode, int? performedByUserId);
    Task<StockAuditDto> CreateStockAuditAsync(CreateStockAuditRequest request, int userId);
    Task<StockAuditDto> FinalizeStockAuditAsync(int auditId, int userId);
    Task<List<StockAuditDto>> GetStockAuditsAsync(int? branchId);
    Task<List<InventoryTransactionDto>> GetTransactionsAsync(int? branchId, int limit = 50);
    Task<List<GoodsReceiptDto>> GetGoodsReceiptsAsync(int? branchId, GoodsReceiptStatus? status);
    Task<GoodsReceiptDto> CreateGoodsReceiptAsync(CreateGoodsReceiptRequest request, int createdByUserId);
    Task<GoodsReceiptDto> ApproveGoodsReceiptAsync(int receiptId, int approvedByUserId, string role, int? userBranchId, string? reviewNote);
    Task<GoodsReceiptDto> RejectGoodsReceiptAsync(int receiptId, int rejectedByUserId, string role, int? userBranchId, string? reviewNote);
}

public class InventoryService : IInventoryService
{
    private readonly AppDbContext _context;
    private readonly IUnitOfWork _uow;
    private readonly IHubContext<RealtimeHub> _hubContext;

    public InventoryService(AppDbContext context, IUnitOfWork uow, IHubContext<RealtimeHub> hubContext)
    {
        _context = context;
        _uow = uow;
        _hubContext = hubContext;
    }

    public async Task<List<InventoryBatchDto>> GetBatchesAsync(int? branchId, int? productId, int? nearExpiryDays)
    {
        var query = _context.InventoryBatches
            .Include(b => b.Branch)
            .Include(b => b.Product)
            .AsQueryable();

        if (branchId.HasValue)
            query = query.Where(b => b.BranchId == branchId.Value);

        if (productId.HasValue)
            query = query.Where(b => b.ProductId == productId.Value);

        if (nearExpiryDays.HasValue)
        {
            var cutoff = DateTime.UtcNow.AddDays(nearExpiryDays.Value);
            query = query.Where(b => b.QuantityRemaining > 0 && b.ExpiryDate <= cutoff);
        }

        var batches = await query.OrderBy(b => b.ExpiryDate).ToListAsync();
        return batches.Select(MapBatchDto).ToList();
    }

    public async Task<InventoryBatchDto> ImportBatchAsync(ImportBatchRequest request, int performedByUserId)
    {
        if (request.Quantity <= 0)
            throw new ArgumentException("Số lượng nhập kho phải lớn hơn 0.");

        if (request.ExpiryDate <= request.ManufactureDate)
            throw new ArgumentException("Hạn sử dụng phải lớn hơn ngày sản xuất.");

        var branch = await _context.Branches.FindAsync(request.BranchId)
            ?? throw new KeyNotFoundException("Không tìm thấy chi nhánh.");
        var product = await _context.Products.FindAsync(request.ProductId)
            ?? throw new KeyNotFoundException("Không tìm thấy sản phẩm trong danh mục gốc.");

        await _uow.BeginTransactionAsync();
        try
        {
            var batch = new InventoryBatch
            {
                BranchId = request.BranchId,
                ProductId = request.ProductId,
                BatchCode = request.BatchCode.Trim().ToUpperInvariant(),
                ManufactureDate = request.ManufactureDate,
                ExpiryDate = request.ExpiryDate,
                ImportPrice = request.ImportPrice,
                QuantityImported = request.Quantity,
                QuantityRemaining = request.Quantity
            };
            _context.InventoryBatches.Add(batch);

            // Ensure BranchProduct mapping exists
            var bp = await _context.BranchProducts
                .FirstOrDefaultAsync(x => x.BranchId == request.BranchId && x.ProductId == request.ProductId);
            if (bp == null)
            {
                _context.BranchProducts.Add(new BranchProduct
                {
                    BranchId = request.BranchId,
                    ProductId = request.ProductId,
                    IsAvailable = true
                });
            }

            await _context.SaveChangesAsync();

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                BranchId = request.BranchId,
                ProductId = request.ProductId,
                BatchId = batch.Id,
                TransactionType = InventoryTransactionType.Import,
                QuantityChange = request.Quantity,
                UnitPrice = request.ImportPrice,
                ReferenceCode = batch.BatchCode,
                Note = request.Note ?? "Nhập kho lô hàng mới",
                PerformedByUserId = performedByUserId
            });

            await _context.SaveChangesAsync();
            await _uow.CommitTransactionAsync();

            batch.Branch = branch;
            batch.Product = product;
            return MapBatchDto(batch);
        }
        catch
        {
            await _uow.RollbackTransactionAsync();
            throw;
        }
    }

    public async Task<InventoryBatchDto> DisposeOrTransferBatchAsync(DisposeOrTransferBatchRequest request, int performedByUserId)
    {
        if (request.Quantity <= 0)
            throw new ArgumentException("Số lượng xuất phải lớn hơn 0.");

        var batch = await _context.InventoryBatches
            .Include(b => b.Branch)
            .Include(b => b.Product)
            .FirstOrDefaultAsync(b => b.Id == request.BatchId)
            ?? throw new KeyNotFoundException("Không tìm thấy lô hàng.");

        if (batch.QuantityRemaining < request.Quantity)
            throw new InvalidOperationException($"Lô {batch.BatchCode} chỉ còn {batch.QuantityRemaining} sản phẩm.");

        await _uow.BeginTransactionAsync();
        try
        {
            batch.QuantityRemaining -= request.Quantity;

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                BranchId = batch.BranchId,
                ProductId = batch.ProductId,
                BatchId = batch.Id,
                TransactionType = request.TransactionType,
                QuantityChange = -request.Quantity,
                UnitPrice = batch.ImportPrice,
                ReferenceCode = batch.BatchCode,
                Note = request.Note ?? request.TransactionType.ToString(),
                PerformedByUserId = performedByUserId
            });

            if (request.TransactionType == InventoryTransactionType.TransferOut)
            {
                if (!request.TargetBranchId.HasValue || request.TargetBranchId == batch.BranchId)
                    throw new ArgumentException("Vui lòng chọn chi nhánh nhận hợp lệ để điều chuyển nội bộ.");

                var transferBatchCode = $"{batch.BatchCode}-TRF-{DateTime.UtcNow:HHmmss}";
                var targetBatch = new InventoryBatch
                {
                    BranchId = request.TargetBranchId.Value,
                    ProductId = batch.ProductId,
                    BatchCode = transferBatchCode,
                    ManufactureDate = batch.ManufactureDate,
                    ExpiryDate = batch.ExpiryDate,
                    ImportPrice = batch.ImportPrice,
                    QuantityImported = request.Quantity,
                    QuantityRemaining = request.Quantity
                };
                _context.InventoryBatches.Add(targetBatch);
                await _context.SaveChangesAsync();

                _context.InventoryTransactions.Add(new InventoryTransaction
                {
                    BranchId = request.TargetBranchId.Value,
                    ProductId = batch.ProductId,
                    BatchId = targetBatch.Id,
                    TransactionType = InventoryTransactionType.TransferIn,
                    QuantityChange = request.Quantity,
                    UnitPrice = batch.ImportPrice,
                    ReferenceCode = transferBatchCode,
                    Note = $"Nhận điều chuyển từ chi nhánh #{batch.BranchId}. {request.Note}",
                    PerformedByUserId = performedByUserId
                });
            }

            await _context.SaveChangesAsync();
            await _uow.CommitTransactionAsync();
            return MapBatchDto(batch);
        }
        catch
        {
            await _uow.RollbackTransactionAsync();
            throw;
        }
    }

    /// <summary>
    /// Core FEFO (First Expired, First Out) deduction algorithm.
    /// Must be called inside an active UnitOfWork transaction. Relies on RowVersion for Optimistic Concurrency.
    /// </summary>
    public async Task<List<FefoDeductionResult>> DeductStockFefoAsync(
        int branchId,
        int productId,
        int quantity,
        InventoryTransactionType txType,
        string referenceCode,
        int? performedByUserId)
    {
        if (quantity <= 0)
            throw new ArgumentException("Số lượng cần trừ kho phải lớn hơn 0.");

        var now = DateTime.UtcNow;
        var eligibleBatches = await _context.InventoryBatches
            .Where(b => b.BranchId == branchId
                        && b.ProductId == productId
                        && b.QuantityRemaining > 0
                        && b.ExpiryDate > now)
            .OrderBy(b => b.ExpiryDate)
            .ThenBy(b => b.Id)
            .ToListAsync();

        var totalAvailable = eligibleBatches.Sum(b => b.QuantityRemaining);
        if (totalAvailable < quantity)
        {
            var prodName = await _context.Products.Where(p => p.Id == productId).Select(p => p.Name).FirstOrDefaultAsync();
            throw new InvalidOperationException($"Sản phẩm '{prodName ?? productId.ToString()}' không đủ tồn kho khả dụng (còn {totalAvailable}, cần {quantity}).");
        }

        var results = new List<FefoDeductionResult>();
        int remainingToDeduct = quantity;

        foreach (var batch in eligibleBatches)
        {
            if (remainingToDeduct <= 0) break;

            int take = Math.Min(batch.QuantityRemaining, remainingToDeduct);
            batch.QuantityRemaining -= take;
            remainingToDeduct -= take;

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                BranchId = branchId,
                ProductId = productId,
                BatchId = batch.Id,
                TransactionType = txType,
                QuantityChange = -take,
                UnitPrice = batch.ImportPrice,
                ReferenceCode = referenceCode,
                Note = $"Xuất FEFO lô {batch.BatchCode} (HSD: {batch.ExpiryDate:dd/MM/yyyy})",
                PerformedByUserId = performedByUserId
            });

            results.Add(new FefoDeductionResult(batch.Id, batch.BatchCode, batch.ImportPrice, take));
        }

        return results;
    }

    public async Task<StockAuditDto> CreateStockAuditAsync(CreateStockAuditRequest request, int userId)
    {
        if (request.Items == null || request.Items.Count == 0)
            throw new ArgumentException("Phiếu kiểm kho phải có ít nhất 1 lô hàng.");

        var audit = new StockAudit
        {
            AuditCode = $"AUD-{DateTime.UtcNow:yyyyMMddHHmmss}",
            BranchId = request.BranchId,
            CreatedByUserId = userId,
            Status = StockAuditStatus.Draft,
            Note = request.Note
        };

        foreach (var itemInput in request.Items)
        {
            var batch = await _context.InventoryBatches
                .FirstOrDefaultAsync(b => b.Id == itemInput.BatchId && b.BranchId == request.BranchId)
                ?? throw new KeyNotFoundException($"Không tìm thấy lô hàng #{itemInput.BatchId} tại chi nhánh này.");

            audit.Items.Add(new StockAuditItem
            {
                BatchId = batch.Id,
                ProductId = batch.ProductId,
                SystemQuantity = batch.QuantityRemaining,
                ActualQuantity = itemInput.ActualQuantity,
                Discrepancy = itemInput.ActualQuantity - batch.QuantityRemaining,
                Reason = itemInput.Reason
            });
        }

        _context.StockAudits.Add(audit);
        await _context.SaveChangesAsync();
        return await GetStockAuditDtoAsync(audit.Id);
    }

    public async Task<StockAuditDto> FinalizeStockAuditAsync(int auditId, int userId)
    {
        var audit = await _context.StockAudits
            .Include(a => a.Items)
            .ThenInclude(i => i.Batch)
            .FirstOrDefaultAsync(a => a.Id == auditId)
            ?? throw new KeyNotFoundException("Không tìm thấy phiếu kiểm kho.");

        if (audit.Status == StockAuditStatus.Finalized)
            throw new InvalidOperationException("Phiếu kiểm kho này đã được chốt trước đó.");

        await _uow.BeginTransactionAsync();
        try
        {
            foreach (var item in audit.Items)
            {
                var diff = item.ActualQuantity - item.Batch.QuantityRemaining;
                item.SystemQuantity = item.Batch.QuantityRemaining;
                item.Discrepancy = diff;

                if (diff != 0)
                {
                    item.Batch.QuantityRemaining = item.ActualQuantity;
                    _context.InventoryTransactions.Add(new InventoryTransaction
                    {
                        BranchId = audit.BranchId,
                        ProductId = item.ProductId,
                        BatchId = item.BatchId,
                        TransactionType = InventoryTransactionType.AuditAdjustment,
                        QuantityChange = diff,
                        UnitPrice = item.Batch.ImportPrice,
                        ReferenceCode = audit.AuditCode,
                        Note = $"Cân bằng kiểm kho ({audit.AuditCode}): {item.Reason ?? "Điều chỉnh theo thực đếm"}",
                        PerformedByUserId = userId
                    });
                }
            }

            audit.Status = StockAuditStatus.Finalized;
            audit.FinalizedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            await _uow.CommitTransactionAsync();
            return await GetStockAuditDtoAsync(audit.Id);
        }
        catch
        {
            await _uow.RollbackTransactionAsync();
            throw;
        }
    }

    public async Task<List<StockAuditDto>> GetStockAuditsAsync(int? branchId)
    {
        var query = _context.StockAudits
            .Include(a => a.Branch)
            .Include(a => a.CreatedByUser)
            .Include(a => a.Items).ThenInclude(i => i.Batch)
            .Include(a => a.Items).ThenInclude(i => i.Product)
            .AsQueryable();

        if (branchId.HasValue)
            query = query.Where(a => a.BranchId == branchId.Value);

        var audits = await query.OrderByDescending(a => a.CreatedAt).Take(50).ToListAsync();
        return audits.Select(MapAuditDto).ToList();
    }

    public async Task<List<InventoryTransactionDto>> GetTransactionsAsync(int? branchId, int limit = 50)
    {
        var query = _context.InventoryTransactions
            .Include(t => t.Product)
            .Include(t => t.Batch)
            .Include(t => t.PerformedByUser)
            .AsQueryable();

        if (branchId.HasValue)
            query = query.Where(t => t.BranchId == branchId.Value);

        var list = await query.OrderByDescending(t => t.CreatedAt).Take(limit).ToListAsync();
        return list.Select(t => new InventoryTransactionDto(
            t.Id, t.BranchId, t.ProductId, t.Product.Name,
            t.BatchId, t.Batch?.BatchCode,
            t.TransactionType.ToString(), t.QuantityChange, t.UnitPrice,
            t.ReferenceCode, t.Note, t.PerformedByUser?.FullName, t.CreatedAt
        )).ToList();
    }

    private async Task<StockAuditDto> GetStockAuditDtoAsync(int id)
    {
        var a = await _context.StockAudits
            .Include(x => x.Branch)
            .Include(x => x.CreatedByUser)
            .Include(x => x.Items).ThenInclude(i => i.Batch)
            .Include(x => x.Items).ThenInclude(i => i.Product)
            .FirstAsync(x => x.Id == id);
        return MapAuditDto(a);
    }

    private static InventoryBatchDto MapBatchDto(InventoryBatch b)
    {
        var daysLeft = (int)Math.Ceiling((b.ExpiryDate - DateTime.UtcNow).TotalDays);
        return new InventoryBatchDto(
            b.Id, b.BranchId, b.Branch.Name, b.ProductId, b.Product.Name, b.Product.Barcode,
            b.BatchCode, b.ManufactureDate, b.ExpiryDate, daysLeft,
            b.ImportPrice, b.QuantityImported, b.QuantityRemaining,
            daysLeft > 0 && daysLeft <= 7,
            daysLeft <= 0
        );
    }

    private static StockAuditDto MapAuditDto(StockAudit a) => new(
        a.Id, a.AuditCode, a.BranchId, a.Branch.Name, a.CreatedByUser.FullName,
        a.Status.ToString(), a.Note, a.CreatedAt, a.FinalizedAt,
        a.Items.Select(i => new StockAuditItemDto(
            i.Id, i.BatchId, i.Batch.BatchCode, i.ProductId, i.Product.Name,
            i.SystemQuantity, i.ActualQuantity, i.Discrepancy, i.Reason
        )).ToList()
    );

    public async Task<List<GoodsReceiptDto>> GetGoodsReceiptsAsync(int? branchId, GoodsReceiptStatus? status)
    {
        var query = _context.GoodsReceiptRequests
            .AsNoTracking()
            .Include(r => r.Branch)
            .Include(r => r.Product)
            .Include(r => r.CreatedByUser)
            .Include(r => r.ApprovedByUser)
            .AsQueryable();

        if (branchId.HasValue)
            query = query.Where(r => r.BranchId == branchId.Value);

        if (status.HasValue)
            query = query.Where(r => r.Status == status.Value);

        var list = await query
            .OrderBy(r => r.Status == GoodsReceiptStatus.PendingApproval ? 0 : 1)
            .ThenByDescending(r => r.CreatedAt)
            .Take(100)
            .ToListAsync();

        return list.Select(MapReceiptDto).ToList();
    }

    public async Task<GoodsReceiptDto> CreateGoodsReceiptAsync(CreateGoodsReceiptRequest request, int createdByUserId)
    {
        if (request.Quantity <= 0)
            throw new ArgumentException("Số lượng nhập kho phải lớn hơn 0.");

        if (request.ExpiryDate <= request.ManufactureDate)
            throw new ArgumentException("Hạn sử dụng phải lớn hơn ngày sản xuất.");

        var branch = await _context.Branches.FindAsync(request.BranchId)
            ?? throw new KeyNotFoundException("Không tìm thấy chi nhánh.");
        var product = await _context.Products.FindAsync(request.ProductId)
            ?? throw new KeyNotFoundException("Không tìm thấy sản phẩm trong danh mục gốc.");

        var normalizedBatchCode = request.BatchCode.Trim().ToUpperInvariant();
        if (await _context.InventoryBatches.AnyAsync(b => b.BranchId == request.BranchId && b.ProductId == request.ProductId && b.BatchCode == normalizedBatchCode))
            throw new InvalidOperationException($"Mã lô '{normalizedBatchCode}' đã tồn tại trong kho chi nhánh này.");

        if (await _context.GoodsReceiptRequests.AnyAsync(r => r.BranchId == request.BranchId && r.ProductId == request.ProductId && r.BatchCode == normalizedBatchCode && r.Status == GoodsReceiptStatus.PendingApproval))
            throw new InvalidOperationException($"Đã có phiếu nhập kho đang chờ duyệt cho mã lô '{normalizedBatchCode}'.");

        var receipt = new GoodsReceiptRequest
        {
            ReceiptCode = $"PNK-{DateTime.UtcNow:yyyyMMddHHmmss}-{Random.Shared.Next(10, 99)}",
            BranchId = request.BranchId,
            ProductId = request.ProductId,
            BatchCode = normalizedBatchCode,
            ManufactureDate = request.ManufactureDate,
            ExpiryDate = request.ExpiryDate,
            ImportPrice = request.ImportPrice,
            Quantity = request.Quantity,
            SupplierName = request.SupplierName?.Trim(),
            DocumentNumber = request.DocumentNumber?.Trim(),
            Note = request.Note?.Trim(),
            Status = GoodsReceiptStatus.PendingApproval,
            CreatedByUserId = createdByUserId
        };

        _context.GoodsReceiptRequests.Add(receipt);
        await _context.SaveChangesAsync();

        var dto = await GetGoodsReceiptDtoAsync(receipt.Id);
        await _hubContext.Clients.Group($"branch:{receipt.BranchId}").SendAsync("ReceiptUpdated", dto);
        await _hubContext.Clients.Group("admin").SendAsync("ReceiptUpdated", dto);
        return dto;
    }

    public async Task<GoodsReceiptDto> ApproveGoodsReceiptAsync(
        int receiptId,
        int approvedByUserId,
        string role,
        int? userBranchId,
        string? reviewNote)
    {
        var receipt = await _context.GoodsReceiptRequests
            .Include(r => r.CreatedByUser)
            .FirstOrDefaultAsync(r => r.Id == receiptId)
            ?? throw new KeyNotFoundException("Không tìm thấy phiếu nhập kho.");

        if (role == "StoreManager" && (!userBranchId.HasValue || receipt.BranchId != userBranchId.Value))
            throw new UnauthorizedAccessException("Quản lý chỉ được phê duyệt phiếu nhập kho thuộc chi nhánh của mình.");

        if (receipt.Status != GoodsReceiptStatus.PendingApproval)
            throw new InvalidOperationException("Phiếu nhập kho này đã được xử lý trước đó.");

        if (receipt.CreatedByUserId == approvedByUserId)
            throw new InvalidOperationException(
                "Bạn là người lập phiếu nhập kho này. Quản lý còn lại của chi nhánh phải là người kiểm tra và phê duyệt chứng từ."
            );

        if (await _context.InventoryBatches.AnyAsync(b => b.BranchId == receipt.BranchId && b.ProductId == receipt.ProductId && b.BatchCode == receipt.BatchCode))
            throw new InvalidOperationException($"Mã lô '{receipt.BatchCode}' đã tồn tại trong kho.");

        var approver = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == approvedByUserId);

        await _uow.BeginTransactionAsync();
        try
        {
            var batch = new InventoryBatch
            {
                BranchId = receipt.BranchId,
                ProductId = receipt.ProductId,
                BatchCode = receipt.BatchCode,
                ManufactureDate = receipt.ManufactureDate,
                ExpiryDate = receipt.ExpiryDate,
                ImportPrice = receipt.ImportPrice,
                QuantityImported = receipt.Quantity,
                QuantityRemaining = receipt.Quantity
            };
            _context.InventoryBatches.Add(batch);

            var bp = await _context.BranchProducts
                .FirstOrDefaultAsync(x => x.BranchId == receipt.BranchId && x.ProductId == receipt.ProductId);
            if (bp == null)
            {
                _context.BranchProducts.Add(new BranchProduct
                {
                    BranchId = receipt.BranchId,
                    ProductId = receipt.ProductId,
                    IsAvailable = true
                });
            }

            await _context.SaveChangesAsync();

            var creatorTag = receipt.CreatedByUser.Username ?? receipt.CreatedByUser.FullName;
            var approverTag = approver?.Username ?? approver?.FullName ?? $"#{approvedByUserId}";

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                BranchId = receipt.BranchId,
                ProductId = receipt.ProductId,
                BatchId = batch.Id,
                TransactionType = InventoryTransactionType.Import,
                QuantityChange = receipt.Quantity,
                UnitPrice = receipt.ImportPrice,
                ReferenceCode = receipt.ReceiptCode,
                Note = $"Duyệt nhập kho {receipt.ReceiptCode} · Lập: {creatorTag} · Duyệt: {approverTag}"
                    + (string.IsNullOrWhiteSpace(receipt.DocumentNumber) ? "" : $" · CT: {receipt.DocumentNumber}"),
                PerformedByUserId = approvedByUserId
            });

            receipt.Status = GoodsReceiptStatus.Approved;
            receipt.ApprovedByUserId = approvedByUserId;
            receipt.ReviewNote = string.IsNullOrWhiteSpace(reviewNote) ? "Đã đối chiếu chứng từ và duyệt nhập kho" : reviewNote.Trim();
            receipt.CreatedBatchId = batch.Id;
            receipt.ReviewedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            await _uow.CommitTransactionAsync();

            var dto = await GetGoodsReceiptDtoAsync(receipt.Id);
            await _hubContext.Clients.Group($"branch:{receipt.BranchId}").SendAsync("ReceiptUpdated", dto);
            await _hubContext.Clients.Group("admin").SendAsync("ReceiptUpdated", dto);
            await _hubContext.Clients.Group($"branch:{receipt.BranchId}")
                .SendAsync("StockUpdated", new { branchId = receipt.BranchId, orderCode = receipt.ReceiptCode });
            await _hubContext.Clients.Group("admin")
                .SendAsync("StockUpdated", new { branchId = receipt.BranchId, orderCode = receipt.ReceiptCode });
            return dto;
        }
        catch
        {
            await _uow.RollbackTransactionAsync();
            throw;
        }
    }

    public async Task<GoodsReceiptDto> RejectGoodsReceiptAsync(
        int receiptId,
        int rejectedByUserId,
        string role,
        int? userBranchId,
        string? reviewNote)
    {
        var receipt = await _context.GoodsReceiptRequests.FirstOrDefaultAsync(r => r.Id == receiptId)
            ?? throw new KeyNotFoundException("Không tìm thấy phiếu nhập kho.");

        if (role == "StoreManager" && (!userBranchId.HasValue || receipt.BranchId != userBranchId.Value))
            throw new UnauthorizedAccessException("Quản lý chỉ được từ chối phiếu nhập kho thuộc chi nhánh của mình.");

        if (receipt.Status != GoodsReceiptStatus.PendingApproval)
            throw new InvalidOperationException("Phiếu nhập kho này đã được xử lý trước đó.");

        if (receipt.CreatedByUserId == rejectedByUserId)
            throw new InvalidOperationException("Bạn là người lập phiếu. Quản lý còn lại của chi nhánh sẽ kiểm tra và xử lý phiếu này.");

        receipt.Status = GoodsReceiptStatus.Rejected;
        receipt.ApprovedByUserId = rejectedByUserId;
        receipt.ReviewNote = string.IsNullOrWhiteSpace(reviewNote) ? "Từ chối chứng từ nhập kho" : reviewNote.Trim();
        receipt.ReviewedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        var dto = await GetGoodsReceiptDtoAsync(receipt.Id);
        await _hubContext.Clients.Group($"branch:{receipt.BranchId}").SendAsync("ReceiptUpdated", dto);
        await _hubContext.Clients.Group("admin").SendAsync("ReceiptUpdated", dto);
        return dto;
    }

    private async Task<GoodsReceiptDto> GetGoodsReceiptDtoAsync(int id)
    {
        var r = await _context.GoodsReceiptRequests
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Product)
            .Include(x => x.CreatedByUser)
            .Include(x => x.ApprovedByUser)
            .FirstAsync(x => x.Id == id);
        return MapReceiptDto(r);
    }

    private static GoodsReceiptDto MapReceiptDto(GoodsReceiptRequest r) => new(
        r.Id, r.ReceiptCode, r.BranchId, r.Branch.Name, r.ProductId, r.Product.Name,
        r.BatchCode, r.ManufactureDate, r.ExpiryDate, r.ImportPrice, r.Quantity,
        r.SupplierName, r.DocumentNumber, r.Note, r.Status.ToString(),
        r.CreatedByUserId, r.CreatedByUser.FullName, r.CreatedByUser.Username,
        r.ApprovedByUserId, r.ApprovedByUser?.FullName, r.ApprovedByUser?.Username,
        r.ReviewNote, r.CreatedBatchId, r.CreatedAt, r.ReviewedAt
    );
}
