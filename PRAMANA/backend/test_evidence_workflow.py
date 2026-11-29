"""
Evidence workflow regression tests: upload, storage failure, metadata, SHA-256,
verification audit events, archive persistence/audit, audit-chain validity and the
per-case evidence limit.

Synthetic data, a fresh temporary SQLite file and in-memory fake storage only.
Run only with DATABASE_URL pointing at a temp SQLite file so the real pramana.db
can never be touched.

DOCUMENTED CURRENT BEHAVIOUR / KNOWN LIMITATIONS (not endorsements):
  * A row flagged INTEGRITY_VIOLATION returns to VERIFIED when a later verify
    succeeds. Pinned below; whether the flag should persist is a POLICY DECISION
    requiring later review.
  * The audit hash payload does not cover description, user_id, role, department_id,
    ip_address or user_agent. This is a known limitation reported separately; no test
    here treats it as a security guarantee.
"""
import hashlib
import io
import json
import os
import shutil
import tempfile
import uuid
from collections import Counter
from datetime import datetime

_db_url = os.environ.get("DATABASE_URL", "")
_allowed = ("sqlite:////tmp/", f"sqlite:///{tempfile.gettempdir()}/")
if not _db_url.startswith(_allowed):
    raise RuntimeError(
        "Refusing to run: set DATABASE_URL to a sqlite file under a temp directory "
        "so the real pramana.db can never be touched."
    )

import pytest
from fastapi.testclient import TestClient
from minio.error import S3Error
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.config import settings
from app.models.domain import (
    User, Officer, PoliceStation, Case, Evidence, EvidenceStatus, AuditLog,
    RoleEnum, FIRStatus,
)
from app.security.auth import get_password_hash, create_access_token
from app.services.integrity_service import integrity_service
from app.services.audit_service import audit_service
from app.services.storage import storage

_tmpdir = tempfile.mkdtemp(prefix="dhristi_evwf_test_")
_db_path = os.path.join(_tmpdir, "evwf_test.db")
assert "pramana.db" not in _db_path
engine = create_engine(f"sqlite:///{_db_path}", connect_args={"check_same_thread": False})
assert engine.url.database == _db_path
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)

STORE = {}
CONTENT = b"SYNTHETIC EVIDENCE BYTES \x00\x01\x02 for hashing"
UPLOAD_503_MSG = "Evidence storage is unavailable. Nothing was saved. Try again later."


class FakeResp:
    def __init__(self, data):
        self._d = data

    def read(self):
        return self._d

    def close(self):
        pass

    def release_conn(self):
        pass


@pytest.fixture(autouse=True)
def fake_storage(monkeypatch):
    STORE.clear()

    def up(stream, file_size, content_type, extension):
        name = f"{uuid.uuid4().hex}{extension}"
        STORE[name] = stream.read()
        return name

    def down(name):
        if name not in STORE:
            raise S3Error(None, "NoSuchKey", "missing", "res", "rid", "hid")
        return FakeResp(STORE[name])

    monkeypatch.setattr(storage, "upload_stream", up)
    monkeypatch.setattr(storage, "download_stream", down)


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    # Re-set the override: other test files in the same process override get_db too.
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    sa = PoliceStation(name="Station A", district="D", state="S")
    db.add(sa)
    db.commit()
    u = User(officer_id="IO-A", mobile_number="9200000001",
             hashed_password=get_password_hash("password123"),
             role=RoleEnum.IO, is_active=True)
    db.add(u)
    db.commit()
    db.add(Officer(user_id=u.id, station_id=sa.id, name="IO-A", rank="X"))
    db.add(User(officer_id="SUP-1", mobile_number="9200000002",
                hashed_password=get_password_hash("password123"),
                role=RoleEnum.SUPERVISOR, is_active=True))
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    shutil.rmtree(_tmpdir, ignore_errors=True)


# ----------------------------- helpers -----------------------------

def H(officer_id):
    return {"Authorization": f"Bearer {create_access_token(data={'sub': officer_id})}"}


