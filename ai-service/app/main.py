from typing import Any, Dict, List, Optional
from fastapi import FastAPI
from pydantic import BaseModel, Field
from dotenv import load_dotenv

from app.apriori_engine import recommend_products
from app.llm_planner import generate_meal_plan
from app.agents import run_shopping_agent, run_fefo_ops_agent, run_bi_copilot_agent

load_dotenv()

app = FastAPI(
    title="Supermarket O2O AI Microservice",
    description="Apriori Market Basket Analysis, Cold-Start Personalization, Gemini Meal Planner & 3 Tool-Calling AI Agents",
    version="2.0.0",
)


class AvailableProduct(BaseModel):
    product_id: int
    name: str
    category: Optional[str] = ""
    price: float
    unit: str
    stock: int
    tags: Optional[str] = ""
    is_near_expiry: Optional[bool] = False


class ChatMessageInput(BaseModel):
    role: str
    content: str


class VoucherInput(BaseModel):
    code: str
    name: str
    voucher_type: Optional[str] = "General"
    discount_type: str
    discount_value: float
    min_order_amount: float = 0
    max_discount_amount: Optional[float] = None
    target_product_id: Optional[int] = None


class LoyaltyInput(BaseModel):
    phone_number: Optional[str] = None
    customer_name: Optional[str] = None
    points_balance: int = 0
    tier: str = "Bronze"
    total_spent: float = 0


class RecommendRequest(BaseModel):
    branch_id: int
    cart_product_ids: List[int] = Field(default_factory=list)
    preference_tags: Optional[str] = ""
    top_k: int = 5
    historical_baskets: List[List[int]] = Field(default_factory=list)
    available_products: List[AvailableProduct] = Field(default_factory=list)


class MealPlanRequest(BaseModel):
    branch_id: int
    budget: float
    servings: int = 2
    diet_goal: str = "Eat Clean"
    extra_prompt: Optional[str] = ""
    available_products: List[AvailableProduct] = Field(default_factory=list)


class ShoppingAgentPayload(BaseModel):
    branch_id: int
    branch_name: str = "WinMart"
    messages: List[ChatMessageInput] = Field(default_factory=list)
    current_cart_product_ids: List[int] = Field(default_factory=list)
    available_products: List[AvailableProduct] = Field(default_factory=list)
    active_vouchers: List[VoucherInput] = Field(default_factory=list)
    customer_loyalty: Optional[LoyaltyInput] = None
    historical_baskets: List[List[int]] = Field(default_factory=list)


class FefoOpsAgentPayload(BaseModel):
    scope_label: str = "Toàn chuỗi WinMart Đà Nẵng"
    near_expiry_days: int = 14
    near_expiry_batches: List[Dict[str, Any]] = Field(default_factory=list)
    sales_velocity: List[Dict[str, Any]] = Field(default_factory=list)
    cross_branch_stock: List[Dict[str, Any]] = Field(default_factory=list)
    existing_vouchers: List[Dict[str, Any]] = Field(default_factory=list)


class BiCopilotPayload(BaseModel):
    scope_label: str = "Toàn chuỗi WinMart Đà Nẵng"
    messages: List[ChatMessageInput] = Field(default_factory=list)
    dashboard_summary: Dict[str, Any] = Field(default_factory=dict)
    low_stock_items: List[Dict[str, Any]] = Field(default_factory=list)
    near_expiry_items: List[Dict[str, Any]] = Field(default_factory=list)
    historical_baskets: List[List[int]] = Field(default_factory=list)
    product_name_map: Dict[str, str] = Field(default_factory=dict)


@app.get("/health")
def health():
    return {"status": "healthy", "service": "supermarket-ai-service", "agents": 3}


@app.post("/recommend")
def recommend(req: RecommendRequest):
    return recommend_products(
        cart_product_ids=req.cart_product_ids,
        preference_tags=req.preference_tags or "",
        historical_baskets=req.historical_baskets,
        available_products=[p.model_dump() for p in req.available_products],
        top_k=req.top_k,
    )


@app.post("/meal-plan")
def meal_plan(req: MealPlanRequest):
    return generate_meal_plan(
        budget=req.budget,
        servings=req.servings,
        diet_goal=req.diet_goal,
        extra_prompt=req.extra_prompt or "",
        available_products=[p.model_dump() for p in req.available_products],
    )


@app.post("/agents/shopping")
def shopping_agent(req: ShoppingAgentPayload):
    return run_shopping_agent(
        branch_name=req.branch_name,
        messages=[m.model_dump() for m in req.messages],
        current_cart_product_ids=req.current_cart_product_ids,
        available_products=[p.model_dump() for p in req.available_products],
        active_vouchers=[v.model_dump() for v in req.active_vouchers],
        customer_loyalty=req.customer_loyalty.model_dump() if req.customer_loyalty else None,
        historical_baskets=req.historical_baskets,
    )


@app.post("/agents/fefo-ops")
def fefo_ops_agent(req: FefoOpsAgentPayload):
    return run_fefo_ops_agent(
        scope_label=req.scope_label,
        near_expiry_batches=req.near_expiry_batches,
        sales_velocity=req.sales_velocity,
        cross_branch_stock=req.cross_branch_stock,
        existing_vouchers=req.existing_vouchers,
        near_expiry_days=req.near_expiry_days,
    )


@app.post("/agents/bi-copilot")
def bi_copilot_agent(req: BiCopilotPayload):
    p_map = {int(k): v for k, v in req.product_name_map.items() if str(k).isdigit()}
    return run_bi_copilot_agent(
        scope_label=req.scope_label,
        messages=[m.model_dump() for m in req.messages],
        dashboard_summary=req.dashboard_summary,
        low_stock_items=req.low_stock_items,
        near_expiry_items=req.near_expiry_items,
        historical_baskets=req.historical_baskets,
        product_name_map=p_map,
    )
