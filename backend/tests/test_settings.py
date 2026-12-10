import pytest

from app.settings_store import get_all_settings, get_setting, update_settings


def test_defaults(app):
    assert get_setting("refill_target") == 2000
    assert get_all_settings()["season_start_year"] == 2026


def test_update_settings_coerces(app):
    assert update_settings({"blend_cap": "0.4"})["blend_cap"] == 0.4
    assert get_setting("blend_cap") == 0.4


def test_update_unknown_key_raises(app):
    with pytest.raises(KeyError):
        update_settings({"nope": 1})


def test_update_bad_value_raises(app):
    with pytest.raises(ValueError):
        update_settings({"min_stake": "abc"})


def test_non_finite_floats_rejected(app):
    for bad in ("nan", "inf", "-inf", float("nan")):
        with pytest.raises(ValueError):
            update_settings({"blend_cap": bad})


def test_stake_step_default(app):
    assert get_setting("stake_step") == 100
