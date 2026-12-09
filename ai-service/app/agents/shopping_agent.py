import math
import re
import unicodedata
from typing import Dict, List, Optional, Tuple

from app.apriori_engine import recommend_products
from .gemini_loop import has_valid_gemini_key, run_gemini_tool_loop


def _strip_accents(text: str) -> str:
    if not text:
        return ""
    text = text.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(c for c in nfkd if not unicodedata.combining(c)).lower()


def _parse_budget_vnd(text: str) -> Optional[float]:
    lower = text.lower()
    m = re.search(r"(\d+(?:[.,]\d+)?)\s*(k|nghin|ngàn|ngan|tr|trieu|triệu|đ|vnd)\b", _strip_accents(lower))
    if not m:
        # Also handle "ngân sách 180000" or "dưới 200000"
        m2 = re.search(r"(?:ngan sach|duoi|tam|khoang|toi da)\s*(\d{5,7})", _strip_accents(lower))
        if m2:
            return float(m2.group(1))
        return None

    val = float(m.group(1).replace(",", "."))
    unit = m.group(2)
    if unit in ("k", "nghin", "ngan"):
        val *= 1000
    elif unit in ("tr", "trieu"):
        val *= 1_000_000
    elif val < 1000:
        val *= 1000
    return val


def run_shopping_agent(
    branch_name: str,
    messages: List[Dict],
    current_cart_product_ids: List[int],
    available_products: List[Dict],
    active_vouchers: List[Dict],
    customer_loyalty: Optional[Dict],
    historical_baskets: List[List[int]],
) -> Dict:
    """
    Agent 1: Customer Shopping Agent with tool-calling + 1-tap Cart & Voucher Proposal.
    All prices, stock levels, vouchers, and loyalty points are strictly grounded in live DB inputs.
    """
    in_stock = [p for p in available_products if int(p.get("stock", 0)) > 0]
    product_map: Dict[int, Dict] = {int(p["product_id"]): p for p in in_stock}
    voucher_map: Dict[str, Dict] = {str(v.get("code", "")).upper(): v for v in active_vouchers}

    state: Dict[str, Optional[Dict]] = {"proposal": None}

    def _compute_voucher_discount(v: Dict, order_total: float, item_ids: List[int]) -> float:
        min_amt = float(v.get("min_order_amount") or 0)
        if order_total < min_amt:
            return 0.0
        target_pid = v.get("target_product_id")
        if target_pid is not None and int(target_pid) not in item_ids:
            return 0.0
        disc_val = float(v.get("discount_value") or 0)
        if str(v.get("discount_type", "")).lower() == "percentage":
            disc = order_total * (disc_val / 100.0)
            max_disc = v.get("max_discount_amount")
            if max_disc is not None:
                disc = min(disc, float(max_disc))
            return round(min(disc, order_total), 0)
        return round(min(disc_val, order_total), 0)

    def tool_search_branch_inventory(
        query: str = "",
        max_price: float = 0,
        diet_tag: str = "",
        near_expiry_only: bool = False,
    ) -> Tuple[Dict, str, int]:
        q_norm = _strip_accents(query)
        q_tokens = [t for t in re.split(r"[\s,;./]+", q_norm) if len(t) >= 2]
        tag_norm = _strip_accents(diet_tag)

        candidates = []
        for p in in_stock:
            price = float(p.get("price") or 0)
            if max_price and max_price > 0 and price > max_price:
                continue
            is_near = bool(p.get("is_near_expiry", False))
            if near_expiry_only and not is_near:
                continue

            haystack = _strip_accents(f"{p.get('name', '')} {p.get('category', '')} {p.get('tags', '')}")
            score = 0.0
            for tok in q_tokens:
                if tok in haystack:
                    score += 2.0
            if tag_norm and tag_norm in haystack:
                score += 2.5
            if is_near:
                score += 0.6

            if q_tokens and score == 0 and not near_expiry_only:
                continue

            candidates.append((score, p))

        # If strict query matched nothing, return top in-stock items respecting max_price
        if not candidates and not near_expiry_only:
            candidates = [
                (1.0 if p.get("is_near_expiry") else 0.5, p)
                for p in in_stock
                if not (max_price and max_price > 0 and float(p.get("price") or 0) > max_price)
            ]

        candidates.sort(key=lambda x: (-x[0], float(x[1].get("price") or 0)))
        matched = [
            {
                "productId": int(p["product_id"]),
                "name": p["name"],
                "category": p.get("category", ""),
                "price": float(p["price"]),
                "unit": p["unit"],
                "stock": int(p["stock"]),
                "tags": p.get("tags", ""),
                "isNearExpiry": bool(p.get("is_near_expiry", False)),
            }
            for _, p in candidates[:15]
        ]
        summary = f"Tìm thấy {len(matched)} sản phẩm còn hàng tại {branch_name}"
        if near_expiry_only:
            summary = f"Tìm thấy {len(matched)} sản phẩm cận date ưu đãi tại {branch_name}"
        return {"items": matched}, summary, len(matched)

    def tool_find_best_vouchers(
        estimated_total: float = 0,
        product_ids: Optional[List[int]] = None,
    ) -> Tuple[Dict, str, int]:
        pids = [int(x) for x in (product_ids or current_cart_product_ids or [])]
        ranked = []
        for v in active_vouchers:
            disc = _compute_voucher_discount(v, float(estimated_total or 0), pids)
            ranked.append(
                {
                    "code": v.get("code"),
                    "name": v.get("name"),
                    "voucherType": v.get("voucher_type"),
                    "discountType": v.get("discount_type"),
                    "discountValue": float(v.get("discount_value") or 0),
                    "minOrderAmount": float(v.get("min_order_amount") or 0),
                    "targetProductId": v.get("target_product_id"),
                    "estimatedDiscount": disc,
                }
            )
        ranked.sort(key=lambda x: (-x["estimatedDiscount"], -x["discountValue"]))
        return (
            {"vouchers": ranked[:5]},
            f"Kiểm tra {len(active_vouchers)} mã giảm giá khả dụng",
            len(ranked),
        )

    def tool_check_customer_loyalty() -> Tuple[Dict, str, int]:
        if not customer_loyalty:
            return (
                {"linked": False, "pointsBalance": 0, "tier": "Khách lẻ", "redeemValueVnd": 0},
                "Khách chưa đăng nhập thẻ thành viên",
                0,
            )
        pts = int(customer_loyalty.get("points_balance") or 0)
        tier = customer_loyalty.get("tier") or "Bronze"
        res = {
            "linked": True,
            "phoneNumber": customer_loyalty.get("phone_number"),
            "customerName": customer_loyalty.get("customer_name"),
            "pointsBalance": pts,
            "tier": tier,
            "totalSpent": float(customer_loyalty.get("total_spent") or 0),
            "redeemValueVnd": pts * 1000,
        }
        return res, f"Hạng {tier} • {pts} điểm ({pts * 1000:,.0f}đ)", 1

    def tool_find_apriori_complements(
        seed_product_ids: Optional[List[int]] = None,
        top_k: int = 3,
    ) -> Tuple[Dict, str, int]:
        seeds = [int(x) for x in (seed_product_ids or current_cart_product_ids or [])]
        res = recommend_products(
            cart_product_ids=seeds,
            preference_tags="",
            historical_baskets=historical_baskets,
            available_products=in_stock,
            top_k=max(1, min(int(top_k or 3), 5)),
        )
        recs = res.get("recommendations", [])
        return (
            {"strategy": res.get("strategy"), "complements": recs},
            f"Gợi ý {len(recs)} món mua kèm ({res.get('strategy')})",
            len(recs),
        )

    def tool_propose_cart_action(
        items: List[Dict],
        voucher_code: str = "",
        points_to_redeem: int = 0,
        note: str = "",
    ) -> Tuple[Dict, str, int]:
        validated_items = []
        est_total = 0.0
        for raw in items or []:
            try:
                pid = int(raw.get("productId") or raw.get("product_id") or 0)
            except (TypeError, ValueError):
                continue
            if pid not in product_map:
                continue
            prod = product_map[pid]
            max_stock = int(prod.get("stock", 0))
            qty = max(1, min(int(raw.get("quantity") or 1), max_stock))
            unit_price = float(prod["price"])
            line_total = unit_price * qty
            validated_items.append(
                {
                    "productId": pid,
                    "productName": prod["name"],
                    "quantity": qty,
                    "unit": prod["unit"],
                    "unitPrice": unit_price,
                    "lineTotal": line_total,
                    "stockAvailable": max_stock,
                }
            )
            est_total += line_total

        if not validated_items:
            return {"accepted": False, "reason": "Không có sản phẩm hợp lệ trong tồn kho."}, "Đề xuất giỏ hàng rỗng", 0

        item_ids = [x["productId"] for x in validated_items]
        chosen_voucher_code = None
        chosen_voucher_name = None
        est_discount = 0.0

        code_upper = (voucher_code or "").strip().upper()
        if code_upper and code_upper in voucher_map:
            v = voucher_map[code_upper]
            est_discount = _compute_voucher_discount(v, est_total, item_ids)
            if est_discount > 0:
                chosen_voucher_code = v["code"]
                chosen_voucher_name = v.get("name")

        # Auto-pick best voucher if none specified or invalid
        if chosen_voucher_code is None and active_vouchers:
            best_v = None
            best_d = 0.0
            for v in active_vouchers:
                d = _compute_voucher_discount(v, est_total, item_ids)
                if d > best_d:
                    best_d = d
                    best_v = v
            if best_v is not None and best_d > 0:
                chosen_voucher_code = best_v["code"]
                chosen_voucher_name = best_v.get("name")
                est_discount = best_d

        avail_points = int((customer_loyalty or {}).get("points_balance") or 0)
        max_redeem_by_order = max(0, int(math.floor(max(0.0, est_total - est_discount) * 0.3 / 1000.0)))
        req_pts = max(0, int(points_to_redeem or 0))
        rec_points = min(avail_points, max_redeem_by_order, req_pts if req_pts > 0 else avail_points)

        proposal = {
            "items": validated_items,
            "voucherCode": chosen_voucher_code,
            "voucherName": chosen_voucher_name,
            "estimatedTotal": round(est_total, 0),
            "estimatedDiscount": round(est_discount, 0),
            "recommendedPointsToRedeem": int(rec_points),
            "note": note or f"Combo tối ưu tại {branch_name}",
        }
        state["proposal"] = proposal
        return (
            {"accepted": True, "proposal": proposal},
            f"Đóng gói {len(validated_items)} sản phẩm ({est_total:,.0f}đ)",
            len(validated_items),
        )

    tool_schemas = [
        {
            "type": "function",
            "name": "search_branch_inventory",
            "description": "Tìm sản phẩm đang còn tồn kho thực tế tại chi nhánh theo từ khóa, giá tối đa, thẻ dinh dưỡng hoặc hàng cận date.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Từ khóa tiếng Việt tên món hoặc nguyên liệu"},
                    "max_price": {"type": "number", "description": "Giá tối đa (VND), 0 nếu không giới hạn"},
                    "diet_tag": {"type": "string", "description": "Thẻ nhu cầu như Eat Clean, trẻ nhỏ, nấu nhanh"},
                    "near_expiry_only": {"type": "boolean", "description": "True để chỉ lọc hàng cận date đang ưu đãi"},
                },
            },
        },
        {
            "type": "function",
            "name": "find_best_vouchers",
            "description": "Kiểm tra danh sách mã giảm giá đang hiệu lực và tính mức giảm tối đa theo giá trị đơn.",
            "parameters": {
                "type": "object",
                "properties": {
                    "estimated_total": {"type": "number", "description": "Tổng tiền đơn hàng dự kiến (VND)"},
                    "product_ids": {"type": "array", "items": {"type": "integer"}, "description": "Danh sách ID sản phẩm"},
                },
            },
        },
        {
            "type": "function",
            "name": "check_customer_loyalty",
            "description": "Kiểm tra hạng thẻ và số điểm tích lũy hiện có của khách hàng.",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "find_apriori_complements",
            "description": "Gợi ý các sản phẩm thường được mua kèm dựa trên luật kết hợp Apriori.",
            "parameters": {
                "type": "object",
                "properties": {
                    "seed_product_ids": {"type": "array", "items": {"type": "integer"}},
                    "top_k": {"type": "integer"},
                },
            },
        },
        {
            "type": "function",
            "name": "propose_cart_action",
            "description": "Tạo thẻ hành động (Action Card) để khách bấm 1 chạm thêm sản phẩm và áp mã voucher vào giỏ hàng.",
            "parameters": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "productId": {"type": "integer"},
                                "quantity": {"type": "integer"},
                            },
                            "required": ["productId", "quantity"],
                        },
                    },
                    "voucher_code": {"type": "string"},
                    "points_to_redeem": {"type": "integer"},
                    "note": {"type": "string"},
                },
                "required": ["items"],
            },
        },
    ]

    tool_handlers = {
        "search_branch_inventory": tool_search_branch_inventory,
        "find_best_vouchers": tool_find_best_vouchers,
        "check_customer_loyalty": tool_check_customer_loyalty,
        "find_apriori_complements": tool_find_apriori_complements,
        "propose_cart_action": tool_propose_cart_action,
    }

    last_user_msg = ""
    for m in reversed(messages):
        if str(m.get("role", "")).lower() == "user":
            last_user_msg = str(m.get("content", "")).strip()
            break

    history_lines = []
    for m in messages[-8:]:
        role_label = "Khách hàng" if str(m.get("role", "")).lower() == "user" else "Trợ lý"
        history_lines.append(f"{role_label}: {m.get('content', '')}")
    conversation_text = "\n".join(history_lines)

    if has_valid_gemini_key():
        sys_inst = (
            f"Bạn là WinMart Shopping Agent phục vụ tại chi nhánh {branch_name}. "
            "LUÔN dùng các tool được cung cấp để tra cứu tồn kho thực tế, voucher, điểm thưởng và luật Apriori trước khi trả lời. "
            "TUYỆT ĐỐI KHÔNG tự bịa tên sản phẩm, giá tiền hoặc mã giảm giá ngoài kết quả tool. "
            "Mỗi khi gợi ý giỏ hàng/nguyên liệu cho khách, HÃY gọi tool `propose_cart_action` để hiển thị nút thêm 1 chạm. "
            "Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thân thiện."
        )
        prompt = (
            f"Giỏ hàng hiện tại của khách có productIds: {current_cart_product_ids}\n"
            f"Hội thoại:\n{conversation_text}"
        )
        llm_reply, model_used, traces = run_gemini_tool_loop(
            system_instruction=sys_inst,
            user_input=prompt,
            tool_schemas=tool_schemas,
            tool_handlers=tool_handlers,
        )
        if llm_reply:
            return {
                "reply": llm_reply,
                "modelUsed": model_used,
                "toolTraces": traces,
                "cartProposal": state["proposal"],
            }

    # ================= Deterministic Tool-Grounded Pipeline (Offline / No API Key) =================
    traces: List[Dict] = []
    q_norm = _strip_accents(last_user_msg)
    budget = _parse_budget_vnd(last_user_msg) or 180_000.0
    near_expiry_intent = any(k in q_norm for k in ("can date", "xa kho", "het han", "uu dai", "giam gia"))
    loyalty_intent = any(k in q_norm for k in ("diem", "tich diem", "hang the", "voucher", "ma giam"))

    diet_tag = ""
    for candidate_tag in ("eat clean", "tre nho", "nau nhanh", "tiet kiem", "giam can"):
        if candidate_tag in q_norm:
            diet_tag = "Eat Clean" if candidate_tag == "giam can" else candidate_tag
            break

    # Extract domain query hints
    keyword_hits = []
    for kw in ("ga", "ca hoi", "ca", "thit", "trung", "sua chua", "sua", "rau", "ca chua", "bong cai", "banh mi", "mi", "cam", "lau", "salad", "an sang", "bua toi"):
        if kw in q_norm:
            keyword_hits.append(kw)
    search_query = " ".join(keyword_hits) if keyword_hits else last_user_msg

    # Step 1: Search live inventory
    inv_res, inv_sum, inv_cnt = tool_search_branch_inventory(
        query="" if near_expiry_intent and not keyword_hits else search_query,
        max_price=budget if budget > 0 else 0,
        diet_tag=diet_tag,
        near_expiry_only=near_expiry_intent,
    )
    traces.append({"tool": "search_branch_inventory", "summary": inv_sum, "resultCount": inv_cnt})
    inv_items = inv_res["items"]

    # Broaden search if near-expiry-only or strict filter yielded empty
    if not inv_items:
        inv_res2, inv_sum2, inv_cnt2 = tool_search_branch_inventory(query="", max_price=budget, diet_tag=diet_tag, near_expiry_only=False)
        traces.append({"tool": "search_branch_inventory", "summary": f"Mở rộng tìm kiếm: {inv_sum2}", "resultCount": inv_cnt2})
        inv_items = inv_res2["items"]

    # Step 2: Check loyalty
    loyalty_res, loyalty_sum, loyalty_cnt = tool_check_customer_loyalty()
    traces.append({"tool": "check_customer_loyalty", "summary": loyalty_sum, "resultCount": loyalty_cnt})

    # Select balanced basket strictly within budget
    selected_items: List[Dict] = []
    running_total = 0.0
    used_ids = set(current_cart_product_ids or [])

    for item in inv_items:
        if len(selected_items) >= 4:
            break
        pid = item["productId"]
        if pid in used_ids and len(inv_items) > 4:
            continue
        p_price = float(item["price"])
        if running_total + p_price <= budget:
            selected_items.append({"productId": pid, "quantity": 1})
            running_total += p_price
            used_ids.add(pid)

    if not selected_items and inv_items:
        cheapest = min(inv_items, key=lambda x: float(x["price"]))
        selected_items.append({"productId": cheapest["productId"], "quantity": 1})
        running_total = float(cheapest["price"])
        used_ids.add(cheapest["productId"])

    # Step 3: Apriori complements if room remains in budget
    if selected_items and running_total < budget * 0.85:
        comp_res, comp_sum, comp_cnt = tool_find_apriori_complements(
            seed_product_ids=[x["productId"] for x in selected_items],
            top_k=3,
        )
        traces.append({"tool": "find_apriori_complements", "summary": comp_sum, "resultCount": comp_cnt})
        for comp in comp_res.get("complements", []):
            if len(selected_items) >= 5:
                break
            pid = int(comp["productId"])
            p_price = float(comp["price"])
            if pid not in used_ids and running_total + p_price <= budget:
                selected_items.append({"productId": pid, "quantity": 1})
                running_total += p_price
                used_ids.add(pid)

    # Step 4: Find best voucher
    v_res, v_sum, v_cnt = tool_find_best_vouchers(
        estimated_total=running_total,
        product_ids=[x["productId"] for x in selected_items],
    )
    traces.append({"tool": "find_best_vouchers", "summary": v_sum, "resultCount": v_cnt})
    top_voucher = next((v for v in v_res.get("vouchers", []) if v["estimatedDiscount"] > 0), None)
    best_code = top_voucher["code"] if top_voucher else ""

    # Step 5: Propose executable cart action
    if selected_items:
        prop_note = (
            "Ưu tiên các mặt hàng cận date đang giảm sâu tại chi nhánh"
            if near_expiry_intent
            else f"Gợi ý tối ưu theo ngân sách {budget:,.0f}đ tại {branch_name}"
        )
        _, prop_sum, prop_cnt = tool_propose_cart_action(
            items=selected_items,
            voucher_code=best_code,
            points_to_redeem=int(loyalty_res.get("pointsBalance") or 0) if loyalty_intent else 0,
            note=prop_note,
        )
        traces.append({"tool": "propose_cart_action", "summary": prop_sum, "resultCount": prop_cnt})

    # Compose grounded Vietnamese response
    proposal = state["proposal"]
    lines: List[str] = []
    if proposal:
        item_desc = ", ".join(
            f"{it['productName']} ({it['unitPrice']:,.0f}đ)" for it in proposal["items"]
        )
        lines.append(
            f"Tại **{branch_name}**, tôi đã lọc theo tồn kho thực tế"
            + (f" trong ngân sách {budget:,.0f}đ" if budget else "")
            + f" và chọn **{len(proposal['items'])} sản phẩm**: {item_desc}."
        )
        net_est = max(0.0, proposal["estimatedTotal"] - proposal["estimatedDiscount"])
        if proposal.get("voucherCode"):
            lines.append(
                f"Mã phù hợp nhất là **{proposal['voucherCode']}** (giảm {proposal['estimatedDiscount']:,.0f}đ), "
                f"tạm tính sau mã còn **{net_est:,.0f}đ**."
            )
        else:
            lines.append(f"Tổng giỏ hàng dự kiến: **{proposal['estimatedTotal']:,.0f}đ**.")
    else:
        lines.append(f"Hiện tại {branch_name} chưa có mặt hàng phù hợp với mức giá bạn yêu cầu.")

    if loyalty_res.get("linked"):
        pts = loyalty_res["pointsBalance"]
        if pts > 0:
            lines.append(
                f"Thẻ thành viên **{loyalty_res['tier']}** của bạn đang có **{pts} điểm** "
                f"(tương đương {pts * 1000:,.0f}đ quy đổi khi thanh toán)."
            )
        else:
            lines.append(f"Thẻ thành viên **{loyalty_res['tier']}** của bạn hiện có 0 điểm; đơn này sẽ tiếp tục tích điểm 1% ngay khi thanh toán.")
    elif loyalty_intent:
        lines.append("Hãy đăng nhập bằng số điện thoại để tôi kiểm tra số điểm tích lũy và áp dụng trừ tiền trực tiếp.")

    return {
        "reply": "\n\n".join(lines),
        "modelUsed": "deterministic-tool-agent",
        "toolTraces": traces,
        "cartProposal": proposal,
    }
