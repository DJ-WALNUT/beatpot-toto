from flask import Flask, jsonify
from flask_cors import CORS

from .config import load_config
from . import models  # noqa: F401  (registers tables)
from .extensions import db


def create_app(config_overrides: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.update(load_config())
    if config_overrides:
        app.config.update(config_overrides)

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
        db.create_all()
        from .auth import bootstrap_admin
        bootstrap_admin()

    if app.config.get("SCHEDULER_ENABLED"):
        from .jobs import start_scheduler
        start_scheduler(app)

    return app
