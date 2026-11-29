import io
import os
import tempfile
import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from minio.error import S3Error
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.models.domain import (
    User, Officer, PoliceStation, Case, Evidence, AuditLog, RoleEnum, FIRStatus,
)
from app.security.auth import get_password_hash, create_access_token
from app.services.integrity_service import integrity_service
from app.services.storage import storage
import app.api.evidence as evidence_module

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

    mk("IO-A", "9000000001", RoleEnum.IO, sa)
    mk("IO-B", "9000000002", RoleEnum.IO, sb)
    mk("SO-A", "9000000003", RoleEnum.SO, sa)
    mk("SO-B", "9000000004", RoleEnum.SO, sb)
    mk("SUP-1", "9000000005", RoleEnum.SUPERVISOR)
    mk("ADM-1", "9000000006", RoleEnum.ADMIN)
    mk("IO-NOPROFILE", "9000000007", RoleEnum.IO)
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    if os.path.exists(db_file.name):
        os.remove(db_file.name)


def H(officer_id):
    return {"Authorization": f"Bearer {create_access_token(data={'sub': officer_id})}"}


def station_id(name):
    db = TestingSessionLocal()
    try:
        return db.query(PoliceStation).filter(PoliceStation.name == name).first().id
    finally:
        db.close()


def make_case(creator_oid, station_name, fir_status):
    db = TestingSessionLocal()
    try:
        creator = db.query(User).filter(User.officer_id == creator_oid).first()
        c = Case(
            case_id_display=f"PRM-T-{uuid.uuid4().hex[:6].upper()}",
            fir_number=f"FIR-{uuid.uuid4().hex[:6]}",
            station_id=station_id(station_name),
            fir_status=fir_status,
            created_by_id=creator.id,
        )
        c.integrity_hash = integrity_service.generate_case_hash(c)
        db.add(c)
        db.commit()
        return c.id
    finally:
        db.close()


def upload(case_id, oid, content=b"EVIDENCE-123", name="a.txt"):
    return client.post(
        f"/cases/{case_id}/evidence", headers=H(oid),
        data={"evidence_type": "Document", "description": "t"},
        files={"file": (name, io.BytesIO(content), "text/plain")},
    )


FIR_BODY = {"fir_number": "FIR-X", "district": "D", "state": "S", "priority": "High"}


# ---------- case visibility ----------
def test_case_visibility_by_role():
    cid = make_case("IO-A", "Station A", FIRStatus.PENDING_SI_APPROVAL)
    assert client.get(f"/cases/{cid}", headers=H("IO-A")).status_code == 200
    assert client.get(f"/cases/{cid}", headers=H("SO-A")).status_code == 200
    assert client.get(f"/cases/{cid}", headers=H("SUP-1")).status_code == 200
    assert client.get(f"/cases/{cid}", headers=H("ADM-1")).status_code == 200
    assert client.get(f"/cases/{cid}", headers=H("IO-B")).status_code == 404
    assert client.get(f"/cases/{cid}", headers=H("SO-B")).status_code == 404
    assert client.get(f"/cases/{cid}", headers=H("IO-NOPROFILE")).status_code == 404
    listed = [c["id"] for c in client.get("/cases/", headers=H("SO-B")).json()]
    assert cid not in listed
    listed_a = [c["id"] for c in client.get("/cases/", headers=H("SO-A")).json()]
    assert cid in listed_a


# ---------- FIR creation station ----------
def test_file_fir_station_rules():
    a, b = station_id("Station A"), station_id("Station B")
    r = client.post("/cases/file-fir", json={**FIR_BODY, "station_id": b}, headers=H("IO-A"))
    assert r.status_code == 200 and r.json()["station_id"] == a  # request value ignored
    assert client.post("/cases/file-fir", json={**FIR_BODY, "station_id": a},
                       headers=H("IO-NOPROFILE")).status_code == 400
    assert client.post("/cases/file-fir", json=FIR_BODY, headers=H("SUP-1")).status_code == 400
    assert client.post("/cases/file-fir", json={**FIR_BODY, "station_id": 9999},
                       headers=H("SUP-1")).status_code == 400
    r = client.post("/cases/file-fir", json={**FIR_BODY, "station_id": b}, headers=H("SUP-1"))
    assert r.status_code == 200 and r.json()["station_id"] == b


