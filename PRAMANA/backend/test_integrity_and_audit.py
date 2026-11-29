import pytest
import os
import io
import tempfile
import uuid
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.models.domain import User, Officer, PoliceStation, Case, Evidence, AuditLog, RoleEnum, FIRStatus
from app.security.auth import get_password_hash, create_access_token
from app.services.audit_service import audit_service
from app.services.integrity_service import integrity_service
from app.services.storage import storage
from minio.error import S3Error

db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
db_file.close()

TEST_DATABASE_URL = f"sqlite:///{db_file.name}"
engine = create_engine(TEST_DATABASE_URL, connect_args={"check_same_thread": False})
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
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    
    db = TestingSessionLocal()
    station = PoliceStation(name="Test Station", district="Central", state="State")
    db.add(station)
    db.commit()

    def mk(oid, mobile, role):
        u = User(
            officer_id=oid,
            mobile_number=mobile,
            hashed_password=get_password_hash("password123"),
            role=role,
            is_active=True,
        )
        db.add(u)
        db.commit()
        db.add(Officer(user_id=u.id, station_id=station.id, name=oid, rank="X"))
        db.commit()

    mk("OFF-TEST-101", "9999999999", RoleEnum.IO)
    mk("SI-TEST-201", "8888888888", RoleEnum.SO)
    mk("SUP-TEST-301", "7777777777", RoleEnum.SUPERVISOR)
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    if os.path.exists(db_file.name):
        os.remove(db_file.name)

def get_auth_header(role="Investigating Officer"):
    token = create_access_token(data={"sub": "OFF-TEST-101", "role": role})
    return {"Authorization": f"Bearer {token}"}

def get_si_auth_header():
    token = create_access_token(data={"sub": "SI-TEST-201", "role": "Station Officer"})
    return {"Authorization": f"Bearer {token}"}

def get_sup_auth_header():
    token = create_access_token(data={"sub": "SUP-TEST-301", "role": "Department Supervisor"})
    return {"Authorization": f"Bearer {token}"}

def test_audit_chain_verification():
    db = TestingSessionLocal()
    user = db.query(User).filter(User.officer_id == "OFF-TEST-101").first()
    audit_service.record_event(db, action="LOGIN", user=user, description="Test event 1")
    audit_service.record_event(db, action="CASE_CREATED", user=user, case_id="PRM-2026-TEST", description="Test event 2")
    db.commit()

    res = client.get("/audit/verify", headers=get_sup_auth_header())
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is True, f"Audit verification failed: {data}"
    assert data["verified_events"] >= 2

    # Tamper with an audit event
    log1 = db.query(AuditLog).order_by(AuditLog.id.asc()).first()
    log1.action = "TAMPERED_ACTION"
    db.commit()

    res_tampered = client.get("/audit/verify", headers=get_sup_auth_header())
    assert res_tampered.status_code == 200
    data_tampered = res_tampered.json()
    assert data_tampered["valid"] is False
    assert data_tampered["tampered"] is True
    assert data_tampered["failed_event_id"] == log1.id
    db.close()

def test_fir_workflow_and_authorization():
    headers = get_auth_header()
    si_headers = get_si_auth_header()

    # 1. File FIR
    fir_payload = {
        "fir_number": "FIR-TEST-1001",
        "station_id": 1,
        "district": "Central",
        "state": "State",
        "date_of_registration": "2026-09-25T10:00:00Z",
        "offence_sections": "Sec 420 IPC",
        "complainant_info": "John Doe",
        "description": "Fraudulent transaction",
        "priority": "High"
    }
    res = client.post("/cases/file-fir", json=fir_payload, headers=headers)
    assert res.status_code == 200, res.text
    case_data = res.json()
    case_id = case_data["id"]
    assert case_data["fir_status"] == "PENDING_SI_APPROVAL"

    # 2. Attempt evidence upload before SI approval -> 403 Forbidden
    file_content = b"UNAUTHORIZED EVIDENCE BEFORE SI APPROVAL"
    ev_res = client.post(
        f"/cases/{case_id}/evidence",
        headers=headers,
        data={"evidence_type": "Document", "description": "Test Evidence File"},
        files={"file": ("test.txt", io.BytesIO(file_content), "text/plain")}
    )
    assert ev_res.status_code == 403

    # 3. Approve FIR as SI -> APPROVED (approval no longer auto-starts investigation)
    approve_res = client.post(f"/cases/{case_id}/approve", headers=si_headers)
    assert approve_res.status_code == 200, approve_res.text
    assert approve_res.json()["fir_status"] == "APPROVED"

    # 4. Separate start-investigation request (SO of the case's station)
    start_res = client.post(f"/cases/{case_id}/start-investigation", headers=si_headers)
    assert start_res.status_code == 200, start_res.text
    assert start_res.json()["fir_status"] == "INVESTIGATION_ACTIVE"

    # 5. Evidence upload now succeeds
    ev_res_ok = client.post(
        f"/cases/{case_id}/evidence",
        headers=headers,
        data={"evidence_type": "Document", "description": "Authorized Evidence File"},
        files={"file": ("test.txt", io.BytesIO(file_content), "text/plain")}
    )
    assert ev_res_ok.status_code == 200

