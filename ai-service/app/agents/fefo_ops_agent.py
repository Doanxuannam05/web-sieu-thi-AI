import math
from datetime import datetime
from typing import Dict, List, Tuple

from .gemini_loop import get_gemini_config, has_valid_gemini_key


def run_fefo_ops_agent(
    scope_label: str,
    near_expiry_batches: List[Dict],
    sales_velocity: List[Dict],
    cross_branch_stock: List[Dict],
    existing_vouchers: List[Dict],
    near_expiry_days: int = 14,
) -> Dict:
    """
    Agent 2: FEFO Operations Agent (Human-in-the-Loop).
    Analyzes near-expiry batches against 14-day sales velocity & sibling branch stock,
    then generates executable CreateClearanceVoucher or TransferBatch proposals.
    """
    traces: List[Dict] = []

    velocity_map: Dict[Tuple[int, int], float] = {}
    for sv in sales_velocity:
        key = (int(sv["branch_id"]), int(sv["product_id"]))
        velocity_map[key] = float(sv.get("daily_velocity") or 0.0)

    # Group cross-branch stock by product_id -> list of {branch_id, branch_name, total_stock}
    stock_by_product: Dict[int, List[Dict]] = {}
    for row in cross_branch_stock:
        pid = int(row["product_id"])
        stock_by_product.setdefault(pid, []).append(row)

    existing_clearance_targets = {
        (v.get("branch_id"), v.get("target_product_id"))
        for v in existing_vouchers
        if v.get("target_product_id") is not None
    }

    # Tool 1: scan_near_expiry_batches + Tool 2: analyze_sales_velocity
    analyzed_batches: List[Dict] = []
    for b in near_expiry_batches:
        bid = int(b["branch_id"])
        pid = int(b["product_id"])
        qty_rem = int(b["quantity_remaining"])
        if qty_rem <= 0:
            continue
        days_left = max(1, int(b["days_left"]))
        daily_vel = velocity_map.get((bid, pid), 0.25)
        expected_sell = math.ceil(daily_vel * days_left)
        excess_qty = max(qty_rem - expected_sell, 0)
        # If days_left <= 5 and qty_rem >= 5, still treat at least half of qty as clearance candidate
        if days_left <= 5 and excess_qty == 0 and qty_rem >= 5:
            excess_qty = max(1, qty_rem // 2)

        selling_price = float(b.get("selling_price") or b.get("import_price") or 0)
        import_price = float(b.get("import_price") or 0)
        at_risk_rev = round(excess_qty * selling_price, 0)
        priority = "High" if days_left <= 3 else ("Medium" if days_left <= 7 else "Low")

        analyzed_batches.append(
            {
                **b,
                "days_left": days_left,
                "daily_velocity": round(daily_vel, 2),
                "excess_qty": excess_qty,
                "selling_price": selling_price,
                "import_price": import_price,
                "at_risk_revenue": at_risk_rev,
                "priority": priority,
            }
        )

    analyzed_batches.sort(key=lambda x: (x["days_left"], -x["at_risk_revenue"]))

    traces.append(
        {
            "tool": "scan_near_expiry_batches",
            "summary": f"Quét {len(analyzed_batches)} lô cận date trong cửa sổ {near_expiry_days} ngày tại {scope_label}",
            "resultCount": len(analyzed_batches),
        }
    )
    traces.append(
        {
            "tool": "analyze_sales_velocity",
            "summary": f"Đối chiếu tốc độ bán 14 ngày của {len(velocity_map)} SKU chi nhánh",
            "resultCount": len(velocity_map),
        }
    )

    # Tool 3: compare_cross_branch_stock & Tool 4: generate_fefo_action_plan
    proposals: List[Dict] = []
    date_tag = datetime.utcnow().strftime("%d%m")
    sibling_checks = 0

    for item in analyzed_batches:
        if len(proposals) >= 8:
            break

        bid = int(item["branch_id"])
        pid = int(item["product_id"])
        qty_rem = int(item["quantity_remaining"])
        excess = int(item["excess_qty"])
        days_left = int(item["days_left"])
        selling_price = float(item["selling_price"])
        import_price = float(item["import_price"])

        # Check sibling branch needing stock (stock < 25 and higher velocity)
        siblings = [s for s in stock_by_product.get(pid, []) if int(s["branch_id"]) != bid]
        sibling_checks += len(siblings)
        neediest_sibling = None
        if siblings and excess >= 4 and days_left >= 2:
            siblings_sorted = sorted(
                siblings,
                key=lambda s: (
                    int(s.get("total_stock") or 0),
                    -velocity_map.get((int(s["branch_id"]), pid), 0.0),
                ),
            )
            top_sib = siblings_sorted[0]
            if int(top_sib.get("total_stock") or 0) < 25:
                neediest_sibling = top_sib

        if neediest_sibling is not None:
            transfer_qty = min(excess, max(4, qty_rem // 2))
            saved_rev = round(transfer_qty * selling_price, 0)
            proposals.append(
                {
                    "id": f"TRF-{item['batch_id']}-{neediest_sibling['branch_id']}",
                    "actionType": "TransferBatch",
                    "priority": item["priority"],
                    "title": f"Điều chuyển {transfer_qty} {item['product_name']} sang {neediest_sibling['branch_name']}",
                    "reason": (
                        f"Lô {item['batch_code']} tại {item['branch_name']} còn {qty_rem} đơn vị (HSD {days_left} ngày, "
                        f"dư ~{excess} theo tốc độ {item['daily_velocity']}/ngày), trong khi {neediest_sibling['branch_name']} chỉ còn {neediest_sibling['total_stock']}."
                    ),
                    "estimatedSavedRevenue": saved_rev,
                    "branchId": bid,
                    "branchName": item["branch_name"],
                    "productId": pid,
                    "productName": item["product_name"],
                    "batchId": int(item["batch_id"]),
                    "batchCode": item["batch_code"],
                    "daysLeft": days_left,
                    "quantityRemaining": qty_rem,
                    "suggestedVoucherCode": None,
                    "voucherName": None,
                    "discountPercent": None,
                    "minOrderAmount": None,
                    "usageLimit": None,
                    "validDays": None,
                    "targetBranchId": int(neediest_sibling["branch_id"]),
                    "targetBranchName": neediest_sibling["branch_name"],
                    "transferQuantity": int(transfer_qty),
                }
            )
            if len(proposals) >= 8:
                break

        # Clearance Voucher proposal (protect margin vs ImportPrice)
        if (bid, pid) not in existing_clearance_targets and excess > 0:
            raw_pct = 30 if days_left <= 3 else (25 if days_left <= 6 else (20 if days_left <= 10 else 15))
            if selling_price > 0 and import_price > 0:
                max_safe_pct = max(10, int(math.floor((1.0 - (import_price * 0.95) / selling_price) * 100)))
                discount_pct = min(raw_pct, max(10, max_safe_pct))
            else:
                discount_pct = raw_pct

            voucher_code = f"FEFO{bid}P{pid}D{date_tag}"
            effective_saved = round(excess * selling_price * (1.0 - discount_pct / 100.0), 0)
            proposals.append(
                {
                    "id": f"VCH-{item['batch_id']}",
                    "actionType": "CreateClearanceVoucher",
                    "priority": item["priority"],
                    "title": f"Tạo mã xả kho {voucher_code} (-{discount_pct}%) cho {item['product_name']}",
                    "reason": (
                        f"Lô {item['batch_code']} tại {item['branch_name']} còn {qty_rem} sản phẩm và sẽ hết hạn sau {days_left} ngày. "
                        f"Với tốc độ bán {item['daily_velocity']}/ngày, ước tính tồn dư {excess} sản phẩm; giảm {discount_pct}% vẫn bảo toàn biên giá vốn ({import_price:,.0f}đ)."
                    ),
                    "estimatedSavedRevenue": effective_saved,
                    "branchId": bid,
                    "branchName": item["branch_name"],
                    "productId": pid,
                    "productName": item["product_name"],
                    "batchId": int(item["batch_id"]),
                    "batchCode": item["batch_code"],
                    "daysLeft": days_left,
                    "quantityRemaining": qty_rem,
                    "suggestedVoucherCode": voucher_code,
                    "voucherName": f"Xả kho FEFO {item['product_name']} (-{discount_pct}%)",
                    "discountPercent": float(discount_pct),
                    "minOrderAmount": 0.0,
                    "usageLimit": max(10, qty_rem),
                    "validDays": max(1, min(days_left, 7)),
                    "targetBranchId": None,
                    "targetBranchName": None,
                    "transferQuantity": None,
                }
            )

    traces.append(
        {
            "tool": "compare_cross_branch_stock",
            "summary": f"Đối chiếu tồn kho liên chi nhánh trên {sibling_checks} điểm bán lân cận",
            "resultCount": sibling_checks,
        }
    )
    traces.append(
        {
            "tool": "generate_fefo_action_plan",
            "summary": f"Sinh {len(proposals)} đề xuất hành động phê duyệt trực tiếp",
            "resultCount": len(proposals),
        }
    )

    total_saved = sum(float(p["estimatedSavedRevenue"]) for p in proposals)
    default_summary = (
        f"Phát hiện {len(analyzed_batches)} lô hàng cận date trong vòng {near_expiry_days} ngày tại {scope_label}. "
        f"Agent đã tổng hợp {len(proposals)} phương án xử lý (Voucher xả kho / Điều chuyển liên chi nhánh), "
        f"ước tính thu hồi được {total_saved:,.0f}đ doanh thu rủi ro hủy bỏ."
        if proposals
        else f"Kho tại {scope_label} hiện an toàn: không có lô tồn dư rủi ro cao trong {near_expiry_days} ngày tới."
    )

    model_used = "deterministic-fefo-agent"
    summary_text = default_summary

    # Optional Gemini executive synthesis while keeping verified proposal payloads intact
    if has_valid_gemini_key() and proposals:
        try:
            from google import genai

            api_key, model_name = get_gemini_config()
            client = genai.Client(api_key=api_key)
            proposal_lines = "\n".join(
                f"- [{p['priority']}] {p['title']} (Cứu doanh thu: {p['estimatedSavedRevenue']:,.0f}đ)"
                for p in proposals[:6]
            )
            prompt = (
                f"Bạn là FEFO Operations Agent của chuỗi WinMart Đà Nẵng ({scope_label}).\n"
                f"Đã quét {len(analyzed_batches)} lô cận date ({near_expiry_days} ngày) và lập {len(proposals)} đề xuất:\n"
                f"{proposal_lines}\n"
                f"Tổng doanh thu ước tính cứu được: {total_saved:,.0f} VND.\n"
                "Hãy viết 1 đoạn tóm tắt điều hành súc tích (2-3 câu tiếng Việt), nêu rõ mức độ khẩn cấp và hành động ưu tiên."
            )
            res = client.interactions.create(model=model_name, input=prompt)
            txt = (getattr(res, "output_text", None) or "").strip()
            if txt:
                summary_text = txt
                model_used = model_name
        except Exception:
            pass

    return {
        "summary": summary_text,
        "modelUsed": model_used,
        "toolTraces": traces,
        "proposals": proposals,
    }
