import pytest

from app import create_app
from app.auth import hash_password, issue_token
from app.extensions import db
from app.models import User


@pytest.fixture
def app():
    app = create_app({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        "SCHEDULER_ENABLED": False,
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-bytes",
        "ADMIN_USERNAME": None,
        "ADMIN_PASSWORD": None,
    })
    with app.app_context():
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def db_session(app):
    return db.session


def make_user(username, nickname=None, password="pw1234", admin=False, balance=10000, must_change=False) -> User:
    u = User(
        username=username,
        nickname=nickname or username.upper(),
        password_hash=hash_password(password),
        is_admin=admin,
        in_ranking=not admin,
        must_change_password=must_change,
        balance=balance,
    )
    db.session.add(u)
    db.session.commit()
    return u


def auth_header(user) -> dict:
    return {"Authorization": f"Bearer {issue_token(user.id)}"}