def test_evidence_verification_and_tampering():
    db = TestingSessionLocal()
    user = db.query(User).filter(User.officer_id == "OFF-TEST-101").first()
    case = Case(
        case_id_display="PRM-2026-9999",
        fir_number="FIR/9999",
        station_id=1,
        fir_status=FIRStatus.INVESTIGATION_ACTIVE,
        created_by_id=user.id
    )
    db.add(case)
    db.commit()
    case_id = case.id
    db.close()

    headers = get_auth_header()
    
    # Upload test evidence
    file_content = b"ORIGINAL EVIDENCE CONTENT 12345"
    response = client.post(
        f"/cases/{case_id}/evidence",
        headers=headers,
        data={"evidence_type": "Document", "description": "Test Evidence File"},
        files={"file": ("test.txt", io.BytesIO(file_content), "text/plain")}
    )
    assert response.status_code == 200
    ev_data = response.json()
    evidence_id = ev_data["id"]

    # Verify immediately -> VERIFIED
    verify_res = client.post(f"/cases/{case_id}/evidence/{evidence_id}/verify", headers=headers)
    assert verify_res.status_code == 200
    assert verify_res.json()["status"] == "VERIFIED"

    # Fetch storage_reference from database
    db = TestingSessionLocal()
    ev_record = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    storage_ref = ev_record.storage_reference
    db.close()

    # Simulate tampered file content by modifying underlying file in storage
    tampered_bytes = b"TAMPERED EVIDENCE CONTENT 99999"
    STORE[storage_ref] = tampered_bytes

    # Verify again -> INTEGRITY VIOLATION
    verify_res_tampered = client.post(f"/cases/{case_id}/evidence/{evidence_id}/verify", headers=headers)
    assert verify_res_tampered.status_code == 200
    result_json = verify_res_tampered.json()
    assert result_json["status"] == "INTEGRITY_VIOLATION"
    assert result_json["verified"] is False
    assert result_json["stored_hash"] != result_json["calculated_hash"]

def test_case_integrity_verification():
    db = TestingSessionLocal()
    user = db.query(User).filter(User.officer_id == "OFF-TEST-101").first()
    case = Case(
        case_id_display="PRM-2026-CASE-INT",
        fir_number="FIR/CASE-INT",
        station_id=1,
        fir_status=FIRStatus.INVESTIGATION_ACTIVE,
        created_by_id=user.id
    )
    case.integrity_hash = integrity_service.generate_case_hash(case)
    db.add(case)
    db.commit()
    c_id = case.id

    headers = get_auth_header()
    res = client.post(f"/cases/{c_id}/verify-integrity", headers=headers)
    assert res.status_code == 200
    assert res.json()["status"] == "VERIFIED"

    # Simulate unauthorized database modification directly in SQL without API
    case_db = db.query(Case).filter(Case.id == c_id).first()
    case_db.description = "UNAUTHORIZED TAMPERING DIRECTLY IN DATABASE"
    db.commit()

    res_tampered = client.post(f"/cases/{c_id}/verify-integrity", headers=headers)
    assert res_tampered.status_code == 200
    assert res_tampered.json()["status"] == "INTEGRITY_VIOLATION"
    assert res_tampered.json()["verified"] is False
    db.close()
