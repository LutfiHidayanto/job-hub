import httpx
import pytest

from jobhub_ingest.money import fetch_rates, monthly_idr

RATES = {"USD": 18000.0, "EUR": 20000.0}


def test_rates_are_idr_per_unit():
    body = {"base": "USD", "rates": {"IDR": 18000, "EUR": 0.9}}
    client = httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(200, json=body)))
    rates = fetch_rates(client)
    assert rates["USD"] == 18000
    assert rates["IDR"] == 1
    assert rates["EUR"] == pytest.approx(20000)


def test_rate_errors_raise():
    client = httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(500)))
    with pytest.raises(httpx.HTTPStatusError):
        fetch_rates(client)


@pytest.mark.parametrize(
    ("low", "high", "currency", "period", "expected"),
    [
        (60000, 120000, "usd", "year", 135_000_000),
        (1000, None, "EUR", "month", 20_000_000),
        (0, 2000, "USD", "month", 36_000_000),
        (10, 10, "USD", "hour", 31_200_000),
        (0, 0, "USD", "year", None),
        (1000, 2000, "XXX", "year", None),
        (1000, 2000, "USD", None, None),
    ],
)
def test_monthly_idr(low, high, currency, period, expected):
    assert monthly_idr(low, high, currency, period, RATES) == expected


@pytest.mark.parametrize(
    "alias, period",
    [("annual", "year"), ("yearly", "year"), ("monthly", "month"), ("Hourly", "hour")],
)
def test_feed_period_names(alias, period):
    rates = {"USD": 16000.0}
    assert monthly_idr(100, 100, "USD", alias, rates) == monthly_idr(100, 100, "USD", period, rates)
