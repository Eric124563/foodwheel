"""篩選邏輯自我檢查：python test_main.py"""
import asyncio

from fastapi import HTTPException

from main import SearchRequest, apply_filters, distance_m, fetch_type, pages_for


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

# 呼叫預算：1~2 種翻 3 頁、3 種翻 2 頁、4 種以上每種 1 頁
assert [pages_for(n) for n in (1, 2, 3, 4, 13)] == [3, 3, 2, 1, 1]


# 快取：同地點同類型第二次不呼叫 Google；429 轉成清楚的訊息
class FakeResponse:
    def __init__(self, status, data):
        self.status_code, self._data, self.text = status, data, str(data)

    def json(self):
        return self._data


class FakeClient:
    def __init__(self, status=200):
        self.calls, self.status = 0, status

    async def post(self, url, json):
        self.calls += 1
        self.body = json
        return FakeResponse(self.status, {"places": [{"id": "x"}]})


client = FakeClient()
req = SearchRequest(lat=24.968, lng=121.195)
assert asyncio.run(fetch_type(client, req, "restaurant", 3)) == [{"id": "x"}]
asyncio.run(fetch_type(client, req, "restaurant", 3))
assert client.calls == 1
assert client.body["includedType"] == "restaurant"

# 小吃、早餐店只用關鍵字查，不限 Google 類型
asyncio.run(fetch_type(client, req, "小吃", 1))
assert client.body["textQuery"] == "小吃" and "includedType" not in client.body

try:
    asyncio.run(fetch_type(FakeClient(429), SearchRequest(lat=1, lng=1), "restaurant", 1))
    raise AssertionError("應該要丟出 429")
except HTTPException as e:
    assert e.status_code == 429 and "配額" in e.detail
print("all tests passed")
