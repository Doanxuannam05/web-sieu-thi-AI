from typing import Dict, List, Tuple

from app.apriori_engine import mine_association_rules
from .gemini_loop import has_valid_gemini_key, run_gemini_tool_loop
from .shopping_agent import _strip_accents


def run_bi_copilot_agent(
    scope_label: str,
    messages: List[Dict],
    dashboard_summary: Dict,
    low_stock_items: List[Dict],
    near_expiry_items: List[Dict],
    historical_baskets: List[List[int]],
    product_name_map: Dict[int, str],
) -> Dict:
    """
    Agent 3: BI Analytics Copilot for Admin & StoreManager.
    Executes analytical tools against live SQL Server metrics & Apriori association rules (0% hallucination).
    """
    collected_rules: List[Dict] = []

    total_rev = float(dashboard_summary.get("totalRevenue") or dashboard_summary.get("total_revenue") or 0)
    est_profit = float(dashboard_summary.get("estimatedProfit") or dashboard_summary.get("estimated_profit") or 0)
    total_orders = int(dashboard_summary.get("totalOrders") or dashboard_summary.get("total_orders") or 0)
    pos_orders = int(dashboard_summary.get("posOrders") or dashboard_summary.get("pos_orders") or 0)
    online_orders = int(dashboard_summary.get("onlineOrders") or dashboard_summary.get("online_orders") or 0)
    near_exp_count = int(dashboard_summary.get("nearExpiryBatchCount") or dashboard_summary.get("near_expiry_batch_count") or len(near_expiry_items))
    low_stock_count = int(dashboard_summary.get("lowStockProductCount") or dashboard_summary.get("low_stock_product_count") or len(low_stock_items))
    margin_pct = round((est_profit / total_rev * 100.0), 1) if total_rev > 0 else 0.0

    branches_raw = dashboard_summary.get("branchRevenues") or dashboard_summary.get("branch_revenues") or []
    top_products_raw = dashboard_summary.get("topProducts") or dashboard_summary.get("top_products") or []

    highlights = [
        {"label": "Tổng doanh thu", "value": f"{total_rev:,.0f} đ"},
        {"label": "Lợi nhuận ước tính", "value": f"{est_profit:,.0f} đ ({margin_pct}%)"},
        {"label": "POS / Online", "value": f"{pos_orders} / {online_orders} đơn"},
        {"label": "Cảnh báo kho", "value": f"{near_exp_count} cận date · {low_stock_count} sắp hết"},
    ]

    def tool_query_branch_performance() -> Tuple[Dict, str, int]:
        sorted_branches = sorted(
            branches_raw,
            key=lambda b: float(b.get("revenue") or 0),
            reverse=True,
        )
        data = {
            "scope": scope_label,
            "totalRevenue": total_rev,
            "estimatedProfit": est_profit,
            "marginPercent": margin_pct,
            "totalOrders": total_orders,
            "posOrders": pos_orders,
            "onlineOrders": online_orders,
            "branches": sorted_branches,
        }
        return data, f"Truy vấn doanh thu & biên lợi nhuận ({len(sorted_branches)} chi nhánh)", len(sorted_branches)

    def tool_query_top_products(limit: int = 6) -> Tuple[Dict, str, int]:
        lim = max(1, min(int(limit or 6), 10))
        items = top_products_raw[:lim]
        return {"topProducts": items}, f"Truy vấn Top {len(items)} sản phẩm doanh thu cao nhất", len(items)

    def tool_query_inventory_risks() -> Tuple[Dict, str, int]:
        data = {
            "nearExpiryBatchCount": near_exp_count,
            "lowStockProductCount": low_stock_count,
            "nearExpiryItems": near_expiry_items[:8],
            "lowStockItems": low_stock_items[:8],
        }
        return (
            data,
            f"Quét {len(near_expiry_items)} lô cận date & {len(low_stock_items)} SKU sắp hết hàng",
            len(near_expiry_items) + len(low_stock_items),
        )

    def tool_mine_apriori_rules(top_k: int = 6) -> Tuple[Dict, str, int]:
        nonlocal collected_rules
        rules = mine_association_rules(
            historical_baskets=historical_baskets,
            product_name_map=product_name_map,
            min_support=0.05,
            min_confidence=0.2,
            top_k=max(1, min(int(top_k or 6), 10)),
        )
        collected_rules = rules
        return {"rules": rules, "basketSampleSize": len(historical_baskets)}, f"Khai phá {len(rules)} luật kết hợp Apriori", len(rules)

    tool_schemas = [
        {
            "type": "function",
            "name": "query_branch_performance",
            "description": "Truy vấn tổng doanh thu, lợi nhuận, tỷ trọng đơn POS/Online và xếp hạng từng chi nhánh.",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "query_top_products",
            "description": "Truy vấn Top sản phẩm bán chạy nhất theo số lượng và doanh thu.",
            "parameters": {
                "type": "object",
                "properties": {"limit": {"type": "integer"}},
            },
        },
        {
            "type": "function",
            "name": "query_inventory_risks",
            "description": "Truy vấn danh sách sản phẩm tồn kho thấp (<15) và lô hàng cận date (<=7 ngày).",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "mine_apriori_rules",
            "description": "Chạy thuật toán Apriori trên giỏ hàng lịch sử để tìm các cặp sản phẩm mua kèm (Support, Confidence, Lift).",
            "parameters": {
                "type": "object",
                "properties": {"top_k": {"type": "integer"}},
            },
        },
    ]

    tool_handlers = {
        "query_branch_performance": tool_query_branch_performance,
        "query_top_products": tool_query_top_products,
        "query_inventory_risks": tool_query_inventory_risks,
        "mine_apriori_rules": tool_mine_apriori_rules,
    }

    last_user_msg = ""
    for m in reversed(messages):
        if str(m.get("role", "")).lower() == "user":
            last_user_msg = str(m.get("content", "")).strip()
            break

    history_lines = []
    for m in messages[-8:]:
        role_label = "Quản trị viên" if str(m.get("role", "")).lower() == "user" else "BI Copilot"
        history_lines.append(f"{role_label}: {m.get('content', '')}")
    conversation_text = "\n".join(history_lines)

    if has_valid_gemini_key():
        sys_inst = (
            f"Bạn là BI Analytics Copilot phân tích dữ liệu vận hành WinMart Đà Nẵng (phạm vi: {scope_label}). "
            "LUÔN gọi các tool phân tích số liệu thật trước khi kết luận. "
            "KHÔNG BAO GIỜ tự bịa số liệu ngoài kết quả tool. "
            "Trả lời súc tích bằng tiếng Việt theo phong cách báo cáo điều hành, nêu số liệu cụ thể và khuyến nghị hành động."
        )
        llm_reply, model_used, traces = run_gemini_tool_loop(
            system_instruction=sys_inst,
            user_input=conversation_text,
            tool_schemas=tool_schemas,
            tool_handlers=tool_handlers,
        )
        if llm_reply:
            if not collected_rules and any(k in _strip_accents(last_user_msg) for k in ("apriori", "mua kem", "combo", "gio hang")):
                _, r_sum, r_cnt = tool_mine_apriori_rules(top_k=6)
                traces.append({"tool": "mine_apriori_rules", "summary": r_sum, "resultCount": r_cnt})
            return {
                "reply": llm_reply,
                "modelUsed": model_used,
                "toolTraces": traces,
                "highlights": highlights,
                "aprioriRules": collected_rules,
            }

    # ================= Deterministic Tool-Grounded BI Pipeline =================
    q_norm = _strip_accents(last_user_msg)
    traces = []

    perf_data, perf_sum, perf_cnt = tool_query_branch_performance()
    traces.append({"tool": "query_branch_performance", "summary": perf_sum, "resultCount": perf_cnt})

    top_data, top_sum, top_cnt = tool_query_top_products(limit=5)
    traces.append({"tool": "query_top_products", "summary": top_sum, "resultCount": top_cnt})

    risk_intent = any(k in q_norm for k in ("ton kho", "can date", "sap het", "rui ro", "lo hang", "fefo"))
    apriori_intent = any(k in q_norm for k in ("apriori", "mua kem", "combo", "ban chay", "top", "san pham"))
    branch_intent = any(k in q_norm for k in ("chi nhanh", "so sanh", "doanh thu", "loi nhuan", "pos", "online"))

    risk_data, risk_sum, risk_cnt = tool_query_inventory_risks()
    traces.append({"tool": "query_inventory_risks", "summary": risk_sum, "resultCount": risk_cnt})

    rules_data, rules_sum, rules_cnt = tool_mine_apriori_rules(top_k=6)
    traces.append({"tool": "mine_apriori_rules", "summary": rules_sum, "resultCount": rules_cnt})

    sections: List[str] = []

    # Branch & Channel Analysis
    if branch_intent or (not risk_intent and not apriori_intent):
        pos_pct = round((pos_orders / total_orders * 100.0), 1) if total_orders > 0 else 0.0
        online_pct = round(100.0 - pos_pct, 1) if total_orders > 0 else 0.0
        lines = [
            f"**Hiệu suất vận hành ({scope_label}):** Tổng doanh thu đạt **{total_rev:,.0f}đ**, lợi nhuận gộp ước tính **{est_profit:,.0f}đ** (biên **{margin_pct}%**) trên **{total_orders} đơn** (POS {pos_orders} đơn ~ {pos_pct}%, Online {online_orders} đơn ~ {online_pct}%)."
        ]
        if perf_data["branches"]:
            top_b = perf_data["branches"][0]
            lines.append(
                f"Chi nhánh dẫn đầu là **{top_b.get('branchName') or top_b.get('branch_name')}** với **{float(top_b.get('revenue') or 0):,.0f}đ** ({top_b.get('totalOrders') or top_b.get('total_orders')} đơn)."
            )
            if len(perf_data["branches"]) > 1:
                low_b = perf_data["branches"][-1]
                lines.append(
                    f"Chi nhánh thấp nhất hiện tại: **{low_b.get('branchName') or low_b.get('branch_name')}** (**{float(low_b.get('revenue') or 0):,.0f}đ**)."
                )
        sections.append("\n".join(lines))

    # Top Products & Apriori Rules
    if apriori_intent or (not risk_intent and not branch_intent):
        tp = top_data["topProducts"]
        if tp:
            tp_str = ", ".join(
                f"{p.get('productName') or p.get('product_name')} ({p.get('totalQuantitySold') or p.get('total_quantity_sold')} sp · {float(p.get('totalRevenue') or p.get('total_revenue') or 0):,.0f}đ)"
                for p in tp[:3]
            )
            sections.append(f"**Top sản phẩm dẫn dắt doanh thu:** {tp_str}.")
        if collected_rules:
            r0 = collected_rules[0]
            sections.append(
                f"**Phát hiện Apriori nổi bật ({len(collected_rules)} luật):** Khách mua *{' + '.join(r0['antecedents'])}* thường mua kèm *{' + '.join(r0['consequents'])}* (Confidence **{r0['confidence']*100:.0f}%**, Lift **{r0['lift']:.2f}**). Nên dùng các cặp này để đẩy bán chéo tại POS & Giỏ hàng Online."
            )

    # Inventory Risk
    if risk_intent or (not apriori_intent and not branch_intent):
        ne_list = risk_data["nearExpiryItems"]
        ls_list = risk_data["lowStockItems"]
        ne_str = (
            ", ".join(f"{x.get('productName')} ({x.get('branchName')}, còn {x.get('daysLeft')} ngày)" for x in ne_list[:3])
            if ne_list
            else "không có lô cận date gấp"
        )
        ls_str = (
            ", ".join(f"{x.get('productName')} ({x.get('branchName')}, còn {x.get('totalStock')})" for x in ls_list[:3])
            if ls_list
            else "tất cả SKU đều trên ngưỡng an toàn"
        )
        sections.append(
            f"**Rủi ro tồn kho:** Có **{near_exp_count} lô cận date** ({ne_str}) và **{low_stock_count} SKU dưới ngưỡng tối thiểu <15** ({ls_str}). Khuyến nghị mở tab *FEFO Ops Agent* để tạo mã xả kho hoặc điều chuyển nội bộ ngay."
        )

    return {
        "reply": "\n\n".join(sections),
        "modelUsed": "deterministic-bi-copilot",
        "toolTraces": traces,
        "highlights": highlights,
        "aprioriRules": collected_rules,
    }
