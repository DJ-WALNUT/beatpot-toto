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
def file_app(tmp_path):
    """App on a file-backed SQLite DB, for tests that need several threads to share one database."""
    app = create_app({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///" + str(tmp_path / "threads.db"),
        "SCHEDULER_ENABLED": False,
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-bytes",
        "ADMIN_USERNAME": None,
    })
    yield app
    with app.app_context():
        db.session.remove()
        db.engine.dispose()


def run_concurrently(app, fn, n=2):
    """Run fn() in n threads released together by a barrier; returns each thread's result or exception."""
    import threading

    barrier = threading.Barrier(n)
    results = [None] * n

    def worker(i):
        with app.app_context():
            barrier.wait()
            try:
                results[i] = fn()
            except Exception as exc:  # noqa: BLE001 - surfaced to the test
                results[i] = exc
            finally:
                db.session.remove()

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(n)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return results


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
    return {"Authorization": f"Bearer {issue_token(user)}"}