def make_case():
    db = TestingSessionLocal()
    try:
        creator = db.query(User).filter(User.officer_id == "IO-A").first()
        st = db.query(PoliceStation).filter(PoliceStation.name == "Station A").first()
        c = Case(
            case_id_display=f"PRM-E-{uuid.uuid4().hex[:6].upper()}",
            fir_number=f"FIR-{uuid.uuid4().hex[:6]}",
            station_id=st.id,
            fir_status=FIRStatus.INVESTIGATION_ACTIVE,
            created_by_id=creator.id,
        )
        c.integrity_hash = integrity_service.generate_case_hash(c)
        db.add(c)
        db.commit()
        return c.id, c.case_id_display
    finally:
        db.close()


def upload(case_id, content=CONTENT, name="clip.pdf", mime="application/pdf"):
    return client.post(
        f"/cases/{case_id}/evidence", headers=H("IO-A"),
        data={"evidence_type": "Document", "description": "synthetic"},
        files={"file": (name, io.BytesIO(content), mime)},
    )


def verify(case_id, eid):
    return client.post(f"/cases/{case_id}/evidence/{eid}/verify", headers=H("IO-A"))


def archive(case_id, eid, reason="duplicate item"):
    return client.post(f"/cases/{case_id}/evidence/{eid}/archive",
                       json={"reason": reason}, headers=H("SUP-1"))


def db_evidence(eid):
    db = TestingSessionLocal()
    try:
        e = db.query(Evidence).filter(Evidence.id == eid).first()
        return {
            "case_id": e.case_id, "file_name": e.file_name, "file_size": e.file_size,
            "mime_type": e.mime_type, "collected_by_id": e.collected_by_id,
            "sha256_hash": e.sha256_hash, "storage_reference": e.storage_reference,
            "status": e.status, "integrity_status": e.integrity_status,
            "last_verified_at": e.last_verified_at,
            "evidence_type": e.evidence_type, "description": e.description,
        }
    finally:
        db.close()


def evidence_count(case_id, active_only=False):
    db = TestingSessionLocal()
    try:
        q = db.query(Evidence).filter(Evidence.case_id == case_id)
        if active_only:
            q = q.filter(Evidence.status == EvidenceStatus.ACTIVE)
        return q.count()
    finally:
        db.close()


def events(*, action=None, evidence_display=None, case_display=None):
    db = TestingSessionLocal()
    try:
        q = db.query(AuditLog)
        if action:
            q = q.filter(AuditLog.action == action)
        if evidence_display:
            q = q.filter(AuditLog.evidence_id == evidence_display)
        if case_display:
            q = q.filter(AuditLog.case_id == case_display)
        return q.order_by(AuditLog.id.asc()).all()
    finally:
        db.close()


def meta(log):
    return json.loads(log.extra_metadata) if log.extra_metadata else {}


def chain_valid():
    db = TestingSessionLocal()
    try:
        return audit_service.verify_audit_chain(db)["valid"] is True
    finally:
        db.close()


def uploaded(content=CONTENT):
    """Create a case and upload evidence; return (case_id, case_display, ev_json)."""
    cid, disp = make_case()
    r = upload(cid, content)
    assert r.status_code == 200, r.text
    return cid, disp, r.json()


# ----------------------------- 1. upload storage failure -----------------------------

def test_upload_storage_failure_saves_nothing(monkeypatch):
    cid, disp = make_case()
    assert upload(cid, b"first file").status_code == 200

    rows_before = evidence_count(cid)
    active_before = evidence_count(cid, active_only=True)
    store_before = dict(STORE)
    uploads_before = len(events(action="EVIDENCE_UPLOADED", case_display=disp))
    all_events_before = len(events(case_display=disp))

    def boom(*args, **kwargs):
        raise RuntimeError("minio down")

    with monkeypatch.context() as m:
        m.setattr(storage, "upload_stream", boom)
        r = upload(cid, b"second file")

    assert r.status_code == 503, r.text
    assert r.json()["detail"] == UPLOAD_503_MSG
    assert evidence_count(cid) == rows_before
    assert evidence_count(cid, active_only=True) == active_before
    assert len(events(action="EVIDENCE_UPLOADED", case_display=disp)) == uploads_before
    assert len(events(case_display=disp)) == all_events_before  # no audit event at all
    assert STORE == store_before
    assert chain_valid()

    # the fake storage was restored after the context block
    assert upload(cid, b"third file").status_code == 200


