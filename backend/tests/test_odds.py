from app.odds import exacta_selections, market_selections, mixed_odds

ABD = ["a", "draw", "b"]
KW = dict(k=3000, cap=0.5, min_odds=1.05, max_odds=200.0)


def test_spec_example():
    odds = mixed_odds({"a": 20, "draw": 20, "b": 60}, {"a": 80, "b": 20}, ABD,
                      k=0, cap=0.3, min_odds=1.05, max_odds=200.0)
    assert odds == {"a": 2.63, "draw": 7.14, "b": 2.08}


def test_no_our_bets_uses_ext():
    assert mixed_odds({"a": 1, "draw": 1, "b": 2}, {}, ABD, **KW) == {"a": 4.0, "draw": 4.0, "b": 2.0}


def test_both_empty_uniform():
    assert mixed_odds({}, {}, ABD, **KW) == {"a": 3.0, "draw": 3.0, "b": 3.0}


def test_exacta_uniform_27():
    sels = exacta_selections(3)
    assert len(sels) == 27 and sels[0] == "a/a/a" and sels[-1] == "b/b/b"
    assert set(mixed_odds({}, {}, sels, **KW).values()) == {27.0}


def test_zero_share_hits_max():
    assert mixed_odds({"a": 10, "b": 10}, {}, ABD, **KW)["draw"] == 200.0


def test_weight_from_k():
    odds = mixed_odds({"a": 1, "draw": 1, "b": 2}, {"a": 100}, ABD, k=100, cap=0.9, min_odds=1.05, max_odds=200.0)
    assert odds["a"] == round(1 / (0.5 * 0.25 + 0.5), 2) == 1.6


def test_min_odds_clamp():
    odds = mixed_odds({"a": 1000}, {}, ABD, k=3000, cap=0.5, min_odds=1.05, max_odds=200.0)
    assert odds["a"] == 1.05


def test_market_selections():
    assert market_selections("team", 3) == ABD
    assert market_selections("battle:2", 3) == ABD
    assert len(market_selections("exacta", 4)) == 81
