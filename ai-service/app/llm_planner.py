import json
import os
import re
from typing import Dict, List


def _fallback_meal_plan(
    budget: float,
    servings: int,
    diet_goal: str,
    available_products: List[Dict],
) -> Dict:
    """Deterministic inventory-grounded meal planner when GEMINI_API_KEY is not set."""
    goal_lower = (diet_goal or "").lower()
    in_stock = [p for p in available_products if p.get("stock", 0) > 0]

    def score_item(p: Dict) -> tuple:
        tags = (p.get("tags") or "").lower()
        match = 1 if (goal_lower and goal_lower in tags) else 0
        return (-match, p["price"])

    ranked = sorted(in_stock, key=score_item)
    chosen = []
    total_cost = 0.0

    for p in ranked:
        if len(chosen) >= 5:
            break
        price = float(p["price"])
        if total_cost + price <= budget:
            chosen.append(
                {
                    "productId": p["product_id"],
                    "productName": p["name"],
                    "quantity": 1,
                    "unit": p["unit"],
                    "unitPrice": price,
                    "lineTotal": price,
                    "stockAvailable": p["stock"],
                }
            )
            total_cost += price

    dishes = [
        {
            "dishName": f"Món chính {diet_goal} cho {servings} người",
            "mealTime": "Bữa trưa / Bữa tối",
            "briefRecipe": "Áp chảo hoặc hấp nguyên liệu đạm chính, nêm nhẹ gia vị để giữ dinh dưỡng.",
        },
        {
            "dishName": "Rau củ tươi luộc / trộn salad",
            "mealTime": "Ăn kèm",
            "briefRecipe": "Rửa sạch rau củ tươi, luộc chín tới hoặc trộn dầu ô liu.",
        },
    ]

    return {
        "summary": (
            f"Thực đơn gợi ý cho {servings} người theo mục tiêu '{diet_goal}' "
            f"từ tồn kho thực tế tại chi nhánh, tổng chi phí {total_cost:,.0f}đ / ngân sách {budget:,.0f}đ."
        ),
        "estimatedCost": total_cost,
        "budget": budget,
        "modelUsed": "rule-based-inventory-fallback",
        "dishes": dishes,
        "ingredients": chosen,
    }


def generate_meal_plan(
    budget: float,
    servings: int,
    diet_goal: str,
    extra_prompt: str,
    available_products: List[Dict],
) -> Dict:
    """
    Layer 3 AI Assistant: Uses Google Gemini API (google-genai SDK) to create a meal plan
    strictly grounded in real-time branch inventory and user budget.
    """
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model_name = (os.getenv("GEMINI_MODEL") or "gemini-2.5-flash").strip()
    if model_name == "gemini-4-hydrogen":
        model_name = "gemini-2.5-flash"

    in_stock = [p for p in available_products if p.get("stock", 0) > 0]
    product_map = {p["product_id"]: p for p in in_stock}

    if (
        not api_key
        or api_key.lower() in ("your_gemini_api_key_here", "placeholder", "none", "null")
        or not in_stock
    ):
        return _fallback_meal_plan(budget, servings, diet_goal, in_stock)

    inventory_lines = [
        f"- ID:{p['product_id']} | {p['name']} | Giá: {p['price']}đ/{p['unit']} | Tồn kho: {p['stock']} | Thẻ: {p.get('tags', '')}"
        for p in in_stock[:40]
    ]
    inventory_text = "\n".join(inventory_lines)

    prompt = f"""Bạn là Trợ lý đi chợ thông minh của siêu thị FreshMart O2O.
Hãy lên thực đơn cho {servings} người với mục tiêu: "{diet_goal}".
Ngân sách tối đa: {budget:,.0f} VND.
Yêu cầu thêm của khách: "{extra_prompt or 'Không có'}".

DANH SÁCH SẢN PHẨM ĐANG CÒN HÀNG THỰC TẾ TẠI CHI NHÁNH (CHỈ ĐƯỢC CHỌN TỪ DANH SÁCH NÀY):
{inventory_text}

Trả về DUY NHẤT một JSON object hợp lệ (không markdown) theo cấu trúc sau:
{{
  "summary": "Tóm tắt ngắn gọn thực đơn bằng tiếng Việt",
  "dishes": [
    {{
      "dishName": "Tên món ăn",
      "mealTime": "Bữa sáng / Bữa trưa / Bữa tối",
      "briefRecipe": "Hướng dẫn chế biến ngắn gọn 1-2 câu"
    }}
  ],
  "ingredients": [
    {{
      "productId": 1,
      "quantity": 1
    }}
  ]
}}
Lưu ý: Tổng tiền các ingredients PHẢI <= {budget} VND và quantity <= tồn kho."""

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
        )
        raw_text = (getattr(response, "text", None) or "").strip()

        # Extract JSON block cleanly
        json_match = re.search(r"\{.*\}", raw_text, re.DOTALL)
        if not json_match:
            return _fallback_meal_plan(budget, servings, diet_goal, in_stock)

        parsed = json.loads(json_match.group(0))
        validated_ingredients = []
        total_cost = 0.0

        for item in parsed.get("ingredients", []):
            pid = int(item.get("productId", 0))
            qty = max(1, int(item.get("quantity", 1)))
            if pid not in product_map:
                continue
            prod = product_map[pid]
            qty = min(qty, int(prod["stock"]))
            line_total = float(prod["price"]) * qty
            if total_cost + line_total > budget * 1.05:
                continue
            validated_ingredients.append(
                {
                    "productId": pid,
                    "productName": prod["name"],
                    "quantity": qty,
                    "unit": prod["unit"],
                    "unitPrice": float(prod["price"]),
                    "lineTotal": line_total,
                    "stockAvailable": int(prod["stock"]),
                }
            )
            total_cost += line_total

        if not validated_ingredients:
            return _fallback_meal_plan(budget, servings, diet_goal, in_stock)

        return {
            "summary": parsed.get("summary") or f"Thực đơn AI cho {servings} người ({diet_goal})",
            "estimatedCost": total_cost,
            "budget": budget,
            "modelUsed": model_name,
            "dishes": parsed.get("dishes", []),
            "ingredients": validated_ingredients,
        }
    except Exception:
        return _fallback_meal_plan(budget, servings, diet_goal, in_stock)
