"""Process-wide serialization of every operation that moves points or changes match state.

gunicorn runs a single worker (8 threads) plus the in-process scheduler, so one re-entrant lock
closes the whole class of check-then-act races (double cancel, double settle, bet vs. close).
Never hold it across network I/O.
"""
import threading
from functools import wraps

money_lock = threading.RLock()


def serialized(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        with money_lock:
            return fn(*args, **kwargs)
    return wrapper
