from flask import Blueprint, jsonify, request

from ..auth import admin_required, error, login_required
from ..extensions import db
from ..models import RankingSnapshot
from ..services.ranking_service import create_snapshot, current_ranking
from ..timeutil import iso_z

bp = Blueprint("ranking_api", __name__, url_prefix="/api")


def _snapshot_meta(s: RankingSnapshot) -> dict:
    return {"id": s.id, "name": s.name, "created_at": iso_z(s.created_at)}


@bp.get("/ranking")
@login_required
def ranking():
    return jsonify({"rows": current_ranking()})


@bp.get("/ranking/snapshots")
@login_required
def list_snapshots():
    snaps = RankingSnapshot.query.order_by(RankingSnapshot.id.desc()).all()
    return jsonify({"snapshots": [_snapshot_meta(s) for s in snaps]})


@bp.get("/ranking/snapshots/<int:snapshot_id>")
@login_required
def get_snapshot(snapshot_id: int):
    snap = db.session.get(RankingSnapshot, snapshot_id)
    if snap is None:
        return error("not_found", 404)
    return jsonify({"snapshot": {**_snapshot_meta(snap), "data": snap.data}})


@bp.post("/admin/ranking/snapshots")
@admin_required
def post_snapshot():
    name = str((request.get_json(silent=True) or {}).get("name", "")).strip()
    if not name:
        return error("missing_fields", 400)
    return jsonify({"snapshot": _snapshot_meta(create_snapshot(name))}), 201
