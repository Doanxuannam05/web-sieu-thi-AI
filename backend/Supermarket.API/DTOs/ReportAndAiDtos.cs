namespace Supermarket.API.DTOs;

public record BranchRevenueDto(
    int BranchId,
    string BranchCode,
    string BranchName,
    int TotalOrders,
    int PosOrders,
    int OnlineOrders,
    decimal Revenue,
    decimal EstimatedProfit
);

public record TopProductDto(
    int ProductId,
    string Barcode,
    string ProductName,
    int TotalQuantitySold,
    decimal TotalRevenue
);

public record DashboardSummaryDto(
    decimal TotalRevenue,
    decimal EstimatedProfit,
    int TotalOrders,
    int PosOrders,
    int OnlineOrders,
    int NearExpiryBatchCount,
    int LowStockProductCount,
    List<BranchRevenueDto> BranchRevenues,
    List<TopProductDto> TopProducts
);

public record AiRecommendRequest(
    int BranchId,
    List<int> CartProductIds,
    string? PreferenceTags,
    int TopK = 5
);

public record AiRecommendedItemDto(
    int ProductId,
    string Name,
    decimal Price,
    string Unit,
    int StockAvailable,
    string Reason,
    double Score
);

public record AiRecommendResponse(
    string Strategy,
    List<AiRecommendedItemDto> Recommendations
);

public record AiMealPlanRequest(
    int BranchId,
    decimal Budget,
    int Servings,
    string DietGoal,
    string? ExtraPrompt
);

public record AiMealIngredientDto(
    int ProductId,
    string ProductName,
    int Quantity,
    string Unit,
    decimal UnitPrice,
    decimal LineTotal,
    int StockAvailable
);

public record AiMealDishDto(
    string DishName,
    string MealTime,
    string BriefRecipe
);

public record AiMealPlanResponse(
    string Summary,
    decimal EstimatedCost,
    decimal Budget,
    string ModelUsed,
    List<AiMealDishDto> Dishes,
    List<AiMealIngredientDto> Ingredients
);
