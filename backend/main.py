"""美食輪盤後端：向 Google Places API (New) 查附近餐廳，再用 Python 依使用者條件篩選。

執行：
    set GOOGLE_PLACES_API_KEY=你的金鑰
    uvicorn main:app --host 0.0.0.0 --port 8000
"""
import asyncio
import math
import os
import time
from datetime import datetime
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from weights import SCENES, TZ, cuisine_of, fetch_weather, weigh

PLACES_URL = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = ",".join([
    "places.id", "places.displayName", "places.location", "places.formattedAddress",
    "places.rating", "places.userRatingCount", "places.priceLevel",
    "places.currentOpeningHours.openNow", "places.dineIn", "places.takeout",
    "places.delivery", "places.primaryType", "places.primaryTypeDisplayName", "places.googleMapsUri",
    "nextPageToken",
])
MAX_PAGES = 3  # Google 每次查詢最多 3 頁 × 20 筆 = 60 筆
MAX_CALLS = 6  # 每次搜尋的 Google 呼叫預算（選很多種類時每種至少還是 1 次）
CACHE_SECONDS = 600

# 每個類型搭配的中文關鍵字。實測台北車站 1km：日式用「餐廳」只查到 4 家、用「日式料理」查到 54 家
TYPE_QUERIES = {
    "restaurant": "餐廳",
    "chinese_restaurant": "中式料理",
    "japanese_restaurant": "日式料理",
    "korean_restaurant": "韓式料理",
    "thai_restaurant": "泰式料理",
    "vietnamese_restaurant": "越南料理",
    "italian_restaurant": "義式料理",
    "american_restaurant": "美式餐廳",
    "ramen_restaurant": "拉麵",
    "yakiniku_restaurant": "燒肉",
    "fast_food_restaurant": "速食",
    "brunch_restaurant": "早午餐",
    "cafe": "咖啡廳",
    "vegetarian_restaurant": "素食",
}

# 沒選食物種類時查這些。小吃、早餐店在 Google 上的分類很雜，所以不限類型、只用關鍵字查
KEYWORD_ONLY = ["小吃", "早餐店"]
DEFAULT_TYPES = ["restaurant", "fast_food_restaurant", *KEYWORD_ONLY]

# Google 的價位代碼 → 1~4 級（$ ~ $$$$）
PRICE_LEVELS = {
    "PRICE_LEVEL_FREE": 0,
    "PRICE_LEVEL_INEXPENSIVE": 1,
    "PRICE_LEVEL_MODERATE": 2,
    "PRICE_LEVEL_EXPENSIVE": 3,
    "PRICE_LEVEL_VERY_EXPENSIVE": 4,
}


class SearchRequest(BaseModel):
    """App 送來的搜尋條件。Field(ge=, le=) 會自動檢查範圍，不合法的請求直接回 422，不會打到 Google。"""
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    radius: int = Field(500, ge=100, le=5000)              # 公尺，預設 500m
    food_types: list[str] = []                             # Google 類型，例如 japanese_restaurant；空 = 全部餐廳
    price_levels: list[int] = []                           # 1~4；空 = 不限
    open_now: bool = False                                 # ① 現在營業中
    min_rating: float = Field(0, ge=0, le=5)               # ② 最低星等
    min_reviews: int = Field(0, ge=0)                      # ③ 評論數下限
    dine_mode: Literal["any", "dineIn", "takeout", "delivery"] = "any"  # ④ 用餐方式
    exclude_ids: list[str] = []                            # ⑤ 排除清單（app 端記錄的 place id）
    # 情境感知 + 心情快問 + 飲食紀錄：只影響轉盤格子大小，不會篩掉店
    scene: Literal["real", "rain_dinner", "hot_noon"] = "real"  # 模擬模式
    mood: dict[str, str] = {}                              # {"rush": "很趕", "feel": "清爽", "budget": "省一點"}
    history: list[tuple[str, str]] = Field([], max_length=100)  # [(place id, ISO 時間)]


app = FastAPI(title="美食輪盤 API")