# ---------- FIR workflow ----------
def test_fir_workflow_roles_and_stations():
    r = client.post("/cases/file-fir", json=FIR_BODY, headers=H("IO-A"))
    cid = r.json()["id"]
    assert r.json()["fir_status"] == "PENDING_SI_APPROVAL"

    assert client.post(f"/cases/{cid}/approve", headers=H("IO-A")).status_code == 403
    assert client.post(f"/cases/{cid}/approve", headers=H("ADM-1")).status_code == 403
    assert client.post(f"/cases/{cid}/approve", headers=H("SO-B")).status_code == 404
    assert client.post(f"/cases/{cid}/start-investigation", headers=H("SO-A")).status_code == 409

    ok = client.post(f"/cases/{cid}/approve", headers=H("SO-A"))
    assert ok.status_code == 200 and ok.json()["fir_status"] == "APPROVED"

    assert client.post(f"/cases/{cid}/start-investigation", headers=H("IO-B")).status_code == 404
    assert client.post(f"/cases/{cid}/start-investigation", headers=H("IO-A")).status_code == 403
    st = client.post(f"/cases/{cid}/start-investigation", headers=H("SO-A"))
    assert st.status_code == 200 and st.json()["fir_status"] == "INVESTIGATION_ACTIVE"

    # denied approval must be audited and persisted
    db = TestingSessionLocal()
    n = db.query(AuditLog).filter(AuditLog.action == "ACCESS_DENIED").count()
    db.close()
    assert n >= 1


def test_no_self_approval():
    cid = client.post("/cases/file-fir", json=FIR_BODY, headers=H("SO-A")).json()["id"]
    assert client.post(f"/cases/{cid}/approve", headers=H("SO-A")).status_code == 403
    assert client.post(f"/cases/{cid}/approve", headers=H("SUP-1")).status_code == 200


# ---------- case editing ----------
def test_case_edit_rules():
    payload = {"fir_number": "EDITED", "district": "D2", "state": "S", "priority": "Low",
               "station_id": station_id("Station B")}
    approved = make_case("IO-A", "Station A", FIRStatus.APPROVED)
    assert client.put(f"/cases/{approved}", json=payload, headers=H("IO-A")).status_code == 403

    rejected = make_case("IO-A", "Station A", FIRStatus.REJECTED)
    assert client.put(f"/cases/{rejected}", json=payload, headers=H("IO-B")).status_code == 404
    assert client.put(f"/cases/{rejected}", json=payload, headers=H("SO-A")).status_code == 403
    ok = client.put(f"/cases/{rejected}", json=payload, headers=H("IO-A"))
    assert ok.status_code == 200
    assert ok.json()["fir_number"] == "EDITED"
    assert ok.json()["station_id"] == station_id("Station A")  # station not editable


# ---------- evidence access ----------
def test_evidence_access_boundaries():
    cid = make_case("IO-A", "Station A", FIRStatus.INVESTIGATION_ACTIVE)
    assert upload(cid, "IO-B").status_code == 404
    assert upload(cid, "IO-A").status_code == 200
    assert client.get(f"/cases/{cid}/evidence", headers=H("IO-B")).status_code == 404
    assert client.get(f"/cases/{cid}/evidence", headers=H("SO-A")).status_code == 200


def test_upload_size_limit(monkeypatch):
    monkeypatch.setattr(evidence_module, "MAX_UPLOAD_BYTES", 10)
    cid = make_case("IO-A", "Station A", FIRStatus.INVESTIGATION_ACTIVE)
    assert upload(cid, "IO-A", content=b"x" * 11).status_code == 413
    assert upload(cid, "IO-A", content=b"x" * 10).status_code == 200


