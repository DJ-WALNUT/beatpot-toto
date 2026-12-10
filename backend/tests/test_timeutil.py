from datetime import datetime

from app.timeutil import infer_year, jst_to_utc, utcnow


def test_infer_year():
    assert infer_year(12, 2026) == 2026
    assert infer_year(1, 2026) == 2027


def test_jst_to_utc():
    assert jst_to_utc(datetime(2026, 12, 16, 20, 0)) == datetime(2026, 12, 16, 11, 0)


def test_utcnow_naive():
    assert utcnow().tzinfo is None
