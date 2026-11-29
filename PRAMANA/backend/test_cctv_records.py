"""
Regression tests for POST /cases/{id}/cctv (create_cctv_record).

Uses synthetic data and its own temporary SQLite file. Run only with DATABASE_URL
pointing at a temp SQLite file so the real pramana.db can never be touched.
"""
import os
import shutil
import tempfile

_db_url = os.environ.get("DATABASE_URL", "")
_allowed = ("sqlite:////tmp/", f"sqlite:///{tempfile.gettempdir()}/")
if not _db_url.startswith(_allowed):
    raise RuntimeError(
        "Refusing to run: set DATABASE_URL to a sqlite file under a temp directory "
        "so the real pramana.db can never be touched."
    )

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.models.domain import (
    User, Officer, PoliceStation, Case, AuditLog, CCTVRecord, RoleEnum, FIRStatus,
)
from app.security.auth import get_password_hash, create_access_token
from app.services.integrity_service import integrity_service
from app.services.audit_service import audit_service

_tmpdir = tempfile.mkdtemp(prefix="dhristi_cctv_test_")
_db_path = os.path.join(_tmpdir, "cctv_test.db")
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

BODY = {
    "camera_id": "CAM-01",
    "location": "Main Gate",
    "capture_timestamp": "2026-11-01T10:30:00",
    "description": "Synthetic CCTV clip",
}


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    # Re-set the override: other test files in the same process override get_db too.
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    sa = PoliceStation(name="Station A", district="D", state="S")
    sb = PoliceStation(name="Station B", district="D", state="S")
    db.add_all([sa, sb])
    db.commit()
    for oid, mobile, station in (("IO-A", "9100000001", sa), ("IO-B", "9100000002", sb)):
        u = User(officer_id=oid, mobile_number=mobile,
                 hashed_password=get_password_hash("password123"),
                 role=RoleEnum.IO, is_active=True)
        db.add(u)
        db.commit()
        db.add(Officer(user_id=u.id, station_id=station.id, name=oid, rank="X"))
        db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    shutil.rmtree(_tmpdir, ignore_errors=True)


def H(officer_id):
    return {"Authorization": f"Bearer {create_access_token(data={'sub': officer_id})}"}


def make_case(creator_oid, station_name, fir_status):
    db = TestingSessionLocal()
    try:
        creator = db.query(User).filter(User.officer_id == creator_oid).first()
        st = db.query(PoliceStation).filter(PoliceStation.name == station_name).first()
        c = Case(
            case_id_display=f"PRM-C-{uuid.uuid4().hex[:6].upper()}",
            fir_number=f"FIR-{uuid.uuid4().hex[:6]}",
            station_id=st.id,
            fir_status=fir_status,
            created_by_id=creator.id,
        )
        c.integrity_hash = integrity_service.generate_case_hash(c)
        db.add(c)
        db.commit()
        return c.id, c.case_id_display
    finally:
        db.close()


def _cctv_rows(case_id):
    db = TestingSessionLocal()
    try:
        return db.query(CCTVRecord).filter(CCTVRecord.case_id == case_id).all()
    finally:
        db.close()


def _events(display_id, action):
    db = TestingSessionLocal()
    try:
        return db.query(AuditLog).filter(
            AuditLog.case_id == display_id, AuditLog.action == action
        ).all()
    finally:
        db.close()


@pytest.mark.parametrize("state", [FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE])
def test_cctv_record_created_on_active_case(state):
    cid, disp = make_case("IO-A", "Station A", state)
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-A"), json=BODY)
    assert r.status_code == 200, r.text
    assert r.json()["camera_id"] == "CAM-01"

    rows = _cctv_rows(cid)
    assert len(rows) == 1
    assert rows[0].location == "Main Gate"
    assert rows[0].description == "Synthetic CCTV clip"

    listed = client.get(f"/cases/{cid}/records", headers=H("IO-A")).json()
    assert len(listed["cctv"]) == 1

    events = _events(disp, "DATA_CREATED")
    assert len(events) == 1
    assert events[0].description == "Added CCTV record for CAM-01"

    db = TestingSessionLocal()
    try:
        assert audit_service.verify_audit_chain(db)["valid"] is True
    finally:
        db.close()


@pytest.mark.parametrize("state", [
    FIRStatus.DRAFT, FIRStatus.SUBMITTED, FIRStatus.PENDING_SI_APPROVAL,
    FIRStatus.REJECTED, FIRStatus.CLOSED,
])
def test_cctv_blocked_until_investigation_active(state):
    cid, disp = make_case("IO-A", "Station A", state)
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-A"), json=BODY)
    assert r.status_code == 403, r.text
    assert r.json()["detail"]["code"] == "INVESTIGATION_NOT_ACTIVE"
    assert _cctv_rows(cid) == []
    assert _events(disp, "DATA_CREATED") == []


