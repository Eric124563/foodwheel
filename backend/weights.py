"""情境感知 + 權重計算（沿用組員 Streamlit 版的規則，改成替「餐廳」算權重）。

每家餐廳先用店名 / Google 類型判斷是哪種料理（cuisine_of），
再依天氣、時段、心情快問、最近吃過的紀錄連續相乘出權重（weigh），權重越大轉盤上的格子越大。
"""
import time
from datetime import datetime
from zoneinfo import ZoneInfo

import httpx

TZ = ZoneInfo("Asia/Taipei")
CACHE_SECONDS = 600

# 心情快問：(題目, 答案, 料理, 倍數, 原因)
MOOD = [
    ("rush", "很趕", "便當 滷肉飯 水餃 漢堡", 1.8, "趕時間，出餐快"),
    ("rush", "很趕", "火鍋 鐵板燒", 0.4, "趕時間，太花時間"),
    ("rush", "不趕", "火鍋 鐵板燒 早午餐", 1.5, "有空慢慢吃"),
    ("feel", "熱呼呼", "火鍋 牛肉麵 拉麵", 1.8, "想吃熱的"),
    ("feel", "清爽", "壽司 早午餐 素食 泰式料理", 1.8, "想吃清爽"),
    ("feel", "清爽", "火鍋", 0.5, "火鍋不夠清爽"),
    ("budget", "省一點", "滷肉飯 便當 水餃", 1.8, "想省錢"),
    ("budget", "省一點", "鐵板燒 火鍋 壽司", 0.6, "想省錢，價位偏高"),
    ("budget", "吃好點", "鐵板燒 火鍋 壽司 韓式料理", 1.5, "今天吃好一點"),
]

# 模擬模式：(氣溫, 下雨, 時)，拍影片時不用等真的下雨
SCENES = {"rain_dinner": (18, True, 18), "hot_noon": (33, False, 12)}

# 店名關鍵字 → 料理（先比對店名，比 Google 類型準）
NAME_KEYWORDS = [
    ("牛肉麵", "牛肉麵"), ("滷肉飯", "滷肉飯"), ("魯肉飯", "滷肉飯"), ("水餃", "水餃"), ("餃子", "水餃"),
    ("便當", "便當"), ("自助餐", "便當"), ("快餐", "便當"), ("飯包", "便當"),
    ("火鍋", "火鍋"), ("鍋物", "火鍋"), ("鍋", "火鍋"), ("麻辣", "火鍋"), ("涮涮", "火鍋"),
    ("拉麵", "拉麵"), ("ラーメン", "拉麵"), ("壽司", "壽司"), ("咖哩", "咖哩飯"), ("義大利麵", "義大利麵"),
    ("義麵", "義大利麵"), ("披薩", "義大利麵"), ("Pizza", "義大利麵"), ("漢堡", "漢堡"), ("Burger", "漢堡"), ("堡", "漢堡"), ("麥當勞", "漢堡"), ("肯德基", "漢堡"), ("摩斯", "漢堡"),
    ("早午餐", "早午餐"), ("早餐", "早午餐"), ("鐵板燒", "鐵板燒"), ("素食", "素食"), ("蔬食", "素食"),
    ("咖啡", "咖啡廳"), ("韓式", "韓式料理"), ("韓國", "韓式料理"), ("泰式", "泰式料理"),
]
# Google 類型 → 料理
TYPE_CUISINE = {
    "hot_pot_restaurant": "火鍋", "ramen_restaurant": "拉麵", "sushi_restaurant": "壽司",
    "brunch_restaurant": "早午餐", "breakfast_restaurant": "早午餐", "cafe": "咖啡廳", "coffee_shop": "咖啡廳",
    "hamburger_restaurant": "漢堡", "korean_restaurant": "韓式料理",
    "thai_restaurant": "泰式料理", "vegetarian_restaurant": "素食", "vegan_restaurant": "素食",
    "italian_restaurant": "義大利麵", "pizza_restaurant": "義大利麵", "dumpling_restaurant": "水餃",
    "japanese_curry_restaurant": "咖哩飯",
}

_weather: dict[tuple, tuple[float, tuple]] = {}


def cuisine_of(name: str, primary_type: str | None) -> str:
    """判斷餐廳屬於哪種料理；判斷不出來回傳空字串（權重維持 1）。"""
    for keyword, cuisine in NAME_KEYWORDS:
        if keyword in name:
            return cuisine
    return TYPE_CUISINE.get(primary_type or "", "")


async def fetch_weather(lat: float, lng: float) -> tuple[float | None, bool]:
    """Open-Meteo 免金鑰即時天氣，回傳 (氣溫, 是否下雨)；同一區 600 秒內用快取，失敗回傳 (None, False)。"""
    key = (round(lat, 2), round(lng, 2))
    hit = _weather.get(key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get("https://api.open-meteo.com/v1/forecast", params={
                "latitude": key[0], "longitude": key[1], "current": "temperature_2m,precipitation"})
        r.raise_for_status()
        c = r.json()["current"]
        result = (c["temperature_2m"], c["precipitation"] > 0)
    except (httpx.HTTPError, KeyError, ValueError):
        return None, False
    if len(_weather) > 1000:
        _weather.clear()
    _weather[key] = (time.time(), result)
    return result


def weigh(item: str, shop_id: str, temp, rain: bool, hour: int, answers: dict, log: list) -> tuple[float, list[str]]:
    """回傳 (權重, 原因清單)。符合多項條件會連續相乘；規則是自己訂的，可直接修改。"""
    w, why = 1.0, []

    def add(names, m, text):
        nonlocal w
        if item in names.split():
            w *= m
            why.append(text)

    if rain:
        add("火鍋 牛肉麵 拉麵", 2, "下雨想喝熱湯")
    elif temp is not None and temp < 20:
        add("火鍋 牛肉麵 拉麵", 1.5, "天冷想吃熱的")
    if temp is not None and temp >= 28:
        add("火鍋", 0.5, "天氣太熱")
        add("壽司 早午餐 咖啡廳", 1.8, "天熱吃清爽點")
    if hour < 11:
        add("早午餐", 3, "早餐時段")
    elif hour < 14:
        add("便當 滷肉飯 水餃", 1.5, "午餐要快")
    elif hour < 17:
        add("咖啡廳", 2, "下午茶時間")
    elif hour < 21:
        add("火鍋 鐵板燒", 1.3, "晚餐吃豐盛點")
    for q, a, names, m, text in MOOD:
        if answers.get(q) == a:
            add(names, m, text)

    # 防吃膩：同一家店今天/昨天吃過 30%、2~3 天前 60%
    dates = [d for sid, d in log if sid == shop_id]
    if dates:
        days = (datetime.now(TZ).date() - datetime.fromisoformat(max(dates)).astimezone(TZ).date()).days
        if days <= 1:
            w *= 0.3
            why.append("昨天吃過" if days else "今天吃過")
        elif days <= 3:
            w *= 0.6
            why.append(f"{days} 天前吃過")
    return w, why
