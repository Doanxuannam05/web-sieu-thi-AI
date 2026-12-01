using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;

namespace Supermarket.API.Services;

public interface IReportService
{
    Task<DashboardSummaryDto> GetDashboardSummaryAsync(int? branchId, DateTime? fromDate, DateTime? toDate);
    Task<byte[]> ExportMonthlyRevenueExcelAsync(int year, int month, int? branchId);
}

public class ReportService : IReportService
{
    private readonly AppDbContext _context;

    public ReportService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<DashboardSummaryDto> GetDashboardSummaryAsync(int? branchId, DateTime? fromDate, DateTime? toDate)
    {
        var ordersQuery = _context.Orders
            .Include(o => o.Branch)
            .Include(o => o.Items)
            .Where(o => o.Status != OrderStatus.Cancelled)
            .AsQueryable();

        if (branchId.HasValue)
            ordersQuery = ordersQuery.Where(o => o.BranchId == branchId.Value);
        if (fromDate.HasValue)
            ordersQuery = ordersQuery.Where(o => o.CreatedAt >= fromDate.Value);
        if (toDate.HasValue)
            ordersQuery = ordersQuery.Where(o => o.CreatedAt <= toDate.Value);

        var orders = await ordersQuery.ToListAsync();

        var totalRevenue = orders.Sum(o => o.TotalAmount);
        var totalCost = orders.SelectMany(o => o.Items).Sum(i => i.CostPrice * i.Quantity);
        var estimatedProfit = totalRevenue - totalCost;

        var branches = await _context.Branches
            .Where(b => !branchId.HasValue || b.Id == branchId.Value)
            .ToListAsync();

        var branchRevenues = branches.Select(b =>
        {
            var bOrders = orders.Where(o => o.BranchId == b.Id).ToList();
            var rev = bOrders.Sum(o => o.TotalAmount);
            var cost = bOrders.SelectMany(o => o.Items).Sum(i => i.CostPrice * i.Quantity);
            return new BranchRevenueDto(
                b.Id, b.Code, b.Name,
                bOrders.Count,
                bOrders.Count(o => o.Channel == OrderChannel.POS),
                bOrders.Count(o => o.Channel == OrderChannel.Online),
                rev,
                rev - cost
            );
        }).ToList();

        var productLookup = await _context.Products.ToDictionaryAsync(p => p.Id, p => p.Barcode);
        var topProducts = orders
            .SelectMany(o => o.Items)
            .GroupBy(i => new { i.ProductId, i.ProductName })
            .Select(g => new TopProductDto(
                g.Key.ProductId,
                productLookup.GetValueOrDefault(g.Key.ProductId, ""),
                g.Key.ProductName,
                g.Sum(x => x.Quantity),
                g.Sum(x => x.LineTotal)
            ))
            .OrderByDescending(x => x.TotalRevenue)
            .Take(10)
            .ToList();

        var cutoff = DateTime.UtcNow.AddDays(7);
        var batchQuery = _context.InventoryBatches.Where(b => b.QuantityRemaining > 0);
        if (branchId.HasValue)
            batchQuery = batchQuery.Where(b => b.BranchId == branchId.Value);

        var nearExpiryCount = await batchQuery.CountAsync(b => b.ExpiryDate <= cutoff && b.ExpiryDate > DateTime.UtcNow);

        var lowStockCount = await batchQuery
            .Where(b => b.ExpiryDate > DateTime.UtcNow)
            .GroupBy(b => new { b.BranchId, b.ProductId })
            .Select(g => g.Sum(x => x.QuantityRemaining))
            .CountAsync(total => total < 15);

        return new DashboardSummaryDto(
            totalRevenue,
            estimatedProfit,
            orders.Count,
            orders.Count(o => o.Channel == OrderChannel.POS),
            orders.Count(o => o.Channel == OrderChannel.Online),
            nearExpiryCount,
            lowStockCount,
            branchRevenues,
            topProducts
        );
    }

