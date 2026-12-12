using System.Globalization;
using System.Net.Http.Json;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;
using Supermarket.API.Hubs;

namespace Supermarket.API.Services;

public interface IAiIntegrationService
{
    Task<AiRecommendResponse> GetRecommendationsAsync(AiRecommendRequest request);
    Task<AiMealPlanResponse> GenerateMealPlanAsync(AiMealPlanRequest request);
    Task<ShoppingAgentResponse> RunShoppingAgentAsync(ShoppingAgentRequest request, string? authenticatedPhone);
    Task<FefoOpsAgentResponse> RunFefoOpsAgentAsync(int? branchId, int nearExpiryDays);
    Task<ExecuteFefoActionResponse> ExecuteFefoActionAsync(ExecuteFefoActionRequest request, int performedByUserId, string role, int? userBranchId);
    Task<BiCopilotResponse> RunBiCopilotAsync(BiCopilotRequest request, int? effectiveBranchId);
}

public class AiIntegrationService : IAiIntegrationService
{
    private readonly AppDbContext _context;
    private readonly HttpClient _httpClient;
    private readonly IInventoryService _inventoryService;
    private readonly IReportService _reportService;
    private readonly IHubContext<RealtimeHub> _hubContext;
    private readonly ILogger<AiIntegrationService> _logger;

    public AiIntegrationService(
        AppDbContext context,
        HttpClient httpClient,
        IInventoryService inventoryService,
        IReportService reportService,
        IHubContext<RealtimeHub> hubContext,
        ILogger<AiIntegrationService> logger)
    {
        _context = context;
        _httpClient = httpClient;
        _inventoryService = inventoryService;
        _reportService = reportService;
        _hubContext = hubContext;
        _logger = logger;
    }