def test_upload_blocked_before_approval():
    cid = make_case("IO-A", "Station A", FIRStatus.PENDING_SI_APPROVAL)
    assert upload(cid, "IO-A").status_code == 403


def test_archive_rules():
    cid = make_case("IO-A", "Station A", FIRStatus.INVESTIGATION_ACTIVE)
    ev = upload(cid, "IO-A").json()
    eid, ref_before = ev["id"], len(STORE)
    url = f"/cases/{cid}/evidence/{eid}/archive"
    assert client.post(url, json={"reason": "r"}, headers=H("IO-A")).status_code == 403
    assert client.post(url, json={"reason": "r"}, headers=H("SO-A")).status_code == 403
    assert client.post(url, json={"reason": "  "}, headers=H("SUP-1")).status_code == 400
    assert client.post(url, json={"reason": "duplicate item"}, headers=H("SUP-1")).status_code == 200
    assert client.post(url, json={"reason": "again"}, headers=H("SUP-1")).status_code == 409
    assert len(STORE) == ref_before  # object never deleted
    db = TestingSessionLocal()
    log = db.query(AuditLog).filter(AuditLog.action == "EVIDENCE_ARCHIVED").order_by(AuditLog.id.desc()).first()
    db.close()
    assert "duplicate item" in log.description


def test_evidence_audit_trail_roles():
    cid = make_case("IO-A", "Station A", FIRStatus.INVESTIGATION_ACTIVE)
    eid = upload(cid, "IO-A").json()["id"]
    url = f"/cases/{cid}/evidence/{eid}/audit"
    assert client.get(url, headers=H("IO-A")).status_code == 403
    assert client.get(url, headers=H("SO-A")).status_code == 403
    assert client.get(url, headers=H("SUP-1")).status_code == 200


def test_audit_endpoints_restricted():
    assert client.get("/audit/verify", headers=H("IO-A")).status_code == 403
    assert client.get("/audit/verify", headers=H("SUP-1")).status_code == 200


# ---------- evidence integrity vs outage ----------
def test_verify_ok_tampered_missing_and_outage(monkeypatch):
    cid = make_case("IO-A", "Station A", FIRStatus.INVESTIGATION_ACTIVE)
    ev = upload(cid, "IO-A", content=b"ORIGINAL").json()
    eid = ev["id"]
    url = f"/cases/{cid}/evidence/{eid}/verify"

    def stored():
        db = TestingSessionLocal()
        try:
            e = db.query(Evidence).filter(Evidence.id == eid).first()
            return e.storage_reference, e.sha256_hash, e.integrity_status
        finally:
            db.close()

    ref, hash_before, _ = stored()

    # 1. normal verification, and unauthorized user gets 404
    r = client.post(url, headers=H("IO-A"))
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"
    assert client.post(url, headers=H("IO-B")).status_code == 404

    # 2. outage (generic exception): 503, record NOT marked as violated
    def boom(name):
        raise ConnectionError("minio down")

    with monkeypatch.context() as m:
        m.setattr(storage, "download_stream", boom)
        r = client.post(url, headers=H("IO-A"))
    assert r.status_code == 503
    assert r.json()["detail"]["status"] == "VERIFICATION_UNAVAILABLE"
    _, h, s = stored()
    assert h == hash_before and s == "VERIFIED"

    # 2b. storage server error (S3Error with a non-missing code) is also an outage
    def server_error(name):
        raise S3Error(None, "InternalError", "server error", "res", "rid", "hid")

    with monkeypatch.context() as m:
        m.setattr(storage, "download_stream", server_error)
        r = client.post(url, headers=H("IO-A"))
    assert r.status_code == 503
    assert r.json()["detail"]["status"] == "VERIFICATION_UNAVAILABLE"
    _, h, s = stored()
    assert h == hash_before and s == "VERIFIED"

    # 2c. fixture's fake storage is active again after the outage blocks
    r = client.post(url, headers=H("IO-A"))
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"

    # 3. genuine tampering
    STORE[ref] = b"TAMPERED"
    r = client.post(url, headers=H("IO-A"))
    assert r.status_code == 200
    assert r.json()["status"] == "INTEGRITY_VIOLATION"
    _, h, s = stored()
    assert h == hash_before and s == "INTEGRITY_VIOLATION"

    # 4. genuinely missing object (storage answers NoSuchKey)
    del STORE[ref]
    r = client.post(url, headers=H("IO-A"))
    assert r.status_code == 200 and r.json()["status"] == "INTEGRITY_VIOLATION"
    assert r.json()["calculated_hash"] is None
    _, h, s = stored()
    assert h == hash_before and s == "INTEGRITY_VIOLATION"


