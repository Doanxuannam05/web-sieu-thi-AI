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
}
