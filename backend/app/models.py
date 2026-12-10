from sqlalchemy import UniqueConstraint

from .extensions import db
from .timeutil import utcnow


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    nickname = db.Column(db.String(50), nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    is_admin = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    in_ranking = db.Column(db.Boolean, nullable=False, default=True)
    must_change_password = db.Column(db.Boolean, nullable=False, default=True)
    balance = db.Column(db.Integer, nullable=False, default=0)
    refill_total = db.Column(db.Integer, nullable=False, default=0)
    token_version = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Team(db.Model):
    __tablename__ = "teams"
    id = db.Column(db.Integer, primary_key=True)
    slug = db.Column(db.String(50), unique=True, nullable=False)
    name = db.Column(db.String(100), nullable=False)
    css_class = db.Column(db.String(50), nullable=False, default="")


class Player(db.Model):
    __tablename__ = "players"
    __table_args__ = (UniqueConstraint("game_type", "team_id", "number"),)
    id = db.Column(db.Integer, primary_key=True)
    game_type = db.Column(db.String(10), nullable=False)
    team_id = db.Column(db.Integer, db.ForeignKey("teams.id"), nullable=False)
    number = db.Column(db.Integer, nullable=False)
    name = db.Column(db.String(100), nullable=False)


class Match(db.Model):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("game_type", "phase", "number"),)
    id = db.Column(db.Integer, primary_key=True)
    game_type = db.Column(db.String(10), nullable=False)
    phase = db.Column(db.String(20), nullable=False)
    number = db.Column(db.Integer, nullable=False)
    starts_at = db.Column(db.DateTime, nullable=False)
    closes_at = db.Column(db.DateTime, nullable=False)
    team_a_id = db.Column(db.Integer, db.ForeignKey("teams.id"), nullable=False)
    team_b_id = db.Column(db.Integer, db.ForeignKey("teams.id"), nullable=False)
    official_url = db.Column(db.String(300))
    status = db.Column(db.String(20), nullable=False, default="scheduled")
    n_battles = db.Column(db.Integer, nullable=False, default=0)
    team_points_a = db.Column(db.Integer)
    team_points_b = db.Column(db.Integer)
    result = db.Column(db.String(10))
    ext_pools = db.Column(db.JSON, nullable=False, default=dict)
    ext_fetched_at = db.Column(db.DateTime)
    final_odds = db.Column(db.JSON)

    team_a = db.relationship("Team", foreign_keys=[team_a_id])
    team_b = db.relationship("Team", foreign_keys=[team_b_id])
    battles = db.relationship("Battle", order_by="Battle.order", cascade="all, delete-orphan", back_populates="match")


class Battle(db.Model):
    __tablename__ = "battles"
    __table_args__ = (UniqueConstraint("match_id", "order"),)
    id = db.Column(db.Integer, primary_key=True)
    match_id = db.Column(db.Integer, db.ForeignKey("matches.id"), nullable=False)
    order = db.Column(db.Integer, nullable=False)
    label = db.Column(db.String(10), nullable=False, default="")
    kind = db.Column(db.String(10), nullable=False, default="single")
    genre = db.Column(db.String(100), nullable=False, default="")
    level = db.Column(db.String(50), nullable=False, default="")
    players_a = db.Column(db.JSON, nullable=False, default=list)
    players_b = db.Column(db.JSON, nullable=False, default=list)
    points_a = db.Column(db.Integer)
    points_b = db.Column(db.Integer)
    result = db.Column(db.String(10))
    played = db.Column(db.Boolean, nullable=False, default=False)

    match = db.relationship("Match", back_populates="battles")


class Bet(db.Model):
    __tablename__ = "bets"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    match_id = db.Column(db.Integer, db.ForeignKey("matches.id"), nullable=False, index=True)
    market = db.Column(db.String(20), nullable=False)
    selection = db.Column(db.String(60), nullable=False)
    stake = db.Column(db.Integer, nullable=False)
    status = db.Column(db.String(20), nullable=False, default="pending")
    odds = db.Column(db.Float)
    payout = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    match = db.relationship("Match")
    user = db.relationship("User")


class LedgerEntry(db.Model):
    __tablename__ = "ledger_entries"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    delta = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(20), nullable=False)
    ref = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class RefillLog(db.Model):
    __tablename__ = "refill_logs"
    __table_args__ = (UniqueConstraint("user_id", "round_key"),)
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    round_key = db.Column(db.String(30), nullable=False)


class Setting(db.Model):
    __tablename__ = "settings"
    key = db.Column(db.String(50), primary_key=True)
    value = db.Column(db.JSON)


class ScrapeStatus(db.Model):
    __tablename__ = "scrape_status"
    source = db.Column(db.String(20), primary_key=True)
    last_run_at = db.Column(db.DateTime)
    last_success_at = db.Column(db.DateTime)
    last_error = db.Column(db.Text)


class Standing(db.Model):
    __tablename__ = "standings"
    game_type = db.Column(db.String(10), primary_key=True)
    rows = db.Column(db.JSON, nullable=False, default=list)
    fetched_at = db.Column(db.DateTime)


class ScheduleCache(db.Model):
    __tablename__ = "schedule_cache"
    id = db.Column(db.Integer, primary_key=True)
    rows = db.Column(db.JSON, nullable=False, default=list)
    fetched_at = db.Column(db.DateTime)


class PrivateCache(db.Model):
    """Display-only bpl-predict data (standings predictions, exacta ranking, history stats)."""
    __tablename__ = "private_cache"
    key = db.Column(db.String(30), primary_key=True)
    data = db.Column(db.JSON, nullable=False)
    fetched_at = db.Column(db.DateTime)


class RankingSnapshot(db.Model):
    __tablename__ = "ranking_snapshots"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    data = db.Column(db.JSON, nullable=False)
