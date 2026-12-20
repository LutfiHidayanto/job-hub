"""Exchange rates (IDR per unit of each currency) and salary conversion."""

import httpx

RATES_URL = "https://api.frankfurter.dev/v1/latest?from=USD"

_PER_MONTH = {
    "year": 1 / 12,
    "month": 1.0,
    "week": 52 / 12,
    "day": 260 / 12,
    "hour": 2080 / 12,
}
_ALIASES = {"annual": "year", "yearly": "year", "monthly": "month", "hourly": "hour"}


def fetch_rates(client: httpx.Client) -> dict[str, float]:
    response = client.get(RATES_URL)
    response.raise_for_status()
    per_usd = response.json()["rates"]
    idr = float(per_usd["IDR"])
    return {"USD": idr} | {code: idr / float(rate) for code, rate in per_usd.items() if rate}


def monthly_idr(
    low: float | None,
    high: float | None,
    currency: str | None,
    period: str | None,
    rates: dict[str, float],
) -> int | None:
    """Midpoint of the range as monthly IDR, or None when it can't be known."""
    amounts = [a for a in (low, high) if a and a > 0]  # feeds use 0 for "not given"
    rate = rates.get((currency or "").upper())
    period = (period or "").lower()
    per_month = _PER_MONTH.get(_ALIASES.get(period, period))
    if not amounts or rate is None or per_month is None:
        return None
    return round(sum(amounts) / len(amounts) * per_month * rate)