def test_storage_module_imports_without_minio():
    import importlib
    import app.services.storage as st
    importlib.reload(st)  # must not try to reach MinIO at import time
    assert st.storage is not None


# ---------- production configuration safety ----------
def test_production_config_validation():
    import secrets
    from app.config import Settings, validate_production_settings

    good = dict(
        ENV="production",
        DEMO_MODE=False,
        SECRET_KEY=secrets.token_hex(24),
        MINIO_ACCESS_KEY="evidence-svc",
        MINIO_SECRET_KEY=secrets.token_hex(16),
    )
    validate_production_settings(Settings(**good))  # a safe config must not raise

    unsafe = {
        "known default key": {"SECRET_KEY": "supersecretkey-for-prototype-only-do-not-use-in-production"},
        "placeholder key": {"SECRET_KEY": "change-me-" + "x" * 40},
        "empty key": {"SECRET_KEY": ""},
        "short key": {"SECRET_KEY": "abc123"},
        "demo mode on": {"DEMO_MODE": True},
        "default minio access key": {"MINIO_ACCESS_KEY": "minioadmin"},
        "default minio secret key": {"MINIO_SECRET_KEY": "minioadminpassword"},
        "ENV with odd case/spaces": {"ENV": " Production ", "SECRET_KEY": ""},
    }
    for label, override in unsafe.items():
        with pytest.raises(RuntimeError):
            validate_production_settings(Settings(**{**good, **override}))

    # development keeps working with defaults
    validate_production_settings(Settings(ENV="development"))


# ---------- audit log routes and denied-action persistence ----------
def test_audit_log_routes_restricted():
    for path in ("/audit/logs", "/audit-logs"):
        assert client.get(path, headers=H("IO-A")).status_code == 403
        assert client.get(path, headers=H("SO-A")).status_code == 403
        assert client.get(path, headers=H("SUP-1")).status_code == 200
        assert client.get(path, headers=H("ADM-1")).status_code == 200
        assert client.get(path).status_code in (401, 403)  # no token


def _denied_count(fragment):
    from app.models.domain import AuditLog
    db = TestingSessionLocal()
    try:
        return db.query(AuditLog).filter(
            AuditLog.action == "ACCESS_DENIED",
            AuditLog.description.like(f"%{fragment}%"),
        ).count()
    finally:
        db.close()


def test_denied_approve_reject_audit_persisted():
    cid = make_case("IO-A", "Station A", FIRStatus.PENDING_SI_APPROVAL)

    before = _denied_count("IO-A unauthorized to approve")
    assert client.post(f"/cases/{cid}/approve", headers=H("IO-A")).status_code == 403
    assert _denied_count("IO-A unauthorized to approve") == before + 1

    before = _denied_count("IO-A unauthorized to reject")
    assert client.post(f"/cases/{cid}/reject", headers=H("IO-A")).status_code == 403
    assert _denied_count("IO-A unauthorized to reject") == before + 1

    # the denied attempts must not have changed the FIR
    db = TestingSessionLocal()
    try:
        assert db.query(Case).filter(Case.id == cid).first().fir_status == FIRStatus.PENDING_SI_APPROVAL
    finally:
        db.close()


# ---------- records authorization ----------
IT_BODY = {"record_type": "Email", "suspect_info": "s", "narrative": "n"}