# ----------------------------- 2. successful upload and metadata -----------------------------

def test_successful_upload_metadata_and_storage():
    cid, disp = make_case()
    expected_hash = hashlib.sha256(CONTENT).hexdigest()
    r = upload(cid, CONTENT, name="clip.pdf", mime="application/pdf")
    assert r.status_code == 200, r.text
    body = r.json()

    db = TestingSessionLocal()
    try:
        officer_id = db.query(Officer).filter(Officer.name == "IO-A").first().id
    finally:
        db.close()

    assert body["sha256_hash"] == expected_hash
    assert body["file_size"] == len(CONTENT)
    assert body["file_name"] == "clip.pdf"
    assert body["mime_type"] == "application/pdf"
    assert body["collected_by_id"] == officer_id
    assert body["status"] == "ACTIVE"
    assert body["integrity_status"] == "VERIFIED"
    assert body["case_id"] == cid
    assert body["evidence_type"] == "Document"

    row = db_evidence(body["id"])
    assert row["sha256_hash"] == expected_hash
    assert row["file_size"] == len(CONTENT)
    assert row["file_name"] == "clip.pdf"
    assert row["mime_type"] == "application/pdf"
    assert row["collected_by_id"] == officer_id
    assert row["status"] == EvidenceStatus.ACTIVE
    assert row["integrity_status"] == "VERIFIED"
    assert row["case_id"] == cid

    # fake storage holds exactly the uploaded bytes, and nothing else
    assert len(STORE) == 1
    assert STORE[row["storage_reference"]] == CONTENT

    # storage_reference is never exposed in the response
    assert "storage_reference" not in body
    assert "storage_reference" not in r.text
    assert row["storage_reference"] not in r.text
    assert chain_valid()


# ----------------------------- 3. upload audit event -----------------------------

def test_upload_audit_event():
    cid, disp, ev = uploaded()
    expected_hash = hashlib.sha256(CONTENT).hexdigest()

    logs = events(action="EVIDENCE_UPLOADED", case_display=disp)
    assert len(logs) == 1
    log = logs[0]
    assert log.case_id == disp
    assert log.evidence_id == ev["evidence_id_display"]
    assert log.record_id == ev["evidence_id_display"]
    assert log.result == "SUCCESS"
    assert log.officer_id == "IO-A"
    assert meta(log) == {"file_name": "clip.pdf", "sha256_hash": expected_hash}
    assert chain_valid()


# ----------------------------- 4. verification audit events -----------------------------

def test_verify_match_audit_event():
    cid, disp, ev = uploaded()
    expected_hash = hashlib.sha256(CONTENT).hexdigest()

    r = verify(cid, ev["id"])
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"

    logs = events(action="EVIDENCE_VERIFIED", evidence_display=ev["evidence_id_display"])
    assert len(logs) == 1
    assert logs[0].result == "SUCCESS"
    assert logs[0].case_id == disp
    assert meta(logs[0]) == {"stored_hash": expected_hash, "calculated_hash": expected_hash}
    assert db_evidence(ev["id"])["last_verified_at"] is not None
    assert chain_valid()


