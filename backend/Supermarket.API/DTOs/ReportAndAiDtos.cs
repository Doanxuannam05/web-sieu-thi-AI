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

// ================= AI AGENTS DTOs =================

public record AgentChatMessageDto(
    string Role,
    string Content
);

public record AgentToolTraceDto(
    string Tool,
    string Summary,
    int ResultCount
);

public record ShoppingAgentRequest(
    int BranchId,
    List<AgentChatMessageDto> Messages,
    List<int>? CurrentCartProductIds = null,
    string? CustomerPhone = null
);

public record ShoppingCartProposalDto(
    List<AiMealIngredientDto> Items,
    string? VoucherCode,
    string? VoucherName,
    decimal EstimatedTotal,
    decimal EstimatedDiscount,
    int RecommendedPointsToRedeem,
    string Note
);

public record ShoppingAgentResponse(
    string Reply,
    string ModelUsed,
    List<AgentToolTraceDto> ToolTraces,
    ShoppingCartProposalDto? CartProposal
);

public record FefoOpsAgentRequest(
    int? BranchId = null,
    int NearExpiryDays = 14
);

public record FefoActionProposalDto(
    string Id,
    string ActionType,
    string Priority,
    string Title,
    string Reason,
    decimal EstimatedSavedRevenue,
    int BranchId,
    string BranchName,
    int ProductId,
    string ProductName,
    int? BatchId,
    string? BatchCode,
    int DaysLeft,
    int QuantityRemaining,
    string? SuggestedVoucherCode,
    string? VoucherName,
    decimal? DiscountPercent,
    decimal? MinOrderAmount,
    int? UsageLimit,
    int? ValidDays,
    int? TargetBranchId,
    string? TargetBranchName,
    int? TransferQuantity
);

public record FefoOpsAgentResponse(
    string Summary,
    string ModelUsed,
    List<AgentToolTraceDto> ToolTraces,
    List<FefoActionProposalDto> Proposals
);

public record ExecuteFefoActionRequest(
    string ActionType,
    int? BranchId,
    int? ProductId,
    string? VoucherCode,
    string? VoucherName,
    decimal? DiscountPercent,
    decimal? MinOrderAmount,
    int? UsageLimit,
    int? ValidDays,
    int? BatchId,
    int? TargetBranchId,
    int? TransferQuantity,
    string? Note
);

public record ExecuteFefoActionResponse(
    bool Success,
    string ActionType,
    string ReferenceCode,
    string Message
);

public record BiCopilotRequest(
    int? BranchId,
    List<AgentChatMessageDto> Messages
);

public record BiHighlightDto(
    string Label,
    string Value
);

public record AprioriRuleDto(
    List<string> Antecedents,
    List<string> Consequents,
    double Support,
    double Confidence,
    double Lift
);

public record BiCopilotResponse(
    string Reply,
    string ModelUsed,
    List<AgentToolTraceDto> ToolTraces,
    List<BiHighlightDto> Highlights,
    List<AprioriRuleDto> AprioriRules
);
