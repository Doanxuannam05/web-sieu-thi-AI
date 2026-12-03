using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.API.DTOs;
using Supermarket.API.Services;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AiController : ControllerBase
{
    private readonly IAiIntegrationService _aiService;

    public AiController(IAiIntegrationService aiService)
    {
        _aiService = aiService;
    }

    private int? GetEffectiveBranchId(int? requestedBranchId)
    {
        if (User.IsInRole("Admin")) return requestedBranchId;
        var userBranch = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : (int?)null;
        return userBranch ?? throw new UnauthorizedAccessException("Tài khoản chưa được gán chi nhánh.");
    }

    [HttpPost("recommend")]
    public async Task<ActionResult<AiRecommendResponse>> Recommend([FromBody] AiRecommendRequest request)
    {
        return Ok(await _aiService.GetRecommendationsAsync(request));
    }

    [HttpPost("meal-plan")]
    public async Task<ActionResult<AiMealPlanResponse>> MealPlan([FromBody] AiMealPlanRequest request)
    {
        return Ok(await _aiService.GenerateMealPlanAsync(request));
    }

    // Agent 1: Customer Shopping Agent (works for both guest & authenticated customer)
    [HttpPost("agents/shopping")]
    public async Task<ActionResult<ShoppingAgentResponse>> RunShoppingAgent([FromBody] ShoppingAgentRequest request)
    {
        var authPhone = User.FindFirstValue(ClaimTypes.MobilePhone);
        return Ok(await _aiService.RunShoppingAgentAsync(request, authPhone));
    }

    // Agent 2: FEFO Operations Agent (Human-in-the-Loop Analysis)
    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("agents/fefo-ops")]
    public async Task<ActionResult<FefoOpsAgentResponse>> RunFefoOpsAgent([FromBody] FefoOpsAgentRequest request)
    {
        var effectiveBranchId = GetEffectiveBranchId(request.BranchId);
        return Ok(await _aiService.RunFefoOpsAgentAsync(effectiveBranchId, request.NearExpiryDays));
    }

    // Agent 2 Execution Endpoint: Executes approved Voucher creation or Inter-branch Transfer
    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("agents/fefo-ops/execute")]
    public async Task<ActionResult<ExecuteFefoActionResponse>> ExecuteFefoAction([FromBody] ExecuteFefoActionRequest request)
    {
        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        var userBranchId = int.TryParse(User.FindFirstValue("branch_id"), out var b) ? b : (int?)null;
        return Ok(await _aiService.ExecuteFefoActionAsync(request, userId, role, userBranchId));
    }

    // Agent 3: BI Analytics Copilot
    [Authorize(Roles = "Admin,StoreManager")]
    [HttpPost("agents/bi-copilot")]
    public async Task<ActionResult<BiCopilotResponse>> RunBiCopilot([FromBody] BiCopilotRequest request)
    {
        var effectiveBranchId = GetEffectiveBranchId(request.BranchId);
        return Ok(await _aiService.RunBiCopilotAsync(request, effectiveBranchId));
    }
}