def test_verify_tampered_audit_event():
    cid, disp, ev = uploaded()
    expected_hash = hashlib.sha256(CONTENT).hexdigest()
    tampered = b"TAMPERED CONTENT"
    STORE[db_evidence(ev["id"])["storage_reference"]] = tampered

    r = verify(cid, ev["id"])
    assert r.status_code == 200
    assert r.json()["status"] == "INTEGRITY_VIOLATION" and r.json()["verified"] is False

    logs = events(action="INTEGRITY_VIOLATION", evidence_display=ev["evidence_id_display"])
    assert len(logs) == 1
    log = logs[0]
    assert log.result == "FAILED"
    assert log.case_id == disp
    assert log.description.startswith("INTEGRITY VIOLATION DETECTED")
    assert meta(log) == {
        "stored_hash": expected_hash,
        "calculated_hash": hashlib.sha256(tampered).hexdigest(),
    }
    row = db_evidence(ev["id"])
    assert row["integrity_status"] == "INTEGRITY_VIOLATION"
    assert row["sha256_hash"] == expected_hash  # stored hash never overwritten
    assert chain_valid()


def test_verify_missing_object_audit_event():
    cid, disp, ev = uploaded()
    expected_hash = hashlib.sha256(CONTENT).hexdigest()
    del STORE[db_evidence(ev["id"])["storage_reference"]]

    r = verify(cid, ev["id"])
    assert r.status_code == 200
    assert r.json()["status"] == "INTEGRITY_VIOLATION"
    assert r.json()["calculated_hash"] is None

    logs = events(action="INTEGRITY_VIOLATION", evidence_display=ev["evidence_id_display"])
    assert len(logs) == 1
    log = logs[0]
    assert log.result == "FAILED"
    assert log.case_id == disp
    assert log.description.startswith("Storage reports evidence object missing")
    assert meta(log) == {}  # the source supplies no metadata for this event
    row = db_evidence(ev["id"])
    assert row["integrity_status"] == "INTEGRITY_VIOLATION"
    assert row["sha256_hash"] == expected_hash
    assert chain_valid()


def test_verify_storage_unavailable_audit_event(monkeypatch):
    cid, disp, ev = uploaded()
    before = db_evidence(ev["id"])

    def boom(name):
        raise ConnectionError("minio down")

    with monkeypatch.context() as m:
        m.setattr(storage, "download_stream", boom)
        r = verify(cid, ev["id"])

    assert r.status_code == 503
    assert r.json()["detail"]["status"] == "VERIFICATION_UNAVAILABLE"

    logs = events(action="VERIFICATION_UNAVAILABLE", evidence_display=ev["evidence_id_display"])
    assert len(logs) == 1
    log = logs[0]
    assert log.result == "ERROR"
    assert log.case_id == disp
    assert "ConnectionError" in log.description
    assert meta(log) == {}
    # an outage is not tampering: no violation event, row untouched
    assert events(action="INTEGRITY_VIOLATION", evidence_display=ev["evidence_id_display"]) == []
    after = db_evidence(ev["id"])
    assert after["integrity_status"] == "VERIFIED"
    assert after["sha256_hash"] == before["sha256_hash"]
    assert after["last_verified_at"] == before["last_verified_at"]
    assert chain_valid()


def test_restored_file_returns_row_to_verified():
    # PINS CURRENT BEHAVIOUR. POLICY DECISION requiring later review: should an
    # INTEGRITY_VIOLATION flag persist on the row after the file verifies again?
    # (The audit log keeps both events either way.)
    cid, disp, ev = uploaded()
    ref = db_evidence(ev["id"])["storage_reference"]

    STORE[ref] = b"TAMPERED"
    assert verify(cid, ev["id"]).json()["status"] == "INTEGRITY_VIOLATION"
    assert db_evidence(ev["id"])["integrity_status"] == "INTEGRITY_VIOLATION"

    STORE[ref] = CONTENT
    r = verify(cid, ev["id"])
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"
    assert db_evidence(ev["id"])["integrity_status"] == "VERIFIED"

    actions = [l.action for l in events(evidence_display=ev["evidence_id_display"])]
    assert actions == ["EVIDENCE_UPLOADED", "INTEGRITY_VIOLATION", "EVIDENCE_VERIFIED"]
    assert chain_valid()


# ----------------------------- 5. archive audit and persistence -----------------------------

