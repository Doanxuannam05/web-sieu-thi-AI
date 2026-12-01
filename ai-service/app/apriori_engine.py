from typing import Dict, List, Set
import pandas as pd
from mlxtend.preprocessing import TransactionEncoder
from mlxtend.frequent_patterns import apriori, association_rules


def recommend_products(
    cart_product_ids: List[int],
    preference_tags: str,
    historical_baskets: List[List[int]],
    available_products: List[Dict],
    top_k: int = 5,
) -> Dict:
    """
    2-Layer Recommendation Engine:
      - Layer 1: Market Basket Analysis (Apriori via mlxtend) based on cart_product_ids & historical_baskets
      - Layer 2: Personalization & Cold-start based on customer preference_tags
    All outputs are strictly filtered against available_products (real-time branch stock > 0).
    """
    product_map = {p["product_id"]: p for p in available_products if p.get("stock", 0) > 0}
    cart_set: Set[int] = set(cart_product_ids)
    recommendations: Dict[int, Dict] = {}
    used_apriori = False

    # Layer 1: Apriori Market Basket Analysis
    valid_baskets = [list(set(b)) for b in historical_baskets if len(set(b)) >= 2]
    if cart_set and len(valid_baskets) >= 3:
        try:
            te = TransactionEncoder()
            te_ary = te.fit(valid_baskets).transform(valid_baskets)
            df = pd.DataFrame(te_ary, columns=te.columns_)

            frequent_itemsets = apriori(df, min_support=0.1, use_colnames=True)
            if not frequent_itemsets.empty:
                rules = association_rules(
                    frequent_itemsets, metric="confidence", min_threshold=0.25
                )
                if not rules.empty:
                    for _, row in rules.iterrows():
                        antecedents = set(row["antecedents"])
                        consequents = set(row["consequents"])
                        if antecedents.issubset(cart_set) or len(antecedents.intersection(cart_set)) > 0:
                            overlap_ratio = len(antecedents.intersection(cart_set)) / max(len(antecedents), 1)
                            score = float(row["confidence"]) * float(row["lift"]) * overlap_ratio
                            for pid in consequents:
                                if pid in cart_set or pid not in product_map:
                                    continue
                                if pid not in recommendations or score > recommendations[pid]["score"]:
                                    prod = product_map[pid]
                                    recommendations[pid] = {
                                        "productId": pid,
                                        "name": prod["name"],
                                        "price": prod["price"],
                                        "unit": prod["unit"],
                                        "stockAvailable": prod["stock"],
                                        "reason": f"Thường được mua kèm (Độ tin cậy {row['confidence']*100:.0f}%, Lift {row['lift']:.2f})",
                                        "score": round(score, 4),
                                    }
                                    used_apriori = True
        except Exception:
            # Gracefully fall through to Layer 2 if sparse baskets cause edge cases
            pass

    # Layer 2: Cold-start & Personalization by preference tags
    tags = [t.strip().lower() for t in (preference_tags or "").split(",") if t.strip()]
    if len(recommendations) < top_k:
        candidates = []
        for pid, prod in product_map.items():
            if pid in cart_set or pid in recommendations:
                continue
            prod_tags = (prod.get("tags") or "").lower()
            matched_tags = [t for t in tags if t in prod_tags]
            tag_score = len(matched_tags) * 0.5 + min(prod.get("stock", 0) / 100.0, 0.3)
            reason = (
                f"Phù hợp thẻ nhu cầu: {', '.join(matched_tags)}"
                if matched_tags
                else "Sản phẩm tươi mới đang có sẵn tại chi nhánh"
            )
            candidates.append(
                {
                    "productId": pid,
                    "name": prod["name"],
                    "price": prod["price"],
                    "unit": prod["unit"],
                    "stockAvailable": prod["stock"],
                    "reason": reason,
                    "score": round(tag_score, 4),
                }
            )
        candidates.sort(key=lambda x: x["score"], reverse=True)
        for c in candidates:
            if len(recommendations) >= top_k:
                break
            recommendations[c["productId"]] = c

    sorted_recs = sorted(recommendations.values(), key=lambda x: x["score"], reverse=True)[:top_k]

    if used_apriori and tags:
        strategy = "Hybrid (Apriori Market Basket + Personalization)"
    elif used_apriori:
        strategy = "Apriori Market Basket Analysis"
    elif tags:
        strategy = "Cold-Start Personalization"
    else:
        strategy = "In-Stock Popularity"

    return {
        "strategy": strategy,
        "recommendations": sorted_recs,
    }