def test_records_follow_case_access():
    cid = make_case("IO-A", "Station A", FIRStatus.INVESTIGATION_ACTIVE)
    url = f"/cases/{cid}/records"

    # unauthorized officers: 404, same as a missing case
    for oid in ("IO-B", "SO-B"):
        assert client.get(url, headers=H(oid)).status_code == 404
        assert client.post(f"/cases/{cid}/it-records", headers=H(oid), json=IT_BODY).status_code == 404

    # authorized: creator, same-station SO, supervisor
    for oid in ("IO-A", "SO-A", "SUP-1"):
        assert client.get(url, headers=H(oid)).status_code == 200
    assert client.post(f"/cases/{cid}/it-records", headers=H("IO-A"), json=IT_BODY).status_code == 200

    # nothing was written by the denied attempts
    body = client.get(url, headers=H("IO-A")).json()
    assert len(body["it_records"]) == 1


# ---------- OTP and JWT ----------
def _jwt_payload(token):
    import base64, json
    seg = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(seg + "=" * (-len(seg) % 4)))


def _login(oid, mobile):
    return client.post("/auth/login", json={"officer_id": oid, "mobile_number": mobile, "password": "password123"})


def test_otp_demo_mode_and_jwt_role(monkeypatch):
    from app.config import settings

    # demo mode off: OTP must not be returned
    monkeypatch.setattr(settings, "DEMO_MODE", False)
    r = _login("IO-A", "9000000001")
    assert r.status_code == 200 and "mock_otp" not in r.json()

    # demo mode on (non-production): random 6-digit OTP returned, login completes
    monkeypatch.setattr(settings, "DEMO_MODE", True)
    monkeypatch.setattr(settings, "ENV", "development")
    otp = _login("IO-A", "9000000001").json()["mock_otp"]
    assert len(otp) == 6 and otp.isdigit()
    r = client.post("/auth/verify-otp", json={"officer_id": "IO-A", "otp_code": otp})
    assert r.status_code == 200
    assert _jwt_payload(r.json()["access_token"])["role"] == RoleEnum.IO.value

    # the same OTP cannot be used twice
    assert client.post("/auth/verify-otp", json={"officer_id": "IO-A", "otp_code": otp}).status_code == 400

    # demo mode on but production env: OTP still not returned
    monkeypatch.setattr(settings, "ENV", "production")
    assert "mock_otp" not in _login("IO-A", "9000000001").json()


def test_inactive_user_cannot_verify_otp(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "DEMO_MODE", True)
    monkeypatch.setattr(settings, "ENV", "development")
    otp = _login("IO-NOPROFILE", "9000000007").json()["mock_otp"]

    db = TestingSessionLocal()
    u = db.query(User).filter(User.officer_id == "IO-NOPROFILE").first()
    u.is_active = False
    db.commit()
    try:
        r = client.post("/auth/verify-otp", json={"officer_id": "IO-NOPROFILE", "otp_code": otp})
        assert r.status_code == 403
        assert "access_token" not in r.json()
    finally:
        u.is_active = True
        db.commit()
        db.close()



def _verify(oid, code):
    return client.post("/auth/verify-otp", json={"officer_id": oid, "otp_code": code})


def _wrong_code(otp):
    return "000000" if otp != "000000" else "000001"


def test_otp_wrong_attempts_below_limit_then_success(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "DEMO_MODE", True)
    monkeypatch.setattr(settings, "ENV", "development")
    otp = _login("IO-A", "9000000001").json()["mock_otp"]
    for _ in range(settings.OTP_MAX_ATTEMPTS - 1):
        r = _verify("IO-A", _wrong_code(otp))
        assert r.status_code == 400 and r.json()["detail"] == "Invalid OTP"
    r = _verify("IO-A", otp)
    assert r.status_code == 200 and "access_token" in r.json()


