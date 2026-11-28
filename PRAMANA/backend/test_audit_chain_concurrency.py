"""
Regression tests: audit hash-chain must not fork under concurrent writers (SQLite).

Proves (SQLite, rollback-journal file DB, separate connections): the chain stays
linear and verify_audit_chain() passes. Does NOT prove PostgreSQL safety, WAL
mode, multi-worker deployments, or behaviour under load.
Run only with DATABASE_URL pointing at a temp SQLite file.
"""
import os
import tempfile

_db_url = os.environ.get("DATABASE_URL", "")
_allowed = ("sqlite:////tmp/", f"sqlite:///{tempfile.gettempdir()}/")
if not _db_url.startswith(_allowed):
    raise RuntimeError(
        "Refusing to run: set DATABASE_URL to a sqlite file under a temp directory "
        "so the real pramana.db can never be touched."
    )

import threading
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker

from app.database import Base
import app.models.domain  # noqa: F401  (registers tables on Base)
from app.models.domain import AuditLog, PoliceStation
from app.services.audit_service import audit_service

GENESIS = "0" * 64
WAIT = 30  # hang guard only, never used as synchronization by itself


def _engine(path, timeout):
    return create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False, "timeout": timeout},
    )


def _sess(engine):
    return sessionmaker(autocommit=False, autoflush=False, bind=engine)()


@pytest.fixture
def dbs(tmp_path):
    path = tmp_path / "audit_concurrency.db"
    assert "pramana.db" not in str(path)
    engines = {
        "seed": _engine(path, 5),
        "a": _engine(path, 5),
        "b": _engine(path, 0),  # fail fast when the writer lock is held
        "c": _engine(path, 0),
    }
    for e in engines.values():
        assert e.url.database == str(path)
    Base.metadata.create_all(bind=engines["seed"])
    yield engines
    for e in engines.values():
        e.dispose()


def _seed(dbs):
    s = _sess(dbs["seed"])
    try:
        audit_service.record_event(s, action="SEED", officer_id="TEST-SEED", description="seed")
        s.commit()
    finally:
        s.close()


def _chain_report(rows):
    return [(r.id, r.action, r.previous_hash[:8], r.current_hash[:8]) for r in rows]


def test_concurrent_writers_do_not_fork_chain(dbs):
    _seed(dbs)
    a_paused, release_a, a_done, b_settled = (threading.Event() for _ in range(4))
    state = {"armed": True}
    info = {"b_blocked": False}
    errors = {}

    @event.listens_for(dbs["a"], "before_cursor_execute")
    def _pause_before_audit_insert(conn, cursor, statement, parameters, context, executemany):
        if state["armed"] and statement.lstrip().upper().startswith("INSERT INTO AUDIT_LOGS"):
            state["armed"] = False
            a_paused.set()
            if not release_a.wait(WAIT):
                raise RuntimeError("hang guard: writer A was never released")

    def run_a():
        s = _sess(dbs["a"])
        try:
            audit_service.record_event(s, action="EVENT_A", officer_id="TEST-A", description="A")
            s.commit()
        except BaseException as exc:
            errors["A"] = exc
        finally:
            s.close()
            a_paused.set()
            a_done.set()

    def run_b():
        s = _sess(dbs["b"])
        try:
            blocked = False
            try:
                audit_service.record_event(s, action="EVENT_B", officer_id="TEST-B", description="B")
            except OperationalError as exc:
                if "locked" not in str(exc).lower():
                    raise
                blocked = True
                s.rollback()
            if blocked:
                # Fixed code: B was refused the writer lock while A held it.
                info["b_blocked"] = True
                b_settled.set()
                # TEST-ONLY RETRY: simulates the client retrying the failed request
                # after A has finished. Production code has no retry.
                assert a_done.wait(WAIT), "hang guard: A never finished"
                audit_service.record_event(s, action="EVENT_B", officer_id="TEST-B", description="B retry")
                s.commit()
            else:
                # Unfixed code: B read the same head and wrote straight through.
                s.commit()
        except BaseException as exc:
            errors["B"] = exc
        finally:
            s.close()
            b_settled.set()

    ta = threading.Thread(target=run_a, daemon=True)
    tb = threading.Thread(target=run_b, daemon=True)
    try:
        ta.start()
        assert a_paused.wait(WAIT), "A never reached its INSERT"
        assert "A" not in errors, errors
        assert state["armed"] is False, "hook never fired: INSERT INTO audit_logs was not intercepted"
        tb.start()
        assert b_settled.wait(WAIT), "B neither finished nor was refused the lock"
    finally:
        release_a.set()
    ta.join(60)
    tb.join(60)
    assert not ta.is_alive() and not tb.is_alive(), "worker thread hung"
    assert not errors, errors

    v = _sess(dbs["seed"])
    try:
        rows = v.query(AuditLog).order_by(AuditLog.id.asc()).all()
        report = _chain_report(rows)
        assert len(rows) == 3, f"events lost or duplicated: {report}"
        assert sorted(r.action for r in rows[1:]) == ["EVENT_A", "EVENT_B"], report
        assert rows[0].previous_hash == GENESIS
        for prev, cur in zip(rows, rows[1:]):
            assert cur.previous_hash == prev.current_hash, (
                f"CHAIN FORK at event #{cur.id} ({cur.action}); chain: {report}"
            )
        result = audit_service.verify_audit_chain(v)
        assert result["valid"] is True, result
        assert result["verified_events"] == 3, result
    finally:
        v.close()
    # Serialization actually happened (fixed code only): B was refused while A held the lock.
    assert info["b_blocked"] is True, "B was never blocked: writers were not serialized"


@pytest.mark.parametrize("scenario", ["fresh", "pending_unflushed_add", "prior_flushed_dml"])
def test_writer_lock_held_until_commit_and_no_nested_begin(dbs, scenario):
    """No-regression guard: record_event works whether or not a DML transaction is
    already open, and the writer lock stays held until the caller commits."""
    _seed(dbs)
    s = _sess(dbs["a"])
    try:
        if scenario == "pending_unflushed_add":
            s.add(PoliceStation(name="Lock Station", district="D", state="S"))
        elif scenario == "prior_flushed_dml":
            s.add(PoliceStation(name="Lock Station", district="D", state="S"))
            s.flush()
        audit_service.record_event(s, action="LOCK_PROBE", officer_id="TEST-LOCK", description=scenario)

        with dbs["c"].connect() as cx:
            with pytest.raises(OperationalError) as ei:
                cx.exec_driver_sql("BEGIN IMMEDIATE")
            assert "locked" in str(ei.value).lower()

        s.commit()

        with dbs["c"].connect() as cx:
            cx.exec_driver_sql("BEGIN IMMEDIATE")  # lock is free after commit
            cx.rollback()

        v = _sess(dbs["seed"])
        try:
            result = audit_service.verify_audit_chain(v)
            assert result["valid"] is True, result
            assert result["verified_events"] == 2, result
        finally:
            v.close()
    finally:
        s.close()