    public async Task<AiRecommendResponse> GetRecommendationsAsync(AiRecommendRequest request)
    {
        var now = DateTime.UtcNow;
        var inStockProducts = await GetBranchInStockCatalogAsync(request.BranchId, now);

        // Fetch recent order baskets for Apriori training/inference
        var historicalBaskets = await _context.Orders
            .AsNoTracking()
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
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(4));
            var resp = await _httpClient.PostAsJsonAsync("/recommend", payload, cts.Token);
            if (resp.IsSuccessStatusCode)
            {
                var aiResult = await resp.Content.ReadFromJsonAsync<AiRecommendResponse>(cancellationToken: cts.Token);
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
            .AsNoTracking()
            .Include(p => p.Category)
            .Where(p => p.IsActive)
            .ToListAsync();

        var branchProducts = await _context.BranchProducts
            .AsNoTracking()
            .Where(bp => bp.BranchId == branchId)
            .ToDictionaryAsync(bp => bp.ProductId);

        var stockByProduct = await _context.InventoryBatches
            .AsNoTracking()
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

    public async Task<ShoppingAgentResponse> RunShoppingAgentAsync(ShoppingAgentRequest request, string? authenticatedPhone)
    {
        var now = DateTime.UtcNow;
        var branch = await _context.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == request.BranchId);
        var branchName = branch?.Name ?? $"Chi nhánh #{request.BranchId}";
        var inStockProducts = await GetBranchInStockCatalogAsync(request.BranchId, now);

        var activeVouchers = await _context.Vouchers
            .AsNoTracking()
            .Where(v => v.IsActive
                        && v.StartDate <= now
                        && v.EndDate >= now
                        && v.UsedCount < v.UsageLimit
                        && (v.BranchId == null || v.BranchId == request.BranchId))
            .OrderByDescending(v => v.DiscountValue)
            .ToListAsync();

        var normalizedPhone = PhoneNormalizer.Normalize(authenticatedPhone ?? request.CustomerPhone);
        CustomerLoyalty? loyalty = null;
        if (!string.IsNullOrEmpty(normalizedPhone))
        {
            loyalty = await _context.CustomerLoyalties
                .AsNoTracking()
                .FirstOrDefaultAsync(cl => cl.PhoneNumber == normalizedPhone);
        }

        var historicalBaskets = await _context.Orders
            .Where(o => o.Status != OrderStatus.Cancelled)
            .OrderByDescending(o => o.CreatedAt)
            .Take(200)
            .Select(o => o.Items.Select(i => i.ProductId).Distinct().ToList())
            .ToListAsync();

        var payload = new
        {
            branch_id = request.BranchId,
            branch_name = branchName,
            messages = request.Messages.Select(m => new { role = m.Role, content = m.Content }).ToList(),
            current_cart_product_ids = request.CurrentCartProductIds ?? new List<int>(),
            available_products = inStockProducts.Select(p => new
            {
                product_id = p.ProductId,
                name = p.Name,
                category = p.CategoryName,
                price = p.EffectivePrice,
                unit = p.Unit,
                stock = p.TotalStock,
                tags = p.NutritionTags ?? "",
                is_near_expiry = p.HasNearExpiryBatch
            }).ToList(),
            active_vouchers = activeVouchers.Select(v => new
            {
                code = v.Code,
                name = v.Name,
                voucher_type = v.VoucherType.ToString(),
                discount_type = v.DiscountType.ToString(),
                discount_value = v.DiscountValue,
                min_order_amount = v.MinOrderAmount,
                max_discount_amount = v.MaxDiscountAmount,
                target_product_id = v.TargetProductId
            }).ToList(),
            customer_loyalty = loyalty == null ? null : new
            {
                phone_number = loyalty.PhoneNumber,
                customer_name = loyalty.CustomerName,
                points_balance = loyalty.PointsBalance,
                tier = loyalty.Tier,
                total_spent = loyalty.TotalSpent
            },
            historical_baskets = historicalBaskets
        };

        try
        {
            var resp = await _httpClient.PostAsJsonAsync("/agents/shopping", payload);
            if (resp.IsSuccessStatusCode)
            {
                var aiResult = await resp.Content.ReadFromJsonAsync<ShoppingAgentResponse>();
                if (aiResult != null) return aiResult;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI Service unreachable for /agents/shopping, using local fallback.");
        }

        // Local deterministic fallback grounded in live branch stock & user budget
        var lastUserMsg = request.Messages
            .LastOrDefault(m => string.Equals(m.Role, "user", StringComparison.OrdinalIgnoreCase))
            ?.Content ?? string.Empty;
        var budget = TryExtractBudgetVnd(lastUserMsg);
        var normalizedQuery = RemoveVietnameseDiacritics(lastUserMsg);
        bool nearExpiryOnly = normalizedQuery.Contains("can date", StringComparison.Ordinal)
                              || normalizedQuery.Contains("xa kho", StringComparison.Ordinal)
                              || normalizedQuery.Contains("het han", StringComparison.Ordinal);

        var candidates = inStockProducts.AsEnumerable();
        if (nearExpiryOnly)
            candidates = candidates.Where(p => p.HasNearExpiryBatch);

        var tokens = normalizedQuery
            .Split(new[] { ' ', ',', ';', '.', '/', '?' }, StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 2)
            .ToArray();

        var ordered = candidates
            .Select(p =>
            {
                var hay = RemoveVietnameseDiacritics($"{p.Name} {p.CategoryName} {p.NutritionTags}");
                int hits = tokens.Count(tok => hay.Contains(tok, StringComparison.Ordinal));
                return new { Product = p, Hits = hits };
            })
            .Where(x => !budget.HasValue || x.Product.EffectivePrice <= budget.Value)
            .OrderByDescending(x => x.Hits)
            .ThenByDescending(x => x.Product.HasNearExpiryBatch)
            .ThenBy(x => x.Product.EffectivePrice)
            .Select(x => x.Product)
            .ToList();

        if (ordered.Count == 0)
        {
            ordered = inStockProducts
                .OrderBy(p => p.EffectivePrice)
                .Take(3)
                .ToList();
        }

        var picked = new List<BranchProductStockDto>();
        decimal running = 0m;
        foreach (var p in ordered)
        {
            if (picked.Count >= 4) break;
            if (!budget.HasValue || running + p.EffectivePrice <= budget.Value || picked.Count == 0)
            {
                picked.Add(p);
                running += p.EffectivePrice;
            }
        }

        var ingredients = picked.Select(p => new AiMealIngredientDto(
            p.ProductId, p.Name, 1, p.Unit, p.EffectivePrice, p.EffectivePrice, p.TotalStock
        )).ToList();
        decimal estTotal = ingredients.Sum(i => i.LineTotal);
        var pickedIds = ingredients.Select(i => i.ProductId).ToHashSet();

        Voucher? bestVoucher = null;
        decimal bestVoucherDiscount = 0m;
        foreach (var v in activeVouchers)
        {
            if (estTotal < v.MinOrderAmount) continue;
            if (v.TargetProductId.HasValue && !pickedIds.Contains(v.TargetProductId.Value)) continue;
            decimal d = v.DiscountType == DiscountType.Percentage
                ? Math.Round(estTotal * v.DiscountValue / 100m, 0)
                : v.DiscountValue;
            if (v.MaxDiscountAmount.HasValue && d > v.MaxDiscountAmount.Value)
                d = v.MaxDiscountAmount.Value;
            d = Math.Min(d, estTotal);
            if (d > bestVoucherDiscount)
            {
                bestVoucherDiscount = d;
                bestVoucher = v;
            }
        }

        string replyText = ingredients.Count > 0
            ? $"Tại {branchName}, gợi ý cho bạn {ingredients.Count} sản phẩm phù hợp"
              + (budget.HasValue ? $" trong ngân sách {budget.Value:N0}đ" : "")
              + (bestVoucher != null ? $" kèm mã {bestVoucher.Code} (giảm {bestVoucherDiscount:N0}đ)." : ".")
            : $"Hiện chưa có sản phẩm phù hợp mức ngân sách tại {branchName}.";

        return new ShoppingAgentResponse(
            replyText,
            "local-shopping-fallback",
            new List<AgentToolTraceDto>
            {
                new("search_branch_inventory", $"Quét {inStockProducts.Count} sản phẩm tại {branchName}", ordered.Count),
                new("find_best_vouchers", $"Kiểm tra {activeVouchers.Count} mã giảm giá", activeVouchers.Count)
            },
            ingredients.Count > 0
                ? new ShoppingCartProposalDto(
                    ingredients,
                    bestVoucher?.Code,
                    bestVoucher?.Name,
                    estTotal,
                    bestVoucherDiscount,
                    0,
                    budget.HasValue ? $"Combo theo ngân sách {budget.Value:N0}đ tại {branchName}" : $"Combo gợi ý tại {branchName}")
                : null
        );
    }

    private static string RemoveVietnameseDiacritics(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return string.Empty;
        var replaced = text.Replace('đ', 'd').Replace('Đ', 'D').Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(replaced.Length);
        foreach (var ch in replaced)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.ToLowerInvariant(ch));
        }
        return sb.ToString();
    }

    private static decimal? TryExtractBudgetVnd(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        var norm = RemoveVietnameseDiacritics(text);
        var match = Regex.Match(norm, @"(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|d|vnd)\b");
        if (match.Success && decimal.TryParse(match.Groups[1].Value.Replace(',', '.'), NumberStyles.Any, CultureInfo.InvariantCulture, out var val))
        {
            var unit = match.Groups[2].Value;
            if (unit is "k" or "nghin" or "ngan") return val * 1000m;
            if (unit is "tr" or "trieu") return val * 1_000_000m;
            return val < 1000m ? val * 1000m : val;
        }
        var plain = Regex.Match(norm, @"\b(\d{5,7})\b");
        if (plain.Success && decimal.TryParse(plain.Groups[1].Value, out var raw))
            return raw;
        return null;
    }

    public async Task<FefoOpsAgentResponse> RunFefoOpsAgentAsync(int? branchId, int nearExpiryDays)
    {
        var now = DateTime.UtcNow;
        var days = Math.Clamp(nearExpiryDays, 3, 60);
        var cutoff = now.AddDays(days);

        var scopeLabel = "Toàn chuỗi WinMart Đà Nẵng";
        if (branchId.HasValue)
        {
            var b = await _context.Branches.AsNoTracking().FirstOrDefaultAsync(x => x.Id == branchId.Value);
            scopeLabel = b?.Name ?? $"Chi nhánh #{branchId.Value}";
        }

        var batchesQuery = _context.InventoryBatches
            .AsNoTracking()
            .Include(b => b.Branch)
            .Include(b => b.Product)
            .Where(b => b.QuantityRemaining > 0 && b.ExpiryDate > now && b.ExpiryDate <= cutoff);

        if (branchId.HasValue)
            batchesQuery = batchesQuery.Where(b => b.BranchId == branchId.Value);

        var nearExpiryBatches = await batchesQuery
            .OrderBy(b => b.ExpiryDate)
            .ToListAsync();

        var branchPrices = await _context.BranchProducts
            .AsNoTracking()
            .ToDictionaryAsync(bp => (bp.BranchId, bp.ProductId), bp => bp.BranchPrice);

        var since14d = now.AddDays(-14);
        var salesVelocity = await _context.OrderItems
            .AsNoTracking()
            .Where(oi => oi.Order.Status != OrderStatus.Cancelled && oi.Order.CreatedAt >= since14d)
            .GroupBy(oi => new { oi.Order.BranchId, oi.ProductId })
            .Select(g => new
            {
                branch_id = g.Key.BranchId,
                product_id = g.Key.ProductId,
                units_sold_14d = g.Sum(x => x.Quantity),
                daily_velocity = (double)g.Sum(x => x.Quantity) / 14.0
            })
            .ToListAsync();

        var involvedProductIds = nearExpiryBatches.Select(b => b.ProductId).Distinct().ToList();
        var activeBranches = await _context.Branches.AsNoTracking().Where(b => b.IsActive).ToListAsync();
        var stockMatrixRaw = await _context.InventoryBatches
            .AsNoTracking()
            .Where(b => b.QuantityRemaining > 0 && b.ExpiryDate > now && involvedProductIds.Contains(b.ProductId))
            .GroupBy(b => new { b.BranchId, b.ProductId })
            .Select(g => new
            {
                g.Key.BranchId,
                g.Key.ProductId,
                TotalStock = g.Sum(x => x.QuantityRemaining)
            })
            .ToListAsync();

        var stockLookup = stockMatrixRaw.ToDictionary(x => (x.BranchId, x.ProductId), x => x.TotalStock);
        var crossBranchStock = new List<object>();
        foreach (var pid in involvedProductIds)
        {
            foreach (var br in activeBranches)
            {
                crossBranchStock.Add(new
                {
                    branch_id = br.Id,
                    branch_name = br.Name,
                    product_id = pid,
                    total_stock = stockLookup.GetValueOrDefault((br.Id, pid), 0)
                });
            }
        }

        var existingVouchers = await _context.Vouchers
            .AsNoTracking()
            .Where(v => v.IsActive && v.EndDate >= now && v.VoucherType == VoucherType.NearExpiryClearance)
            .Select(v => new
            {
                code = v.Code,
                branch_id = v.BranchId,
                target_product_id = v.TargetProductId
            })
            .ToListAsync();

        var batchPayload = nearExpiryBatches.Select(b =>
        {
            var customPrice = branchPrices.GetValueOrDefault((b.BranchId, b.ProductId), null);
            var sellingPrice = customPrice ?? b.Product.BasePrice;
            var daysLeft = Math.Max(1, (int)Math.Ceiling((b.ExpiryDate - now).TotalDays));
            return new
            {
                batch_id = b.Id,
                batch_code = b.BatchCode,
                branch_id = b.BranchId,
                branch_name = b.Branch.Name,
                product_id = b.ProductId,
                product_name = b.Product.Name,
                quantity_remaining = b.QuantityRemaining,
                days_left = daysLeft,
                import_price = b.ImportPrice,
                selling_price = sellingPrice
            };
        }).ToList();

        var payload = new
        {
            scope_label = scopeLabel,
            near_expiry_days = days,
            near_expiry_batches = batchPayload,
            sales_velocity = salesVelocity,
            cross_branch_stock = crossBranchStock,
            existing_vouchers = existingVouchers
        };

        try
        {
            var resp = await _httpClient.PostAsJsonAsync("/agents/fefo-ops", payload);
            if (resp.IsSuccessStatusCode)
            {
                var aiResult = await resp.Content.ReadFromJsonAsync<FefoOpsAgentResponse>();
                if (aiResult != null) return aiResult;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI Service unreachable for /agents/fefo-ops, falling back locally.");
        }

        var localProposals = nearExpiryBatches.Take(5).Select(b =>
        {
            var customPrice = branchPrices.GetValueOrDefault((b.BranchId, b.ProductId), null);
            var sellingPrice = customPrice ?? b.Product.BasePrice;
            var daysLeft = Math.Max(1, (int)Math.Ceiling((b.ExpiryDate - now).TotalDays));
            var pct = daysLeft <= 3 ? 30m : 20m;
            var code = $"FEFO{b.BranchId}P{b.ProductId}D{now:ddMM}";
            return new FefoActionProposalDto(
                $"VCH-{b.Id}", "CreateClearanceVoucher", daysLeft <= 3 ? "High" : "Medium",
                $"Tạo mã xả kho {code} (-{pct:0}%) cho {b.Product.Name}",
                $"Lô {b.BatchCode} còn {b.QuantityRemaining} đơn vị, hết hạn sau {daysLeft} ngày.",
                b.QuantityRemaining * sellingPrice * (1m - pct / 100m),
                b.BranchId, b.Branch.Name, b.ProductId, b.Product.Name, b.Id, b.BatchCode,
                daysLeft, b.QuantityRemaining, code, $"Xả kho FEFO {b.Product.Name} (-{pct:0}%)",
                pct, 0m, Math.Max(10, b.QuantityRemaining), Math.Min(daysLeft, 7),
                null, null, null
            );
        }).ToList();

        return new FefoOpsAgentResponse(
            $"Tìm thấy {nearExpiryBatches.Count} lô cận date trong {days} ngày tới tại {scopeLabel}.",
            "local-fefo-fallback",
            new List<AgentToolTraceDto>
            {
                new("scan_near_expiry_batches", $"Quét {nearExpiryBatches.Count} lô cận date", nearExpiryBatches.Count)
            },
            localProposals
        );
    }

    public async Task<ExecuteFefoActionResponse> ExecuteFefoActionAsync(
        ExecuteFefoActionRequest request,
        int performedByUserId,
        string role,
        int? userBranchId)
    {
        if (string.Equals(request.ActionType, "CreateClearanceVoucher", StringComparison.OrdinalIgnoreCase))
        {
            int? effectiveBranchId = role == "StoreManager" ? userBranchId : request.BranchId;
            if (role == "StoreManager")
            {
                if (!userBranchId.HasValue)
                    throw new UnauthorizedAccessException("Tài khoản chưa được gán chi nhánh.");
                if (request.BranchId.HasValue && request.BranchId.Value != userBranchId.Value)
                    throw new UnauthorizedAccessException("Quản lý chi nhánh chỉ được tạo mã khuyến mãi cho chi nhánh của mình.");
            }

            var baseCode = string.IsNullOrWhiteSpace(request.VoucherCode)
                ? $"FEFO{effectiveBranchId ?? 0}{DateTime.UtcNow:ddHHmm}"
                : request.VoucherCode.Trim().ToUpperInvariant();

            var finalCode = baseCode;
            if (await _context.Vouchers.AnyAsync(v => v.Code == finalCode))
                finalCode = $"{baseCode}-{DateTime.UtcNow:HHmm}";

            var discountPct = Math.Clamp(request.DiscountPercent ?? 20m, 5m, 60m);
            var validDays = Math.Clamp(request.ValidDays ?? 5, 1, 30);
            var usageLimit = Math.Max(5, request.UsageLimit ?? 30);

            var voucher = new Voucher
            {
                Code = finalCode,
                Name = string.IsNullOrWhiteSpace(request.VoucherName)
                    ? $"Xả kho FEFO (-{discountPct:0}%)"
                    : request.VoucherName.Trim(),
                BranchId = effectiveBranchId,
                VoucherType = VoucherType.NearExpiryClearance,
                DiscountType = DiscountType.Percentage,
                DiscountValue = discountPct,
                MinOrderAmount = Math.Max(0m, request.MinOrderAmount ?? 0m),
                MaxDiscountAmount = 100_000m,
                TargetProductId = request.ProductId,
                StartDate = DateTime.UtcNow.AddMinutes(-1),
                EndDate = DateTime.UtcNow.AddDays(validDays),
                UsageLimit = usageLimit,
                IsActive = true
            };

            _context.Vouchers.Add(voucher);
            await _context.SaveChangesAsync();

            return new ExecuteFefoActionResponse(
                true,
                "CreateClearanceVoucher",
                finalCode,
                $"Đã phát hành mã xả kho {finalCode} (giảm {discountPct:0}%, hiệu lực {validDays} ngày)."
            );
        }

        if (string.Equals(request.ActionType, "TransferBatch", StringComparison.OrdinalIgnoreCase))
        {
            if (!request.BatchId.HasValue || !request.TargetBranchId.HasValue || !request.TransferQuantity.HasValue || request.TransferQuantity.Value <= 0)
                throw new ArgumentException("Thiếu thông tin lô hàng, chi nhánh nhận hoặc số lượng điều chuyển.");

            var batch = await _context.InventoryBatches
                .AsNoTracking()
                .FirstOrDefaultAsync(b => b.Id == request.BatchId.Value)
                ?? throw new KeyNotFoundException("Không tìm thấy lô hàng cần điều chuyển.");

            if (role == "StoreManager" && (!userBranchId.HasValue || batch.BranchId != userBranchId.Value))
                throw new UnauthorizedAccessException("Quản lý chi nhánh chỉ được điều chuyển lô hàng thuộc chi nhánh của mình.");

            var transferDto = await _inventoryService.DisposeOrTransferBatchAsync(
                new DisposeOrTransferBatchRequest(
                    batch.Id,
                    request.TransferQuantity.Value,
                    InventoryTransactionType.TransferOut,
                    request.TargetBranchId.Value,
                    request.Note ?? "Điều chuyển tự động theo đề xuất FEFO Ops Agent"
                ),
                performedByUserId
            );

            await _hubContext.Clients.Group($"branch:{batch.BranchId}")
                .SendAsync("StockUpdated", new { branchId = batch.BranchId, productId = batch.ProductId });
            await _hubContext.Clients.Group($"branch:{request.TargetBranchId.Value}")
                .SendAsync("StockUpdated", new { branchId = request.TargetBranchId.Value, productId = batch.ProductId });
            await _hubContext.Clients.Group("admin")
                .SendAsync("StockUpdated", new { branchId = batch.BranchId, productId = batch.ProductId });

            return new ExecuteFefoActionResponse(
                true,
                "TransferBatch",
                transferDto.BatchCode,
                $"Đã điều chuyển {request.TransferQuantity.Value} sản phẩm từ lô {transferDto.BatchCode} sang chi nhánh #{request.TargetBranchId.Value}."
            );
        }

        throw new ArgumentException($"Hành động '{request.ActionType}' không được hỗ trợ.");
    }

    public async Task<BiCopilotResponse> RunBiCopilotAsync(BiCopilotRequest request, int? effectiveBranchId)
    {
        var now = DateTime.UtcNow;
        var summary = await _reportService.GetDashboardSummaryAsync(effectiveBranchId, null, null);

        var scopeLabel = "Toàn chuỗi WinMart Đà Nẵng";
        if (effectiveBranchId.HasValue)
        {
            var b = await _context.Branches.AsNoTracking().FirstOrDefaultAsync(x => x.Id == effectiveBranchId.Value);
            scopeLabel = b?.Name ?? $"Chi nhánh #{effectiveBranchId.Value}";
        }

        var activeBatches = _context.InventoryBatches
            .AsNoTracking()
            .Include(b => b.Branch)
            .Include(b => b.Product)
            .Where(b => b.QuantityRemaining > 0 && b.ExpiryDate > now);

        if (effectiveBranchId.HasValue)
            activeBatches = activeBatches.Where(b => b.BranchId == effectiveBranchId.Value);

        var lowStockItems = await activeBatches
            .GroupBy(b => new { b.BranchId, BranchName = b.Branch.Name, b.ProductId, ProductName = b.Product.Name })
            .Select(g => new
            {
                branchId = g.Key.BranchId,
                branchName = g.Key.BranchName,
                productId = g.Key.ProductId,
                productName = g.Key.ProductName,
                totalStock = g.Sum(x => x.QuantityRemaining)
            })
            .Where(x => x.totalStock < 15)
            .OrderBy(x => x.totalStock)
            .Take(10)
            .ToListAsync();

        var cutoff = now.AddDays(7);
        var nearExpiryRaw = await activeBatches
            .Where(b => b.ExpiryDate <= cutoff)
            .OrderBy(b => b.ExpiryDate)
            .Take(10)
            .ToListAsync();

        var nearExpiryItems = nearExpiryRaw.Select(b => new
        {
            branchId = b.BranchId,
            branchName = b.Branch.Name,
            productId = b.ProductId,
            productName = b.Product.Name,
            batchCode = b.BatchCode,
            quantityRemaining = b.QuantityRemaining,
            daysLeft = Math.Max(1, (int)Math.Ceiling((b.ExpiryDate - now).TotalDays))
        }).ToList();

        var basketsQuery = _context.Orders
            .AsNoTracking()
            .Where(o => o.Status != OrderStatus.Cancelled);
        if (effectiveBranchId.HasValue)
            basketsQuery = basketsQuery.Where(o => o.BranchId == effectiveBranchId.Value);

        var historicalBaskets = await basketsQuery
            .OrderByDescending(o => o.CreatedAt)
            .Take(200)
            .Select(o => o.Items.Select(i => i.ProductId).Distinct().ToList())
            .ToListAsync();

        var productNameMap = await _context.Products
            .AsNoTracking()
            .ToDictionaryAsync(p => p.Id.ToString(), p => p.Name);

        var payload = new
        {
            scope_label = scopeLabel,
            messages = request.Messages.Select(m => new { role = m.Role, content = m.Content }).ToList(),
            dashboard_summary = summary,
            low_stock_items = lowStockItems,
            near_expiry_items = nearExpiryItems,
            historical_baskets = historicalBaskets,
            product_name_map = productNameMap
        };

        try
        {
            var resp = await _httpClient.PostAsJsonAsync("/agents/bi-copilot", payload);
            if (resp.IsSuccessStatusCode)
            {
                var aiResult = await resp.Content.ReadFromJsonAsync<BiCopilotResponse>();
                if (aiResult != null) return aiResult;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI Service unreachable for /agents/bi-copilot, falling back locally.");
        }

        var margin = summary.TotalRevenue > 0 ? Math.Round(summary.EstimatedProfit / summary.TotalRevenue * 100m, 1) : 0m;
        return new BiCopilotResponse(
            $"Báo cáo nhanh ({scopeLabel}): Doanh thu đạt {summary.TotalRevenue:N0}đ, lợi nhuận ước tính {summary.EstimatedProfit:N0}đ ({margin}%) trên {summary.TotalOrders} đơn ({summary.PosOrders} POS / {summary.OnlineOrders} Online).",
            "local-bi-fallback",
            new List<AgentToolTraceDto>
            {
                new("query_branch_performance", $"Tổng hợp KPI {summary.BranchRevenues.Count} chi nhánh", summary.BranchRevenues.Count),
                new("query_inventory_risks", $"Kiểm tra {summary.NearExpiryBatchCount} lô cận date", summary.NearExpiryBatchCount)
            },
            new List<BiHighlightDto>
            {
                new("Tổng doanh thu", $"{summary.TotalRevenue:N0} đ"),
                new("Lợi nhuận ước tính", $"{summary.EstimatedProfit:N0} đ ({margin}%)"),
                new("Đơn POS / Online", $"{summary.PosOrders} / {summary.OnlineOrders} đơn"),
                new("Cảnh báo kho", $"{summary.NearExpiryBatchCount} cận date · {summary.LowStockProductCount} sắp hết")
            },
            new List<AprioriRuleDto>()
        );
    }
}