def distance_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Haversine 公式：兩個經緯度之間的地表距離（公尺）。"""
    r = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def simplify(place: dict, lat: float, lng: float) -> dict:
    """把 Google 回傳的巢狀資料整理成 app 好用的扁平格式。"""
    loc = place.get("location", {})
    return {
        "id": place["id"],
        "name": place.get("displayName", {}).get("text", "（無名稱）"),
        "address": place.get("formattedAddress", ""),
        "lat": loc.get("latitude"),
        "lng": loc.get("longitude"),
        "distance": round(distance_m(lat, lng, loc.get("latitude", lat), loc.get("longitude", lng))),
        "rating": place.get("rating"),
        "reviews": place.get("userRatingCount", 0),
        "price": PRICE_LEVELS.get(place.get("priceLevel")),  # None = Google 沒有價位資料
        "open_now": place.get("currentOpeningHours", {}).get("openNow"),
        "dineIn": place.get("dineIn"),
        "takeout": place.get("takeout"),
        "delivery": place.get("delivery"),
        "category": place.get("primaryTypeDisplayName", {}).get("text", ""),
        "cuisine": cuisine_of(place.get("displayName", {}).get("text", ""), place.get("primaryType")),
        "maps_url": place.get("googleMapsUri", ""),
    }


def apply_filters(places: list[dict], req: SearchRequest) -> list[dict]:
    """依使用者條件篩選，再依距離由近到遠排序。缺資料的店在該條件有設定時會被排除。"""
    excluded = set(req.exclude_ids)
    out = []
    for p in places:
        if p["id"] in excluded or p["distance"] > req.radius:
            continue
        if req.price_levels and p["price"] not in req.price_levels:
            continue
        if req.open_now and p["open_now"] is not True:
            continue
        if req.min_rating and (p["rating"] or 0) < req.min_rating:
            continue
        if p["reviews"] < req.min_reviews:
            continue
        if req.dine_mode != "any" and p[req.dine_mode] is not True:
            continue
        out.append(p)
    return sorted(out, key=lambda p: p["distance"])


def pages_for(type_count: int) -> int:
    """每次搜尋最多呼叫 Google 約 MAX_CALLS 次：選越多種類，每種翻越少頁（至少 1 頁）。"""
    return max(1, min(MAX_PAGES, MAX_CALLS // type_count))


# 同一地點、範圍、類型 10 分鐘內重查直接用快取；只改價位/星等等篩選完全不會再呼叫 Google
# shortcut: 存在記憶體，Render 重啟就清空、多台機器不共用；要長期省配額再換 Redis 之類
_cache: dict[tuple, tuple[float, list[dict]]] = {}


async def fetch_type(client: httpx.AsyncClient, req: SearchRequest, included_type: str, pages: int) -> list[dict]:
    """查單一餐廳類型，最多翻 pages 頁。"""
    key = (included_type, round(req.lat, 3), round(req.lng, 3), req.radius, pages)  # 0.001 度約 100 公尺
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    # Text Search 只能用矩形做硬限制：取圓的外接矩形，角落多出來的店後面再用 distance_m 過濾
    dlat = req.radius / 111320
    dlng = req.radius / (111320 * math.cos(math.radians(req.lat)))
    body = {
        "textQuery": TYPE_QUERIES.get(included_type, included_type),
        "languageCode": "zh-TW",
        "pageSize": 20,
        "locationRestriction": {"rectangle": {
            "low": {"latitude": req.lat - dlat, "longitude": req.lng - dlng},
            "high": {"latitude": req.lat + dlat, "longitude": req.lng + dlng},
        }},
    }
    if included_type not in KEYWORD_ONLY:
        body |= {"includedType": included_type, "strictTypeFiltering": True}
    places = []
    for _ in range(pages):
        r = await client.post(PLACES_URL, json=body)
        if r.status_code == 429:
            raise HTTPException(429, "今天的 Google 查詢次數已用完。請明天再試，或到 Google Cloud 提高 Places API 的每日配額。")
        if r.status_code != 200:
            raise HTTPException(502, f"Google Places 錯誤：{r.text[:300]}")
        data = r.json()
        places += data.get("places", [])
        if "nextPageToken" not in data:
            break
        body["pageToken"] = data["nextPageToken"]
    if len(_cache) > 1000:  # 避免免費方案的記憶體被塞爆
        _cache.clear()
    _cache[key] = (time.time(), places)
    return places


@app.post("/search")
async def search(req: SearchRequest) -> dict:
    """主要 API：查附近餐廳 → 去重複 → 篩選 → 依情境算權重，回傳給 App 畫轉盤。"""
    key = os.environ.get("GOOGLE_PLACES_API_KEY")
    if not key:
        raise HTTPException(500, "伺服器沒有設定 GOOGLE_PLACES_API_KEY")
    headers = {"X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK}
    types = req.food_types or DEFAULT_TYPES
    async with httpx.AsyncClient(headers=headers, timeout=15) as client:
        # 預設搜尋要盡量找齊，每種都翻滿（最多 12 次呼叫）；有選種類才套用呼叫預算
        pages = pages_for(len(types)) if req.food_types else MAX_PAGES
        results = await asyncio.gather(*(fetch_type(client, req, t, pages) for t in types))
    # 不同類型可能查到同一家店，用 id 去除重複
    unique = {p["id"]: simplify(p, req.lat, req.lng) for batch in results for p in batch}
    restaurants = apply_filters(list(unique.values()), req)

    # 取得情境 → 計算權重
    if req.scene in SCENES:
        temp, rain, hour = SCENES[req.scene]
    else:
        temp, rain = await fetch_weather(req.lat, req.lng)
        hour = datetime.now(TZ).hour
    for p in restaurants:
        p["weight"], p["why"] = weigh(p["cuisine"], p["id"], temp, rain, hour, req.mood, req.history)
    return {"count": len(restaurants), "restaurants": restaurants,
            "context": {"temp": temp, "rain": rain, "hour": hour}}


@app.get("/")
def health() -> dict:
    """健康檢查：Render 定期呼叫，確認伺服器還活著。"""
    return {"ok": True}
