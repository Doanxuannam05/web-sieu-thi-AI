using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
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
}

public class InventoryService : IInventoryService
{
    private readonly AppDbContext _context;
    private readonly IUnitOfWork _uow;

    public InventoryService(AppDbContext context, IUnitOfWork uow)
    {
        _context = context;
        _uow = uow;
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
}
