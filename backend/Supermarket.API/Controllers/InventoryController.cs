using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.API.DTOs;
using Supermarket.API.Services;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Admin,StoreManager,Staff")]
public class InventoryController : ControllerBase
{
    private readonly IInventoryService _inventoryService;

    public InventoryController(IInventoryService inventoryService)
    {
        _inventoryService = inventoryService;
    }

    private int GetCurrentUserId() => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private int? GetUserBranchId() => int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : null;
    private bool IsAdmin() => User.IsInRole("Admin");

    private int? ResolveEffectiveBranchId(int? requestedBranchId)
    {
        if (IsAdmin()) return requestedBranchId;
        var userBranch = GetUserBranchId() ?? throw new UnauthorizedAccessException("Tài khoản chưa được gán chi nhánh.");
        if (requestedBranchId.HasValue && requestedBranchId.Value != userBranch)
            throw new UnauthorizedAccessException("Bạn chỉ có quyền thao tác kho tại chi nhánh của mình.");
        return userBranch;
    }

    [HttpGet("batches")]
    public async Task<ActionResult<List<InventoryBatchDto>>> GetBatches(
        [FromQuery] int? branchId,
        [FromQuery] int? productId,
        [FromQuery] int? nearExpiryDays)
    {
        var effectiveBranch = ResolveEffectiveBranchId(branchId);
        return Ok(await _inventoryService.GetBatchesAsync(effectiveBranch, productId, nearExpiryDays));
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("import")]
    public async Task<ActionResult<InventoryBatchDto>> ImportBatch([FromBody] ImportBatchRequest request)
    {
        ResolveEffectiveBranchId(request.BranchId);
        return Ok(await _inventoryService.ImportBatchAsync(request, GetCurrentUserId()));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpGet("receipts")]
    public async Task<ActionResult<List<GoodsReceiptDto>>> GetReceipts(
        [FromQuery] int? branchId,
        [FromQuery] Entities.GoodsReceiptStatus? status)
    {
        var effectiveBranch = ResolveEffectiveBranchId(branchId);
        return Ok(await _inventoryService.GetGoodsReceiptsAsync(effectiveBranch, status));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("receipts")]
    public async Task<ActionResult<GoodsReceiptDto>> CreateReceipt([FromBody] CreateGoodsReceiptRequest request)
    {
        var effectiveBranch = ResolveEffectiveBranchId(request.BranchId) ?? request.BranchId;
        var scopedReq = request with { BranchId = effectiveBranch };
        return Ok(await _inventoryService.CreateGoodsReceiptAsync(scopedReq, GetCurrentUserId()));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("receipts/{id:int}/approve")]
    public async Task<ActionResult<GoodsReceiptDto>> ApproveReceipt(
        int id,
        [FromBody] ReviewGoodsReceiptRequest? request)
    {
        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        return Ok(await _inventoryService.ApproveGoodsReceiptAsync(
            id, GetCurrentUserId(), role, GetUserBranchId(), request?.ReviewNote
        ));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("receipts/{id:int}/reject")]
    public async Task<ActionResult<GoodsReceiptDto>> RejectReceipt(
        int id,
        [FromBody] ReviewGoodsReceiptRequest? request)
    {
        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        return Ok(await _inventoryService.RejectGoodsReceiptAsync(
            id, GetCurrentUserId(), role, GetUserBranchId(), request?.ReviewNote
        ));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("dispose-or-transfer")]
    public async Task<ActionResult<InventoryBatchDto>> DisposeOrTransfer([FromBody] DisposeOrTransferBatchRequest request)
    {
        return Ok(await _inventoryService.DisposeOrTransferBatchAsync(request, GetCurrentUserId()));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpGet("audits")]
    public async Task<ActionResult<List<StockAuditDto>>> GetAudits([FromQuery] int? branchId)
    {
        var effectiveBranch = ResolveEffectiveBranchId(branchId);
        return Ok(await _inventoryService.GetStockAuditsAsync(effectiveBranch));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("audits")]
    public async Task<ActionResult<StockAuditDto>> CreateAudit([FromBody] CreateStockAuditRequest request)
    {
        ResolveEffectiveBranchId(request.BranchId);
        return Ok(await _inventoryService.CreateStockAuditAsync(request, GetCurrentUserId()));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("audits/{id:int}/finalize")]
    public async Task<ActionResult<StockAuditDto>> FinalizeAudit(int id)
    {
        return Ok(await _inventoryService.FinalizeStockAuditAsync(id, GetCurrentUserId()));
    }

    [HttpGet("transactions")]
    public async Task<ActionResult<List<InventoryTransactionDto>>> GetTransactions([FromQuery] int? branchId, [FromQuery] int limit = 50)
    {
        var effectiveBranch = ResolveEffectiveBranchId(branchId);
        return Ok(await _inventoryService.GetTransactionsAsync(effectiveBranch, limit));
    }
}
