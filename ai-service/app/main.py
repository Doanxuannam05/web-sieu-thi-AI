from typing import List, Optional
from fastapi import FastAPI
from pydantic import BaseModel, Field
from dotenv import load_dotenv

from app.apriori_engine import recommend_products
from app.llm_planner import generate_meal_plan

load_dotenv()

app = FastAPI(
    title="Supermarket O2O AI Microservice",
    description="Apriori Market Basket Analysis, Cold-Start Personalization & Gemini Inventory-Grounded Meal Planner",
    version="1.0.0",
)


class AvailableProduct(BaseModel):
    product_id: int
    name: str
    category: Optional[str] = ""
    price: float
    unit: str
    stock: int
    tags: Optional[str] = ""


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


@app.get("/health")
def health():
    return {"status": "healthy", "service": "supermarket-ai-service"}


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
