from datetime import datetime

from app.extensions import db
from app.models import Battle, Bet, Match, Team, User
from app.services import sync
from app.services.betting import place_bet
from app.services.closing import close_due_matches
from app.services.settlement import resettle_match, settle_match, void_match
from tests.conftest import make_user
from tests.helpers import make_fake_fetch, make_open_match

NOW = datetime(2026, 12, 10, 12, 0)


def _closed_with_bets(bets, ext_pools=None):
    """bets: list of (user, market, selection, stake). Returns closed match."""
    m = make_open_match(NOW, ext_pools=ext_pools)
    placed = [place_bet(u, m.id, market, sel, stake, NOW) for u, market, sel, stake in bets]
    close_due_matches(m.closes_at)
    db.session.refresh(m)
    return m, placed


def _set_results(m, battle_results, team_result):
    for battle, result in zip(m.battles, battle_results):
        if result is None:
            battle.played, battle.result = False, None
        else:
            battle.played, battle.result = True, result
    m.result = team_result
    db.session.commit()


def _force_odds(bet, odds):
    bet.odds = odds
    db.session.commit()


def test_settle_team_win(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "team", "a", 1000)])
    _force_odds(bet, 2.5)
    _set_results(m, ["a", "a", "b"], "a")
    assert settle_match(m.id) == 1
    db.session.refresh(u)
    db.session.refresh(bet)
    assert (bet.status, bet.payout) == ("won", 2500)
    assert u.balance == 10000 - 1000 + 2500
    assert db.session.get(Match, m.id).status == "settled"


def test_settle_loss(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "battle:1", "b", 1000)])
    _set_results(m, ["a", "a", "b"], "a")
    settle_match(m.id)
    db.session.refresh(bet)
    db.session.refresh(u)
    assert (bet.status, bet.payout, u.balance) == ("lost", 0, 9000)


def test_settle_battle_unplayed_refund(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "battle:3", "a", 1000)])
    _set_results(m, ["a", "a", None], "a")
    settle_match(m.id)
    db.session.refresh(bet)
    db.session.refresh(u)
    assert bet.status == "refunded" and u.balance == 10000


def test_settle_exacta_count_mismatch_refund(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "exacta", "a/a/a", 1000)])
    _set_results(m, ["a", "a", None], "a")
    settle_match(m.id)
    db.session.refresh(bet)
    assert bet.status == "refunded"


def test_settle_exacta_win(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "exacta", "b/a/a", 1000)])
    _force_odds(bet, 13.43)
    _set_results(m, ["b", "a", "a"], "a")
    settle_match(m.id)
    db.session.refresh(bet)
    assert (bet.status, bet.payout) == ("won", 13430)


def test_settle_requires_result(app):
    u = make_user("alice")
    m, _ = _closed_with_bets([(u, "team", "a", 1000)])
    assert settle_match(m.id) == 0
    assert db.session.get(Match, m.id).status == "closed"


def test_settle_twice_no_double_pay(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "team", "a", 1000)])
    _force_odds(bet, 2.0)
    _set_results(m, ["a", "a", "a"], "a")
    settle_match(m.id)
    assert settle_match(m.id) == 0
    db.session.refresh(u)
    assert u.balance == 11000


def test_resettle_after_correction(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "team", "a", 1000)])
    _force_odds(bet, 2.5)
    _set_results(m, ["a", "a", "a"], "a")
    settle_match(m.id)
    _set_results(m, ["b", "b", "b"], "b")
    resettle_match(m.id)
    db.session.refresh(bet)
    db.session.refresh(u)
    assert bet.status == "lost" and bet.payout == 0
    assert u.balance == 9000
    assert db.session.get(Match, m.id).status == "settled"


def test_resettle_can_go_negative(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "team", "a", 1000)])
    _force_odds(bet, 3.0)
    _set_results(m, ["a", "a", "a"], "a")
    settle_match(m.id)
    user = db.session.get(User, u.id)
    user.balance = 100  # spent the winnings elsewhere
    db.session.commit()
    _set_results(m, ["b", "b", "b"], "b")
    resettle_match(m.id)
    db.session.refresh(user)
    assert user.balance == 100 - 3000


def test_void_refunds_all(app):
    u = make_user("alice")
    v = make_user("bob")
    m, bets = _closed_with_bets([(u, "team", "a", 1000), (v, "exacta", "a/b/a", 500)])
    void_match(m.id)
    assert {b.status for b in Bet.query.all()} == {"refunded"}
    assert (db.session.get(User, u.id).balance, db.session.get(User, v.id).balance) == (10000, 10000)
    assert db.session.get(Match, m.id).status == "void"


def test_void_after_settle_reverses_first(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "team", "a", 1000)])
    _force_odds(bet, 2.0)
    _set_results(m, ["a", "a", "a"], "a")
    settle_match(m.id)
    void_match(m.id)
    assert db.session.get(User, u.id).balance == 10000


def test_sync_settles_when_results_appear(app, monkeypatch):
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch())
    sh = Team(slug="silkhat", name="SILK HAT", css_class="team-sh")
    av = Team(slug="apina_vrames", name="APINA VRAMeS", css_class="team-av")
    db.session.add_all([sh, av])
    db.session.flush()
    m = Match(game_type="ddr", phase="regular", number=3, starts_at=datetime(2026, 12, 9, 11),
              closes_at=datetime(2026, 12, 9, 11), team_a_id=sh.id, team_b_id=av.id, status="closed",
              n_battles=3, ext_pools={}, final_odds={"team": {"a": 2.0, "draw": 5.0, "b": 3.0}})
    for order in (1, 2, 3):
        m.battles.append(Battle(order=order, label=str(order)))
    db.session.add(m)
    u = make_user("alice", balance=9000)
    bet = Bet(user_id=u.id, match=m, market="team", selection="a", stake=1000, status="pending", odds=2.0)
    db.session.add(bet)
    db.session.commit()

    sync.sync_official(datetime(2026, 12, 10))
    db.session.refresh(bet)
    assert (bet.status, bet.payout) == ("won", 2000)
    assert db.session.get(Match, m.id).status == "settled"


def test_payout_floor_is_float_safe(app):
    u = make_user("alice")
    m, (bet,) = _closed_with_bets([(u, "team", "a", 100)])
    _force_odds(bet, 1.15)  # 100 * 1.15 == 114.99999999999999 in binary floating point
    _set_results(m, ["a", "a", "a"], "a")
    settle_match(m.id)
    db.session.refresh(bet)
    assert bet.payout == 115
