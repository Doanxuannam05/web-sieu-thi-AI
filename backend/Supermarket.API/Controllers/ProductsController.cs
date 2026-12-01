using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ProductsController : ControllerBase
{
    private readonly AppDbContext _context;

    public ProductsController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("categories")]
    public async Task<ActionResult<List<CategoryDto>>> GetCategories()
    {
        var list = await _context.Categories.OrderBy(c => c.Name)
            .Select(c => new CategoryDto(c.Id, c.Name, c.Slug, c.Description, c.Icon))
            .ToListAsync();
        return Ok(list);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("categories")]
    public async Task<ActionResult<CategoryDto>> CreateCategory([FromBody] CreateCategoryRequest request)
    {
        var cat = new Category
        {
            Name = request.Name.Trim(),
            Slug = request.Slug.Trim().ToLowerInvariant(),
            Description = request.Description,
            Icon = request.Icon
        };
        _context.Categories.Add(cat);
        await _context.SaveChangesAsync();
        return Ok(new CategoryDto(cat.Id, cat.Name, cat.Slug, cat.Description, cat.Icon));
    }

    [HttpGet]
    public async Task<ActionResult<List<ProductDto>>> GetMasterProducts([FromQuery] string? search, [FromQuery] int? categoryId)
    {
        var query = _context.Products.Include(p => p.Category).AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(p => p.Name.Contains(s) || p.Barcode.Contains(s));
        }
        if (categoryId.HasValue)
            query = query.Where(p => p.CategoryId == categoryId.Value);

        var list = await query.OrderBy(p => p.Name)
            .Select(p => new ProductDto(
                p.Id, p.Barcode, p.Name, p.CategoryId, p.Category.Name,
                p.Unit, p.BasePrice, p.ImageUrl, p.Description, p.NutritionTags, p.IsActive
            )).ToListAsync();
        return Ok(list);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<ActionResult<ProductDto>> CreateMasterProduct([FromBody] CreateProductRequest request)
    {
        var barcode = request.Barcode.Trim();
        if (await _context.Products.AnyAsync(p => p.Barcode == barcode))
            return BadRequest(new { error = $"Mã vạch '{barcode}' đã tồn tại trong danh mục gốc." });

        var product = new Product
        {
            Barcode = barcode,
            Name = request.Name.Trim(),
            CategoryId = request.CategoryId,
            Unit = request.Unit.Trim(),
            BasePrice = request.BasePrice,
            ImageUrl = request.ImageUrl,
            Description = request.Description,
            NutritionTags = request.NutritionTags,
            IsActive = true
        };
        _context.Products.Add(product);
        await _context.SaveChangesAsync();
        await _context.Entry(product).Reference(p => p.Category).LoadAsync();

        return Ok(new ProductDto(
            product.Id, product.Barcode, product.Name, product.CategoryId, product.Category.Name,
            product.Unit, product.BasePrice, product.ImageUrl, product.Description, product.NutritionTags, product.IsActive
        ));
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    public async Task<ActionResult<ProductDto>> UpdateMasterProduct(int id, [FromBody] UpdateProductRequest request)
    {
        var product = await _context.Products.Include(p => p.Category).FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new KeyNotFoundException("Không tìm thấy sản phẩm.");

        product.Name = request.Name.Trim();
        product.CategoryId = request.CategoryId;
        product.Unit = request.Unit.Trim();
        product.BasePrice = request.BasePrice;
        product.ImageUrl = request.ImageUrl;
        product.Description = request.Description;
        product.NutritionTags = request.NutritionTags;
        product.IsActive = request.IsActive;

        await _context.SaveChangesAsync();
        await _context.Entry(product).Reference(p => p.Category).LoadAsync();

        return Ok(new ProductDto(
            product.Id, product.Barcode, product.Name, product.CategoryId, product.Category.Name,
            product.Unit, product.BasePrice, product.ImageUrl, product.Description, product.NutritionTags, product.IsActive
        ));
    }

    /// <summary>
    /// Branch-specific product catalog with live FEFO stock & near-expiry flag (for Customer O2O & POS)
    /// </summary>
    [HttpGet("branch/{branchId:int}")]
    public async Task<ActionResult<List<BranchProductStockDto>>> GetBranchCatalog(
        int branchId,
        [FromQuery] string? search,
        [FromQuery] int? categoryId,
        [FromQuery] bool onlyAvailable = true)
    {
        var now = DateTime.UtcNow;
        var productsQuery = _context.Products.Include(p => p.Category).Where(p => p.IsActive).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            productsQuery = productsQuery.Where(p => p.Name.Contains(s) || p.Barcode.Contains(s));
        }
        if (categoryId.HasValue)
            productsQuery = productsQuery.Where(p => p.CategoryId == categoryId.Value);

        var products = await productsQuery.OrderBy(p => p.Name).ToListAsync();
        var branchProducts = await _context.BranchProducts
            .Where(bp => bp.BranchId == branchId)
            .ToDictionaryAsync(bp => bp.ProductId);

        var stockMap = await _context.InventoryBatches
            .Where(b => b.BranchId == branchId && b.QuantityRemaining > 0 && b.ExpiryDate > now)
            .GroupBy(b => b.ProductId)
            .Select(g => new
            {
                ProductId = g.Key,
                TotalStock = g.Sum(x => x.QuantityRemaining),
                NearestExpiry = g.Min(x => x.ExpiryDate)
            })
            .ToDictionaryAsync(x => x.ProductId);

        var result = new List<BranchProductStockDto>();
        foreach (var p in products)
        {
            branchProducts.TryGetValue(p.Id, out var bp);
            bool isAvailable = bp?.IsAvailable ?? true;
            if (onlyAvailable && !isAvailable) continue;

            stockMap.TryGetValue(p.Id, out var st);
            int totalStock = st?.TotalStock ?? 0;
            DateTime? nearestExpiry = st?.NearestExpiry;
            bool hasNearExpiry = nearestExpiry.HasValue && (nearestExpiry.Value - now).TotalDays <= 7;

            result.Add(new BranchProductStockDto(
                p.Id, p.Barcode, p.Name, p.CategoryId, p.Category.Name, p.Unit,
                bp?.BranchPrice ?? p.BasePrice, p.BasePrice, p.ImageUrl, p.Description, p.NutritionTags,
                isAvailable, totalStock, nearestExpiry, hasNearExpiry
            ));
        }

        return Ok(result);
    }

    /// <summary>
    /// Quick barcode lookup for POS Cashier & Mobile Staff Scanner
    /// </summary>
    [HttpGet("branch/{branchId:int}/barcode/{barcode}")]
    public async Task<ActionResult<BranchProductStockDto>> LookupByBarcode(int branchId, string barcode)
    {
        var now = DateTime.UtcNow;
        var p = await _context.Products.Include(x => x.Category)
            .FirstOrDefaultAsync(x => x.Barcode == barcode.Trim())
            ?? throw new KeyNotFoundException($"Không tìm thấy sản phẩm với mã vạch '{barcode}'.");

        var bp = await _context.BranchProducts
            .FirstOrDefaultAsync(x => x.BranchId == branchId && x.ProductId == p.Id);

        var batches = await _context.InventoryBatches
            .Where(b => b.BranchId == branchId && b.ProductId == p.Id && b.QuantityRemaining > 0 && b.ExpiryDate > now)
            .OrderBy(b => b.ExpiryDate)
            .ToListAsync();

        int totalStock = batches.Sum(b => b.QuantityRemaining);
        DateTime? nearest = batches.FirstOrDefault()?.ExpiryDate;

        return Ok(new BranchProductStockDto(
            p.Id, p.Barcode, p.Name, p.CategoryId, p.Category.Name, p.Unit,
            bp?.BranchPrice ?? p.BasePrice, p.BasePrice, p.ImageUrl, p.Description, p.NutritionTags,
            bp?.IsAvailable ?? true, totalStock, nearest,
            nearest.HasValue && (nearest.Value - now).TotalDays <= 7
        ));
    }

    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPut("branch/{branchId:int}/{productId:int}")]
    public async Task<ActionResult> UpdateBranchProduct(int branchId, int productId, [FromBody] UpdateBranchProductRequest request)
    {
        var role = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var userBranchId = User.FindFirst("branch_id")?.Value;
        if (role == "StoreManager" && userBranchId != branchId.ToString())
            throw new UnauthorizedAccessException("Quản lý chi nhánh chỉ được điều chỉnh giá/trạng thái tại chi nhánh mình.");

        var bp = await _context.BranchProducts
            .FirstOrDefaultAsync(x => x.BranchId == branchId && x.ProductId == productId);

        if (bp == null)
        {
            bp = new BranchProduct
            {
                BranchId = branchId,
                ProductId = productId,
                BranchPrice = request.BranchPrice,
                IsAvailable = request.IsAvailable
            };
            _context.BranchProducts.Add(bp);
        }
        else
        {
            bp.BranchPrice = request.BranchPrice;
            bp.IsAvailable = request.IsAvailable;
            bp.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        return Ok(new { message = "Cập nhật thông tin sản phẩm tại chi nhánh thành công." });
    }
}
