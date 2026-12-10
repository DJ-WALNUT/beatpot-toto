from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy import event

from .config import load_config
from . import models  # noqa: F401  (registers tables)
from .extensions import db


def create_app(config_overrides: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.update(load_config())
    if config_overrides:
        app.config.update(config_overrides)
    if not app.config.get("TESTING") and len(app.config.get("SECRET_KEY") or "") < 32:
        raise RuntimeError("SECRET_KEY must be set to a random string of at least 32 characters")

    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        expose_headers=["Content-Type", "Authorization"],
        allow_headers=["Content-Type", "Authorization"],
    )

    db.init_app(app)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"})

    from .api import admin_api, auth_api, bets_api, matches_api, ranking_api
    for module in (auth_api, admin_api, matches_api, bets_api, ranking_api):
        app.register_blueprint(module.bp)

    with app.app_context():
        _tune_sqlite()
        db.create_all()
        from .auth import bootstrap_admin
        bootstrap_admin()

    if app.config.get("SCHEDULER_ENABLED"):
        from .jobs import start_scheduler
        start_scheduler(app)

    return app


def _tune_sqlite() -> None:
    """WAL lets readers run during a write; busy_timeout makes writers wait instead of failing fast."""
    engine = db.engine
    if engine.dialect.name != "sqlite" or engine.url.database in (None, "", ":memory:"):
        return

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA busy_timeout=15000")
        cur.close()