def test_archive_persistence_and_audit():
    cid, disp, ev = uploaded()
    before = db_evidence(ev["id"])
    assert before["status"] == EvidenceStatus.ACTIVE

    r = archive(cid, ev["id"], reason="duplicate item")
    assert r.status_code == 200, r.text

    after = db_evidence(ev["id"])
    assert after["status"] == EvidenceStatus.ARCHIVED
    assert after["sha256_hash"] == before["sha256_hash"]
    assert after["storage_reference"] == before["storage_reference"]

    # the object is never deleted from storage
    assert STORE[after["storage_reference"]] == CONTENT

    logs = events(action="EVIDENCE_ARCHIVED", evidence_display=ev["evidence_id_display"])
    assert len(logs) == 1
    log = logs[0]
    assert log.result == "SUCCESS"
    assert log.case_id == disp
    assert log.officer_id == "SUP-1"
    m = meta(log)
    assert m["reason"] == "duplicate item"
    assert m["previous_status"] == "ACTIVE"
    datetime.fromisoformat(m["archived_at"])  # parseable timestamp
    assert chain_valid()


# ----------------------------- 6. audit chain over the whole workflow -----------------------------

def test_full_workflow_chain_valid_after_every_step(monkeypatch):
    cid, disp = make_case()
    r = upload(cid)
    assert r.status_code == 200
    ev = r.json()
    eid, disp_ev = ev["id"], ev["evidence_id_display"]
    ref = db_evidence(eid)["storage_reference"]
    assert chain_valid()

    assert verify(cid, eid).json()["status"] == "VERIFIED"
    assert chain_valid()

    STORE[ref] = b"TAMPERED"
    assert verify(cid, eid).json()["status"] == "INTEGRITY_VIOLATION"
    assert chain_valid()

    STORE[ref] = CONTENT
    assert verify(cid, eid).json()["status"] == "VERIFIED"
    assert chain_valid()

    del STORE[ref]
    assert verify(cid, eid).json()["status"] == "INTEGRITY_VIOLATION"
    assert chain_valid()

    STORE[ref] = CONTENT

    def boom(name):
        raise ConnectionError("minio down")

    with monkeypatch.context() as m:
        m.setattr(storage, "download_stream", boom)
        assert verify(cid, eid).status_code == 503
    assert chain_valid()

    assert archive(cid, eid).status_code == 200
    assert chain_valid()

    expected = [
        "EVIDENCE_UPLOADED", "EVIDENCE_VERIFIED", "INTEGRITY_VIOLATION",
        "EVIDENCE_VERIFIED", "INTEGRITY_VIOLATION", "VERIFICATION_UNAVAILABLE",
        "EVIDENCE_ARCHIVED",
    ]
    assert [l.action for l in events(evidence_display=disp_ev)] == expected

    # the supervisor-only evidence audit endpoint returns the same events
    r = client.get(f"/cases/{cid}/evidence/{eid}/audit", headers=H("SUP-1"))
    assert r.status_code == 200
    assert Counter(x["action"] for x in r.json()) == Counter(expected)


# ----------------------------- 7. evidence limit and archive slot -----------------------------

def test_evidence_limit_and_archive_frees_slot(monkeypatch):
    monkeypatch.setattr(settings, "MAX_EVIDENCE_FILES_PER_CASE", 2)
    cid, disp = make_case()

    first = upload(cid, b"one")
    second = upload(cid, b"two")
    assert first.status_code == 200 and second.status_code == 200
    assert evidence_count(cid, active_only=True) == 2

    third = upload(cid, b"three")
    assert third.status_code == 409, third.text
    assert third.json()["detail"].startswith("Maximum active evidence limit reached")
    assert evidence_count(cid) == 2
    assert len(STORE) == 2  # the rejected upload stored nothing

    assert archive(cid, first.json()["id"]).status_code == 200
    assert evidence_count(cid, active_only=True) == 1

    fourth = upload(cid, b"four")
    assert fourth.status_code == 200, fourth.text
    assert evidence_count(cid, active_only=True) == 2
    assert evidence_count(cid) == 3  # archived item still retained
    assert chain_valid()
