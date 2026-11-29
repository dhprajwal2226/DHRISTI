"""
Endpoint tests for the six record-creation routes (CCTV is covered in test_cctv_records.py):
  POST /cases/{id}/it-records, /cdr, /financial, /vehicles, /locations, /statements

Synthetic data only, own temporary SQLite file. Run only with DATABASE_URL pointing at a
temp SQLite file so the real pramana.db can never be touched.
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
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.models.domain import (
    User, Officer, PoliceStation, Case, AuditLog, ITRecord, CDRRecord, FinancialRecord,
    VehicleRecord, LocationRecord, StatementRecord, RoleEnum, FIRStatus,
)
from app.security.auth import get_password_hash, create_access_token
from app.services.integrity_service import integrity_service
from app.services.audit_service import audit_service

_tmpdir = tempfile.mkdtemp(prefix="dhristi_records_test_")
_db_path = os.path.join(_tmpdir, "records_test.db")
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

SPECS = {
    "it": dict(
        path="it-records", key="it_records", model=ITRecord, dt=(),
        body={"record_type": "Email", "suspect_info": "Synthetic suspect",
              "narrative": "Synthetic narrative"},
        required=["record_type"],
        desc="Added Email IT record",
    ),
    "cdr": dict(
        path="cdr", key="cdr", model=CDRRecord, dt=("call_time",),
        body={"phone_number": "9111111111", "other_phone": "9222222222",
              "call_time": "2026-11-01T10:30:00", "duration_seconds": 120,
              "call_type": "Outgoing", "cell_tower_id": "TWR-1", "imei": "350000000000001"},
        required=["phone_number", "call_time"],
        desc="Added CDR for 9111111111",
    ),
    "financial": dict(
        path="financial", key="financial", model=FinancialRecord, dt=("date_time",),
        body={"transaction_id": "TXN-0001", "date_time": "2026-11-01T11:00:00",
              "sender": "ACC-1", "receiver": "ACC-2", "amount": 2500.5,
              "transaction_type": "Transfer", "bank_name": "Synthetic Bank"},
        required=["transaction_id", "date_time", "amount", "transaction_type"],
        desc="Added financial transaction TXN-0001",
    ),
    "vehicle": dict(
        path="vehicles", key="vehicles", model=VehicleRecord, dt=(),
        body={"registration_number": "KA01AB1234", "vehicle_type": "Car",
              "make_model": "Sedan", "color": "Black", "source": "CCTV",
              "notes": "Synthetic note"},
        required=["registration_number"],
        desc="Added vehicle record KA01AB1234",
    ),
    "location": dict(
        path="locations", key="locations", model=LocationRecord, dt=(),
        body={"location_name": "Main Street", "address": "123 Main St",
              "latitude": 12.9716, "longitude": 77.5946, "description": "Synthetic scene"},
        required=["location_name"],
        desc="Added location record Main Street",
    ),
    "statement": dict(
        path="statements", key="statements", model=StatementRecord, dt=(),
        body={"person_reference": "Witness 1", "statement_type": "Witness",
              "statement_text": "Synthetic statement text."},
        required=["person_reference", "statement_type", "statement_text"],
        desc="Added statement record for Witness 1",
    ),
}
NAMES = list(SPECS)
MISSING_CASES = [(n, f) for n in NAMES for f in SPECS[n]["required"]]
BLOCKED = [FIRStatus.DRAFT, FIRStatus.SUBMITTED, FIRStatus.PENDING_SI_APPROVAL,
           FIRStatus.REJECTED, FIRStatus.CLOSED]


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

    def mk(oid, mobile, role, station=None):
        u = User(officer_id=oid, mobile_number=mobile,
                 hashed_password=get_password_hash("password123"), role=role, is_active=True)
        db.add(u)
        db.commit()
        if station is not None:
            db.add(Officer(user_id=u.id, station_id=station.id, name=oid, rank="X"))
            db.commit()

    mk("IO-A", "9200000001", RoleEnum.IO, sa)
    mk("IO-B", "9200000002", RoleEnum.IO, sb)
    mk("SUP-1", "9200000003", RoleEnum.SUPERVISOR)  # deliberately no Officer profile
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
            case_id_display=f"PRM-R-{uuid.uuid4().hex[:6].upper()}",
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


def _rows(spec, case_id):
    db = TestingSessionLocal()
    try:
        m = spec["model"]
        rows = db.query(m).filter(m.case_id == case_id).all()
        db.expunge_all()
        return rows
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


def _assert_values(spec, get, where):
    for k, expected in spec["body"].items():
        actual = get(k)
        if k in spec["dt"]:
            expected = datetime.fromisoformat(expected)
            if isinstance(actual, str):
                actual = datetime.fromisoformat(actual)
        assert actual == expected, f"{where}: field {k!r} expected {expected!r}, got {actual!r}"


def _chain_valid():
    db = TestingSessionLocal()
    try:
        return audit_service.verify_audit_chain(db)["valid"] is True
    finally:
        db.close()


@pytest.mark.parametrize("state", [FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE])
@pytest.mark.parametrize("name", NAMES)
def test_record_created_on_active_case(name, state):
    spec = SPECS[name]
    cid, disp = make_case("IO-A", "Station A", state)
    r = client.post(f"/cases/{cid}/{spec['path']}", headers=H("IO-A"), json=spec["body"])
    assert r.status_code == 200, r.text
    resp = r.json()
    assert resp["case_id"] == cid
    _assert_values(spec, lambda k: resp[k], "response")

    rows = _rows(spec, cid)
    assert len(rows) == 1
    _assert_values(spec, lambda k: getattr(rows[0], k), "db row")

    listed = client.get(f"/cases/{cid}/records", headers=H("IO-A")).json()
    assert len(listed[spec["key"]]) == 1
    _assert_values(spec, lambda k: listed[spec["key"]][0][k], "GET /records")
    for other in NAMES:
        if other != name:
            assert listed[SPECS[other]["key"]] == [], f"unexpected data under {other}"

    events = _events(disp, "DATA_CREATED")
    assert len(events) == 1
    assert events[0].description == spec["desc"]
    assert _chain_valid()


@pytest.mark.parametrize("state", BLOCKED)
@pytest.mark.parametrize("name", NAMES)
def test_blocked_until_investigation_active(name, state):
    spec = SPECS[name]
    cid, disp = make_case("IO-A", "Station A", state)
    r = client.post(f"/cases/{cid}/{spec['path']}", headers=H("IO-A"), json=spec["body"])
    assert r.status_code == 403, r.text
    assert r.json()["detail"]["code"] == "INVESTIGATION_NOT_ACTIVE"
    assert _rows(spec, cid) == []
    assert _events(disp, "DATA_CREATED") == []


@pytest.mark.parametrize("name", NAMES)
def test_unrelated_officer_gets_404_and_denial_audited(name):
    spec = SPECS[name]
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    r = client.post(f"/cases/{cid}/{spec['path']}", headers=H("IO-B"), json=spec["body"])
    assert r.status_code == 404
    assert _rows(spec, cid) == []
    assert _events(disp, "DATA_CREATED") == []
    denied = _events(disp, "ACCESS_DENIED")
    assert len(denied) == 1
    assert denied[0].result == "FAILED"
    assert _chain_valid()


@pytest.mark.parametrize("name,field", MISSING_CASES)
def test_missing_required_field_rejected(name, field):
    spec = SPECS[name]
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    bad = {k: v for k, v in spec["body"].items() if k != field}
    r = client.post(f"/cases/{cid}/{spec['path']}", headers=H("IO-A"), json=bad)
    assert r.status_code == 422, r.text
    assert _rows(spec, cid) == []
    assert _events(disp, "DATA_CREATED") == []


def test_statement_officer_id_is_creator_profile_id():
    spec = SPECS["statement"]
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    db = TestingSessionLocal()
    try:
        user = db.query(User).filter(User.officer_id == "IO-A").first()
        profile = db.query(Officer).filter(Officer.user_id == user.id).first()
        assert profile is not None
        profile_id = profile.id
    finally:
        db.close()
    r = client.post(f"/cases/{cid}/statements", headers=H("IO-A"), json=spec["body"])
    assert r.status_code == 200, r.text
    assert r.json()["officer_id"] == profile_id
    rows = _rows(spec, cid)
    assert len(rows) == 1
    assert rows[0].officer_id == profile_id


def test_statement_by_supervisor_without_profile_has_null_officer_id():
    spec = SPECS["statement"]
    cid, disp = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    db = TestingSessionLocal()
    try:
        sup = db.query(User).filter(User.officer_id == "SUP-1").first()
        assert sup.role == RoleEnum.SUPERVISOR
        assert db.query(Officer).filter(Officer.user_id == sup.id).count() == 0
        assert sup.officer_profile is None
    finally:
        db.close()
    r = client.post(f"/cases/{cid}/statements", headers=H("SUP-1"), json=spec["body"])
    assert r.status_code == 200, r.text
    assert r.json()["officer_id"] is None
    rows = _rows(spec, cid)
    assert len(rows) == 1
    assert rows[0].officer_id is None
    assert len(_events(disp, "DATA_CREATED")) == 1
    assert _chain_valid()
