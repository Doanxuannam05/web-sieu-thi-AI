using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.API.DTOs;
using Supermarket.API.Services;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Admin,StoreManager")]
public class ReportsController : ControllerBase
{
    private readonly IReportService _reportService;

    public ReportsController(IReportService reportService)
    {
        _reportService = reportService;
    }

    private int? ResolveBranchId(int? requestedBranchId)
    {
        if (User.IsInRole("Admin")) return requestedBranchId;
        return int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : null;
    }

    [HttpGet("dashboard")]
    public async Task<ActionResult<DashboardSummaryDto>> GetDashboard(
        [FromQuery] int? branchId,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate)
    {
        return Ok(await _reportService.GetDashboardSummaryAsync(ResolveBranchId(branchId), fromDate, toDate));
    }

    [HttpGet("export-excel")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] int? year,
        [FromQuery] int? month,
        [FromQuery] int? branchId)
    {
        var now = DateTime.UtcNow;
        int y = year ?? now.Year;
        int m = month ?? now.Month;

        var bytes = await _reportService.ExportMonthlyRevenueExcelAsync(y, m, ResolveBranchId(branchId));
        var fileName = $"BaoCaoDoanhThu_{y}_{m:D2}.xlsx";
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }
}
