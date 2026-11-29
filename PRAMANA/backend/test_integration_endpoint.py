import os
import tempfile
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.models.domain import (
    User, Case, Evidence, StatementRecord, VehicleRecord, CDRRecord,
    FinancialRecord, RoleEnum, FIRStatus, AuditLog, EvidenceStatus,
)
from app.security.auth import get_password_hash, create_access_token

db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
db_file.close()
engine = create_engine(f"sqlite:///{db_file.name}", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


client = TestClient(app)
CASE_DISPLAY = f"PRM-INT-{uuid.uuid4().hex[:6].upper()}"
EVIDENCE_DISPLAY = f"EV-INT-{uuid.uuid4().hex[:6].upper()}"
SECRET_STORAGE_REF = "secret-object-name.bin"


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    previous = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    for oid, mobile, role in [
        ("INT-IO", "9100000001", RoleEnum.IO),
        ("INT-SO", "9100000002", RoleEnum.SO),
        ("INT-SUP", "9100000003", RoleEnum.SUPERVISOR),
        ("INT-ADM", "9100000004", RoleEnum.ADMIN),
    ]:
        db.add(User(officer_id=oid, mobile_number=mobile,
                    hashed_password=get_password_hash("password123"),
                    role=role, is_active=True))
    db.commit()

    case = Case(case_id_display=CASE_DISPLAY, fir_number="FIR-INT-1",
                fir_status=FIRStatus.APPROVED)
    db.add(case)
    db.commit()
    db.add_all([
        StatementRecord(case_id=case.id, person_reference="Ravi", statement_type="Witness"),
        VehicleRecord(case_id=case.id, registration_number="KA01AB1234", vehicle_type="Car"),
        CDRRecord(case_id=case.id, phone_number="9111111111", other_phone="9222222222"),
        FinancialRecord(case_id=case.id, sender="ACC-1", receiver="ACC-2"),
        Evidence(evidence_id_display=EVIDENCE_DISPLAY, case_id=case.id,
                 sha256_hash="a" * 64, storage_reference=SECRET_STORAGE_REF),
    ])
    db.commit()
    db.close()
    yield
    if previous is not None:
        app.dependency_overrides[get_db] = previous
    else:
        app.dependency_overrides.pop(get_db, None)
    Base.metadata.drop_all(bind=engine)
    if os.path.exists(db_file.name):
        os.remove(db_file.name)


def H(oid):
    return {"Authorization": f"Bearer {create_access_token(data={'sub': oid})}"}


@pytest.mark.parametrize("oid", ["INT-SUP", "INT-ADM"])
def test_supervisor_and_admin_get_valid_json(oid):
    r = client.get(f"/integration/cases/{CASE_DISPLAY}", headers=H(oid))
    assert r.status_code == 200
    body = r.json()  # fails if the response is not valid JSON
    assert body["case"]["case_id"] == CASE_DISPLAY
    assert body["case"]["fir_number"] == "FIR-INT-1"
    assert body["case"]["status"] == "Active"
    assert body["case"]["fir_status"] == "APPROVED"
    assert body["entities"]["persons"] == [{"name": "Ravi", "role": "Witness"}]
    assert body["entities"]["phones"] == [{"number": "9111111111", "other": "9222222222"}]
    assert body["entities"]["vehicles"] == [{"reg": "KA01AB1234", "type": "Car"}]
    assert body["entities"]["bank_accounts"] == [{"sender": "ACC-1", "receiver": "ACC-2"}]
    ev = body["evidence_metadata"]
    assert len(ev) == 1
    assert ev[0]["id"] == EVIDENCE_DISPLAY
    assert ev[0]["hash"] == "a" * 64
    assert isinstance(ev[0]["status"], str)


def test_no_storage_reference_leaked():
    r = client.get(f"/integration/cases/{CASE_DISPLAY}", headers=H("INT-SUP"))
    assert SECRET_STORAGE_REF not in r.text
    assert "storage_reference" not in r.text


@pytest.mark.parametrize("oid", ["INT-IO", "INT-SO"])
def test_io_and_so_forbidden(oid):
    r = client.get(f"/integration/cases/{CASE_DISPLAY}", headers=H(oid))
    assert r.status_code == 403


def test_unauthenticated_rejected():
    r = client.get(f"/integration/cases/{CASE_DISPLAY}")
    assert r.status_code in (401, 403)


def test_unknown_case_returns_404_for_supervisor():
    r = client.get("/integration/cases/DOES-NOT-EXIST", headers=H("INT-SUP"))
    assert r.status_code == 404

# ---------- Task 3 additions: FIR-state gate, auditing, contract guard ----------

def make_case(fir_status, archived_evidence=False):
    display = f"PRM-INT-{uuid.uuid4().hex[:6].upper()}"
    db = TestingSessionLocal()
    try:
        case = Case(case_id_display=display, fir_number="FIR-X", fir_status=fir_status)
        db.add(case)
        db.commit()
        if archived_evidence:
            db.add(Evidence(evidence_id_display=f"EV-{uuid.uuid4().hex[:6].upper()}",
                            case_id=case.id, sha256_hash="b" * 64,
                            storage_reference="x.bin", status=EvidenceStatus.ARCHIVED))
            db.commit()
    finally:
        db.close()
    return display


def audit_count(**filters):
    db = TestingSessionLocal()
    try:
        return db.query(AuditLog).filter_by(**filters).count()
    finally:
        db.close()


@pytest.mark.parametrize("state", [FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE])
def test_allowed_fir_states_return_200(state):
    display = make_case(state)
    r = client.get(f"/integration/cases/{display}", headers=H("INT-SUP"))
    assert r.status_code == 200


@pytest.mark.parametrize("state", [
    FIRStatus.DRAFT, FIRStatus.SUBMITTED, FIRStatus.PENDING_SI_APPROVAL,
    FIRStatus.REJECTED, FIRStatus.CLOSED,
])
def test_blocked_fir_states_return_identical_404(state):
    display = make_case(state)
    blocked = client.get(f"/integration/cases/{display}", headers=H("INT-SUP"))
    missing = client.get("/integration/cases/DOES-NOT-EXIST", headers=H("INT-SUP"))
    assert blocked.status_code == 404
    assert blocked.json() == missing.json()


def test_successful_read_is_audited_once():
    before = audit_count(action="INTEGRATION_CASE_READ", case_id=CASE_DISPLAY,
                         officer_id="INT-SUP", result="SUCCESS")
    r = client.get(f"/integration/cases/{CASE_DISPLAY}", headers=H("INT-SUP"))
    assert r.status_code == 200
    after = audit_count(action="INTEGRATION_CASE_READ", case_id=CASE_DISPLAY,
                        officer_id="INT-SUP", result="SUCCESS")
    assert after == before + 1


def test_blocked_fir_state_is_audited():
    display = make_case(FIRStatus.DRAFT)
    r = client.get(f"/integration/cases/{display}", headers=H("INT-SUP"))
    assert r.status_code == 404
    assert audit_count(action="INTEGRATION_ACCESS_DENIED", case_id=display,
                       result="FAILED") == 1


@pytest.mark.parametrize("oid", ["INT-IO", "INT-SO"])
def test_role_denial_is_audited(oid):
    before = audit_count(action="INTEGRATION_ACCESS_DENIED", officer_id=oid, result="FAILED")
    r = client.get(f"/integration/cases/{CASE_DISPLAY}", headers=H(oid))
    assert r.status_code == 403
    after = audit_count(action="INTEGRATION_ACCESS_DENIED", officer_id=oid, result="FAILED")
    assert after == before + 1


def test_unknown_case_writes_no_audit_row():
    db = TestingSessionLocal()
    try:
        before = db.query(AuditLog).count()
    finally:
        db.close()
    r = client.get("/integration/cases/DOES-NOT-EXIST", headers=H("INT-SUP"))
    assert r.status_code == 404
    db = TestingSessionLocal()
    try:
        after = db.query(AuditLog).count()
    finally:
        db.close()
    assert after == before


def test_archived_evidence_still_returned():
    display = make_case(FIRStatus.APPROVED, archived_evidence=True)
    body = client.get(f"/integration/cases/{display}", headers=H("INT-SUP")).json()
    assert len(body["evidence_metadata"]) == 1
    assert body["evidence_metadata"][0]["status"] == "ARCHIVED"


def test_response_contract_unchanged():
    body = client.get(f"/integration/cases/{CASE_DISPLAY}", headers=H("INT-SUP")).json()
    assert set(body.keys()) == {"case", "entities", "evidence_metadata"}
    assert set(body["case"].keys()) == {"case_id", "fir_number", "status", "fir_status", "registration_date"}
    assert set(body["entities"].keys()) == {"persons", "phones", "vehicles", "bank_accounts"}
    assert set(body["evidence_metadata"][0].keys()) == {"id", "hash", "status"}


@pytest.mark.parametrize("state,expected_status", [
    (FIRStatus.APPROVED, "Active"),
    (FIRStatus.INVESTIGATION_ACTIVE, "Under Investigation"),
])
def test_status_is_mapped_and_fir_status_reported(state, expected_status):
    display = make_case(state)
    body = client.get(f"/integration/cases/{display}", headers=H("INT-SUP")).json()
    assert body["case"]["status"] == expected_status
    assert body["case"]["fir_status"] == state.value
    assert body["case"]["case_id"] == display
    assert body["case"]["fir_number"] == "FIR-X"
    assert "registration_date" in body["case"]


def test_integration_read_does_not_modify_stored_case_status():
    display = make_case(FIRStatus.APPROVED)

    def stored():
        db = TestingSessionLocal()
        try:
            return db.query(Case).filter(Case.case_id_display == display).first().status
        finally:
            db.close()

    before = stored()
    assert client.get(f"/integration/cases/{display}", headers=H("INT-SUP")).status_code == 200
    assert stored() == before
