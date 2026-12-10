import math

from .extensions import db
from .models import Setting

DEFAULTS: dict = {
    "starting_points": 10000,
    "refill_threshold": 2000,
    "refill_target": 2000,
    "blend_k": 3000,
    "blend_cap": 0.5,
    "min_odds": 1.05,
    "max_odds": 200.0,
    "min_stake": 100,
    "max_stake": 5000,
    "stake_step": 100,
    "close_offset_minutes": 0,
    "rank_weight_points": 1.0,
    "rank_weight_roi": 1.0,
    "rank_weight_hits": 1.0,
    "official_interval_minutes": 30,
    "private_interval_minutes": 10,
    "season_base_url": "https://p.eagate.573.jp/game/bpl/season6/",
    "season_start_year": 2026,
    "private_base_url": "https://bpl-predict.vercel.app/",
}


def get_setting(key: str):
    if key not in DEFAULTS:
        raise KeyError(key)
    row = db.session.get(Setting, key)
    return DEFAULTS[key] if row is None else row.value


def get_all_settings() -> dict:
    stored = {s.key: s.value for s in Setting.query.all()}
    return {k: stored.get(k, v) for k, v in DEFAULTS.items()}


def _coerce(key: str, value):
    kind = type(DEFAULTS[key])
    try:
        if kind is int:
            if isinstance(value, bool):
                raise ValueError
            if isinstance(value, float) and not value.is_integer():
                raise ValueError
            return int(value)
        if kind is float:
            if isinstance(value, bool):
                raise ValueError
            number = float(value)
            if not math.isfinite(number):
                raise ValueError
            return number
        return str(value)
    except (TypeError, ValueError):
        raise ValueError(f"invalid value for {key}: {value!r}")


def update_settings(changes: dict) -> dict:
    for key in changes:
        if key not in DEFAULTS:
            raise KeyError(key)
    coerced = {k: _coerce(k, v) for k, v in changes.items()}
    for key, value in coerced.items():
        row = db.session.get(Setting, key)
        if row is None:
            db.session.add(Setting(key=key, value=value))
        else:
            row.value = value
    db.session.commit()
    return get_all_settings()