def test_otp_locked_after_max_attempts(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "DEMO_MODE", True)
    monkeypatch.setattr(settings, "ENV", "development")
    otp = _login("IO-A", "9000000001").json()["mock_otp"]
    for _ in range(settings.OTP_MAX_ATTEMPTS - 1):
        assert _verify("IO-A", _wrong_code(otp)).status_code == 400
    r = _verify("IO-A", _wrong_code(otp))
    assert r.status_code == 429 and "access_token" not in r.json()
    # the correct OTP no longer works once the session is locked
    r = _verify("IO-A", otp)
    assert r.status_code == 400 and "access_token" not in r.json()
    # a fresh login issues a new OTP and works
    otp2 = _login("IO-A", "9000000001").json()["mock_otp"]
    assert _verify("IO-A", otp2).status_code == 200


def test_otp_failed_attempts_audited_without_otp(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "DEMO_MODE", True)
    monkeypatch.setattr(settings, "ENV", "development")
    otp = _login("IO-A", "9000000001").json()["mock_otp"]
    wrong = _wrong_code(otp)
    assert _verify("IO-A", wrong).status_code == 400
    db = TestingSessionLocal()
    try:
        row = db.query(AuditLog).filter(
            AuditLog.action == "ACCESS_DENIED", AuditLog.officer_id == "IO-A"
        ).order_by(AuditLog.id.desc()).first()
        assert row is not None
        assert "attempt 1 of" in row.description
        assert otp not in row.description and wrong not in row.description
    finally:
        db.close()


# ---- production configuration checks (test values only) ----
_GOOD = dict(
    ENV="production",
    DEMO_MODE=False,
    SECRET_KEY="Zq8vK3mT9xRb2LpW7nYd4HsJ6cFg1AeU5oXi0VtN",
    MINIO_ACCESS_KEY="svc-evidence-user",
    MINIO_SECRET_KEY="long-random-minio-secret-value-x9",
)


def _prod(**overrides):
    from app.config import Settings
    return Settings(**{**_GOOD, **overrides})


def test_prod_config_accepts_strong_values():
    from app.config import validate_production_settings
    validate_production_settings(_prod())


@pytest.mark.parametrize("overrides", [
    {"SECRET_KEY": ""},
    {"SECRET_KEY": "supersecretkey-for-prototype-only-do-not-use-in-production"},
    {"SECRET_KEY": "change-me-" + "x" * 30},
    {"SECRET_KEY": "Ab1"},
    {"SECRET_KEY": "a" * 40},
    {"DEMO_MODE": True},
    {"MINIO_ACCESS_KEY": "minioadmin"},
    {"MINIO_SECRET_KEY": "minioadminpassword"},
    {"MINIO_ACCESS_KEY": ""},
], ids=["empty", "known-default", "placeholder", "short", "low-variety",
        "demo-mode", "minio-default-access", "minio-default-secret", "minio-empty"])
def test_prod_config_rejects_unsafe(overrides):
    from app.config import validate_production_settings
    with pytest.raises(RuntimeError, match="Unsafe production configuration"):
        validate_production_settings(_prod(**overrides))


def test_unknown_env_fails_closed():
    from app.config import Settings, validate_production_settings
    with pytest.raises(RuntimeError, match="Unknown ENV"):
        validate_production_settings(Settings(ENV="prodution", SECRET_KEY=""))


def test_env_value_is_case_and_space_insensitive():
    from app.config import validate_production_settings
    with pytest.raises(RuntimeError, match="Unsafe production configuration"):
        validate_production_settings(_prod(ENV=" Production ", SECRET_KEY=""))


def test_dev_default_secret_is_random_and_strong():
    from app.config import Settings, validate_production_settings, apply_development_defaults
    a = Settings(ENV="development", SECRET_KEY="")
    b = Settings(ENV="development", SECRET_KEY="")
    validate_production_settings(a)
    apply_development_defaults(a)
    apply_development_defaults(b)
    assert len(a.SECRET_KEY) >= 32 and a.SECRET_KEY != b.SECRET_KEY
    c = Settings(ENV="development", SECRET_KEY="explicit-dev-key-123")
    apply_development_defaults(c)
    assert c.SECRET_KEY == "explicit-dev-key-123"
