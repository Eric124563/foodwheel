"""篩選邏輯自我檢查：python test_main.py"""
from main import SearchRequest, apply_filters, distance_m


def shop(id, distance, **kw):
    base = dict(id=id, distance=distance, price=2, open_now=True, rating=4.2, reviews=100,
                dineIn=True, takeout=True, delivery=False)
    return {**base, **kw}


# 台北車站 → 台北 101 約 5.3 km
assert 5000 < distance_m(25.0478, 121.5170, 25.0340, 121.5645) < 5600

shops = [
    shop("near", 100),
    shop("far", 900),                       # 超出 500m
    shop("closed", 200, open_now=False),
    shop("cheap", 300, price=1),
    shop("bad", 150, rating=3.1),
    shop("few", 120, reviews=3),
    shop("noprice", 250, price=None),
    shop("ate", 50),
]
req = SearchRequest(lat=0, lng=0)  # 預設 500m、不設條件
assert [p["id"] for p in apply_filters(shops, req)] == ["ate", "near", "few", "bad", "closed", "noprice", "cheap"]

req = SearchRequest(lat=0, lng=0, price_levels=[2], open_now=True, min_rating=4, min_reviews=10,
                    dine_mode="takeout", exclude_ids=["ate"])
assert [p["id"] for p in apply_filters(shops, req)] == ["near"]

assert apply_filters(shops, SearchRequest(lat=0, lng=0, dine_mode="delivery")) == []
print("all tests passed")