    public async Task<byte[]> ExportMonthlyRevenueExcelAsync(int year, int month, int? branchId)
    {
        var fromDate = new DateTime(year, month, 1, 0, 0, 0, DateTimeKind.Utc);
        var toDate = fromDate.AddMonths(1);
        var summary = await GetDashboardSummaryAsync(branchId, fromDate, toDate);

        using var workbook = new XLWorkbook();

        // Sheet 1: Tổng hợp chuỗi
        var ws1 = workbook.Worksheets.Add("TongHopChuoi");
        ws1.Cell(1, 1).Value = $"BÁO CÁO DOANH THU HỆ THỐNG SIÊU THỊ O2O - THÁNG {month:D2}/{year}";
        ws1.Cell(1, 1).Style.Font.Bold = true;
        ws1.Cell(1, 1).Style.Font.FontSize = 14;

        ws1.Cell(3, 1).Value = "Chỉ tiêu";
        ws1.Cell(3, 2).Value = "Giá trị";
        ws1.Range("A3:B3").Style.Font.Bold = true;
        ws1.Range("A3:B3").Style.Fill.BackgroundColor = XLColor.LightGreen;

        ws1.Cell(4, 1).Value = "Tổng doanh thu (VND)";
        ws1.Cell(4, 2).Value = summary.TotalRevenue;
        ws1.Cell(4, 2).Style.NumberFormat.Format = "#,##0";

        ws1.Cell(5, 1).Value = "Lợi nhuận ước tính (VND)";
        ws1.Cell(5, 2).Value = summary.EstimatedProfit;
        ws1.Cell(5, 2).Style.NumberFormat.Format = "#,##0";

        ws1.Cell(6, 1).Value = "Tổng số đơn hàng";
        ws1.Cell(6, 2).Value = summary.TotalOrders;

        ws1.Cell(7, 1).Value = "Đơn POS (tại quầy)";
        ws1.Cell(7, 2).Value = summary.PosOrders;

        ws1.Cell(8, 1).Value = "Đơn Online (Mobile App)";
        ws1.Cell(8, 2).Value = summary.OnlineOrders;

        ws1.Cell(9, 1).Value = "Số lô hàng cận date (<= 7 ngày)";
        ws1.Cell(9, 2).Value = summary.NearExpiryBatchCount;
        ws1.Columns().AdjustToContents();

        // Sheet 2: Chi tiết chi nhánh
        var ws2 = workbook.Worksheets.Add("ChiTietChiNhanh");
        string[] headers2 = { "Mã CN", "Tên chi nhánh", "Tổng đơn", "Đơn POS", "Đơn Online", "Doanh thu (VND)", "Lợi nhuận ước tính (VND)" };
        for (int c = 0; c < headers2.Length; c++)
        {
            ws2.Cell(1, c + 1).Value = headers2[c];
            ws2.Cell(1, c + 1).Style.Font.Bold = true;
            ws2.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.LightBlue;
        }

        for (int r = 0; r < summary.BranchRevenues.Count; r++)
        {
            var b = summary.BranchRevenues[r];
            ws2.Cell(r + 2, 1).Value = b.BranchCode;
            ws2.Cell(r + 2, 2).Value = b.BranchName;
            ws2.Cell(r + 2, 3).Value = b.TotalOrders;
            ws2.Cell(r + 2, 4).Value = b.PosOrders;
            ws2.Cell(r + 2, 5).Value = b.OnlineOrders;
            ws2.Cell(r + 2, 6).Value = b.Revenue;
            ws2.Cell(r + 2, 6).Style.NumberFormat.Format = "#,##0";
            ws2.Cell(r + 2, 7).Value = b.EstimatedProfit;
            ws2.Cell(r + 2, 7).Style.NumberFormat.Format = "#,##0";
        }
        ws2.Columns().AdjustToContents();

        // Sheet 3: Top sản phẩm
        var ws3 = workbook.Worksheets.Add("TopSanPham");
        string[] headers3 = { "Mã vạch", "Tên sản phẩm", "Số lượng bán", "Doanh thu (VND)" };
        for (int c = 0; c < headers3.Length; c++)
        {
            ws3.Cell(1, c + 1).Value = headers3[c];
            ws3.Cell(1, c + 1).Style.Font.Bold = true;
            ws3.Cell(1, c + 1).Style.Fill.BackgroundColor = XLColor.LightYellow;
        }

        for (int r = 0; r < summary.TopProducts.Count; r++)
        {
            var p = summary.TopProducts[r];
            ws3.Cell(r + 2, 1).Value = p.Barcode;
            ws3.Cell(r + 2, 2).Value = p.ProductName;
            ws3.Cell(r + 2, 3).Value = p.TotalQuantitySold;
            ws3.Cell(r + 2, 4).Value = p.TotalRevenue;
            ws3.Cell(r + 2, 4).Style.NumberFormat.Format = "#,##0";
        }
        ws3.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }
}
