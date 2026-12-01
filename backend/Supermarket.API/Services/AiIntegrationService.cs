using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;

namespace Supermarket.API.Services;

public interface IAiIntegrationService
{
    Task<AiRecommendResponse> GetRecommendationsAsync(AiRecommendRequest request);
    Task<AiMealPlanResponse> GenerateMealPlanAsync(AiMealPlanRequest request);
}

public class AiIntegrationService : IAiIntegrationService
{
    private readonly AppDbContext _context;
    private readonly HttpClient _httpClient;
    private readonly ILogger<AiIntegrationService> _logger;

    public AiIntegrationService(AppDbContext context, HttpClient httpClient, ILogger<AiIntegrationService> logger)
    {
        _context = context;
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<AiRecommendResponse> GetRecommendationsAsync(AiRecommendRequest request)
    {
        var now = DateTime.UtcNow;
        var inStockProducts = await GetBranchInStockCatalogAsync(request.BranchId, now);

        // Fetch recent order baskets for Apriori training/inference
        var historicalBaskets = await _context.Orders
            .Where(o => o.Status != OrderStatus.Cancelled)
            .OrderByDescending(o => o.CreatedAt)
            .Take(200)
            .Select(o => o.Items.Select(i => i.ProductId).Distinct().ToList())
            .ToListAsync();

        var payload = new
        {
            branch_id = request.BranchId,
            cart_product_ids = request.CartProductIds,
            preference_tags = request.PreferenceTags ?? "",
            top_k = request.TopK,
            historical_baskets = historicalBaskets,
            available_products = inStockProducts.Select(p => new
            {
                product_id = p.ProductId,
                name = p.Name,
                price = p.EffectivePrice,
                unit = p.Unit,
                stock = p.TotalStock,
                tags = p.NutritionTags ?? ""
            }).ToList()
        };

        try
        {
            var resp = await _httpClient.PostAsJsonAsync("/recommend", payload);
            if (resp.IsSuccessStatusCode)
            {
                var aiResult = await resp.Content.ReadFromJsonAsync<AiRecommendResponse>();
                if (aiResult != null) return aiResult;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI Service unreachable for /recommend, falling back to local recommendation.");
        }

        // Fallback if AI service is offline
        var cartSet = request.CartProductIds.ToHashSet();
        var tags = (request.PreferenceTags ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var fallback = inStockProducts
            .Where(p => !cartSet.Contains(p.ProductId))
            .OrderByDescending(p => tags.Count(t => (p.NutritionTags ?? "").Contains(t, StringComparison.OrdinalIgnoreCase)))
            .ThenByDescending(p => p.TotalStock)
            .Take(request.TopK)
            .Select(p => new AiRecommendedItemDto(
                p.ProductId, p.Name, p.EffectivePrice, p.Unit, p.TotalStock,
                tags.Length > 0 ? $"Phù hợp nhu cầu: {request.PreferenceTags}" : "Sản phẩm bán chạy tại chi nhánh",
                0.75
            )).ToList();

        return new AiRecommendResponse("LocalFallback", fallback);
    }

    public async Task<AiMealPlanResponse> GenerateMealPlanAsync(AiMealPlanRequest request)
    {
        var now = DateTime.UtcNow;
        var inStockProducts = await GetBranchInStockCatalogAsync(request.BranchId, now);

        var payload = new
        {
            branch_id = request.BranchId,
            budget = request.Budget,
            servings = request.Servings,
            diet_goal = request.DietGoal,
            extra_prompt = request.ExtraPrompt ?? "",
            available_products = inStockProducts.Select(p => new
            {
                product_id = p.ProductId,
                name = p.Name,
                category = p.CategoryName,
                price = p.EffectivePrice,
                unit = p.Unit,
                stock = p.TotalStock,
                tags = p.NutritionTags ?? ""
            }).ToList()
        };

        try
        {
            var resp = await _httpClient.PostAsJsonAsync("/meal-plan", payload);
            if (resp.IsSuccessStatusCode)
            {
                var aiResult = await resp.Content.ReadFromJsonAsync<AiMealPlanResponse>();
                if (aiResult != null) return aiResult;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI Service unreachable for /meal-plan, falling back to local budget planner.");
        }

        // Local deterministic fallback grounded in real branch stock
        var chosen = new List<AiMealIngredientDto>();
        decimal runningTotal = 0;
        var filtered = inStockProducts
            .OrderByDescending(p => (p.NutritionTags ?? "").Contains(request.DietGoal, StringComparison.OrdinalIgnoreCase))
            .ThenBy(p => p.EffectivePrice)
            .ToList();

        foreach (var p in filtered)
        {
            if (runningTotal + p.EffectivePrice <= request.Budget && chosen.Count < 5)
            {
                chosen.Add(new AiMealIngredientDto(p.ProductId, p.Name, 1, p.Unit, p.EffectivePrice, p.EffectivePrice, p.TotalStock));
                runningTotal += p.EffectivePrice;
            }
        }

        return new AiMealPlanResponse(
            $"Thực đơn gợi ý cho {request.Servings} người ({request.DietGoal}) bám sát tồn kho thực tế và ngân sách {request.Budget:N0}đ.",
            runningTotal,
            request.Budget,
            "local-inventory-fallback",
            new List<AiMealDishDto>
            {
                new("Món chính giàu dinh dưỡng", "Bữa trưa / tối", "Chế biến từ nguyên liệu tươi đang có sẵn tại siêu thị."),
                new("Rau củ thanh mát kèm theo", "Bữa trưa / tối", "Luộc hoặc trộn salad dầu ô liu giữ trọn vị ngọt tự nhiên.")
            },
            chosen
        );
    }

    private async Task<List<BranchProductStockDto>> GetBranchInStockCatalogAsync(int branchId, DateTime now)
    {
        var products = await _context.Products
            .Include(p => p.Category)
            .Where(p => p.IsActive)
            .ToListAsync();

        var branchProducts = await _context.BranchProducts
            .Where(bp => bp.BranchId == branchId)
            .ToDictionaryAsync(bp => bp.ProductId);

        var stockByProduct = await _context.InventoryBatches
            .Where(b => b.BranchId == branchId && b.QuantityRemaining > 0 && b.ExpiryDate > now)
            .GroupBy(b => b.ProductId)
            .Select(g => new
            {
                ProductId = g.Key,
                TotalStock = g.Sum(x => x.QuantityRemaining),
                NearestExpiry = g.Min(x => x.ExpiryDate)
            })
            .ToDictionaryAsync(x => x.ProductId);

        var list = new List<BranchProductStockDto>();
        foreach (var p in products)
        {
            branchProducts.TryGetValue(p.Id, out var bp);
            if (bp != null && !bp.IsAvailable) continue;
            if (!stockByProduct.TryGetValue(p.Id, out var st) || st.TotalStock <= 0) continue;

            list.Add(new BranchProductStockDto(
                p.Id, p.Barcode, p.Name, p.CategoryId, p.Category.Name, p.Unit,
                bp?.BranchPrice ?? p.BasePrice, p.BasePrice, p.ImageUrl, p.Description, p.NutritionTags,
                true, st.TotalStock, st.NearestExpiry, (st.NearestExpiry - now).TotalDays <= 7
            ));
        }

        return list;
    }
}