def test_cctv_unrelated_officer_gets_404_and_denial_is_audited():
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-B"), json=BODY)
    assert r.status_code == 404
    assert _cctv_rows(cid) == []
    assert _events(disp, "DATA_CREATED") == []
    assert len(_events(disp, "ACCESS_DENIED")) == 1


def test_cctv_missing_timestamp_rejected():
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    bad = {k: v for k, v in BODY.items() if k != "capture_timestamp"}
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-A"), json=bad)
    assert r.status_code == 422
    assert _cctv_rows(cid) == []


# ---------------------------------------------------------------------------
# evidence_ref_id validation: a supplied reference must exist AND belong to the
# same case. Omitted / explicit null stay valid. Invalid references return a
# generic 404 and must create no CCTV row and no DATA_CREATED event.
# ---------------------------------------------------------------------------
from app.models.domain import Evidence, EvidenceStatus


def _make_evidence(case_id):
    """Insert a synthetic Evidence row straight into the temp DB (no storage)."""
    db = TestingSessionLocal()
    try:
        ev = Evidence(
            evidence_id_display=f"EVD-TEST-{uuid.uuid4().hex[:6].upper()}",
            case_id=case_id,
            evidence_type="VIDEO",
            file_name="synthetic.mp4",
            file_size=10,
            mime_type="video/mp4",
            description="synthetic",
            sha256_hash="0" * 64,
            storage_reference="synthetic/none",
            status=EvidenceStatus.ACTIVE,
        )
        db.add(ev)
        db.commit()
        return ev.id
    finally:
        db.close()


def _chain_valid():
    db = TestingSessionLocal()
    try:
        return audit_service.verify_audit_chain(db)["valid"]
    finally:
        db.close()


def test_cctv_same_case_evidence_ref_accepted():
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    eid = _make_evidence(cid)
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-A"),
                    json={**BODY, "evidence_ref_id": eid})
    assert r.status_code == 200, r.text
    assert r.json()["evidence_ref_id"] == eid
    rows = _cctv_rows(cid)
    assert len(rows) == 1 and rows[0].evidence_ref_id == eid
    assert len(_events(disp, "DATA_CREATED")) == 1
    assert _chain_valid() is True


@pytest.mark.parametrize("extra", [{}, {"evidence_ref_id": None}], ids=["omitted", "null"])
def test_cctv_omitted_or_null_evidence_ref_accepted(extra):
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-A"), json={**BODY, **extra})
    assert r.status_code == 200, r.text
    rows = _cctv_rows(cid)
    assert len(rows) == 1 and rows[0].evidence_ref_id is None
    assert len(_events(disp, "DATA_CREATED")) == 1
    assert _chain_valid() is True


def test_cctv_cross_case_evidence_ref_rejected_404():
    # Both cases belong to IO-A, so the ONLY problem is the evidence's case.
    cid_a, disp_a = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    cid_b, _ = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    foreign_eid = _make_evidence(cid_b)
    r = client.post(f"/cases/{cid_a}/cctv", headers=H("IO-A"),
                    json={**BODY, "evidence_ref_id": foreign_eid})
    assert r.status_code == 404, r.text
    assert r.json()["detail"] == "Evidence not found"
    assert _cctv_rows(cid_a) == []
    assert _events(disp_a, "DATA_CREATED") == []
    assert _chain_valid() is True


def test_cctv_nonexistent_evidence_ref_rejected_404():
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    r = client.post(f"/cases/{cid}/cctv", headers=H("IO-A"),
                    json={**BODY, "evidence_ref_id": 99999})
    assert r.status_code == 404, r.text
    assert r.json()["detail"] == "Evidence not found"
    assert _cctv_rows(cid) == []
    assert _events(disp, "DATA_CREATED") == []
    assert _chain_valid() is True


def test_cctv_cross_case_and_nonexistent_give_identical_response():
    cid_a, _ = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    cid_b, _ = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    foreign_eid = _make_evidence(cid_b)
    r1 = client.post(f"/cases/{cid_a}/cctv", headers=H("IO-A"),
                     json={**BODY, "evidence_ref_id": foreign_eid})
    r2 = client.post(f"/cases/{cid_a}/cctv", headers=H("IO-A"),
                     json={**BODY, "evidence_ref_id": 99999})
    assert r1.status_code == r2.status_code == 404
    assert r1.json() == r2.json()
