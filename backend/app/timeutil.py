from datetime import datetime, timedelta, timezone

JST_OFFSET = timedelta(hours=9)


def utcnow() -> datetime:
    """Current time as naive UTC (the storage convention for all datetimes)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def jst_to_utc(dt_naive_jst: datetime) -> datetime:
    return dt_naive_jst - JST_OFFSET


def infer_year(month: int, season_start_year: int) -> int:
    """A season runs from summer into the next year: Jul-Dec is the start year, Jan-Jun the next."""
    return season_start_year if month >= 7 else season_start_year + 1


def iso_z(dt: datetime | None) -> str | None:
    return None if dt is None else dt.replace(microsecond=0).isoformat() + "Z"
