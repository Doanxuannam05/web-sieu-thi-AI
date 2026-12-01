using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class VouchersController : ControllerBase
{
    private readonly AppDbContext _context;

    public VouchersController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<List<VoucherDto>>> GetVouchers([FromQuery] int? branchId, [FromQuery] bool onlyActive = true)
    {
        var now = DateTime.UtcNow;
        var query = _context.Vouchers.Include(v => v.Branch).AsQueryable();

        if (branchId.HasValue)
            query = query.Where(v => v.BranchId == null || v.BranchId == branchId.Value);

        if (onlyActive)
            query = query.Where(v => v.IsActive && v.StartDate <= now && v.EndDate >= now && v.UsedCount < v.UsageLimit);

        var list = await query.OrderByDescending(v => v.CreatedAt)
            .Select(v => new VoucherDto(
                v.Id, v.Code, v.Name, v.BranchId, v.Branch != null ? v.Branch.Name : "Toàn chuỗi",
                v.VoucherType.ToString(), v.DiscountType.ToString(), v.DiscountValue,
                v.MinOrderAmount, v.MaxDiscountAmount, v.TargetProductId,
                v.StartDate, v.EndDate, v.UsageLimit, v.UsedCount, v.IsActive
            )).ToListAsync();
        return Ok(list);
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost]
    public async Task<ActionResult<VoucherDto>> Create([FromBody] CreateVoucherRequest request)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        var userBranch = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : (int?)null;

        int? effectiveBranchId = role == "StoreManager" ? userBranch : request.BranchId;
        var code = request.Code.Trim().ToUpperInvariant();

        if (await _context.Vouchers.AnyAsync(v => v.Code == code))
            return BadRequest(new { error = $"Mã giảm giá '{code}' đã tồn tại." });

        var voucher = new Voucher
        {
            Code = code,
            Name = request.Name.Trim(),
            BranchId = effectiveBranchId,
            VoucherType = request.VoucherType,
            DiscountType = request.DiscountType,
            DiscountValue = request.DiscountValue,
            MinOrderAmount = request.MinOrderAmount,
            MaxDiscountAmount = request.MaxDiscountAmount,
            TargetProductId = request.TargetProductId,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            UsageLimit = request.UsageLimit,
            IsActive = true
        };
        _context.Vouchers.Add(voucher);
        await _context.SaveChangesAsync();
        if (voucher.BranchId.HasValue)
            await _context.Entry(voucher).Reference(v => v.Branch).LoadAsync();

        return Ok(new VoucherDto(
            voucher.Id, voucher.Code, voucher.Name, voucher.BranchId, voucher.Branch?.Name ?? "Toàn chuỗi",
            voucher.VoucherType.ToString(), voucher.DiscountType.ToString(), voucher.DiscountValue,
            voucher.MinOrderAmount, voucher.MaxDiscountAmount, voucher.TargetProductId,
            voucher.StartDate, voucher.EndDate, voucher.UsageLimit, voucher.UsedCount, voucher.IsActive
        ));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPatch("{id:int}/toggle")]
    public async Task<ActionResult> Toggle(int id)
    {
        var voucher = await _context.Vouchers.FindAsync(id)
            ?? throw new KeyNotFoundException("Không tìm thấy mã giảm giá.");
        voucher.IsActive = !voucher.IsActive;
        await _context.SaveChangesAsync();
        return Ok(new { id = voucher.Id, isActive = voucher.IsActive });
    }
}
