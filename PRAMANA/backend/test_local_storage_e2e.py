"""End-to-end evidence tests using the persistent LOCAL storage backend.

Real upload/verify endpoints, a temporary SQLite file and a temporary evidence folder.
Synthetic data only. Run only with DATABASE_URL pointing at a temp SQLite file.
"""
import io
import os
import shutil
import tempfile
import uuid

_db_url = os.environ.get("DATABASE_URL", "")
_allowed = ("sqlite:////tmp/", f"sqlite:///{tempfile.gettempdir()}/")
if not _db_url.startswith(_allowed):
    raise RuntimeError(
        "Refusing to run: set DATABASE_URL to a sqlite file under a temp directory "
        "so the real pramana.db can never be touched."
    )

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.api import evidence as evidence_module
from app.database import Base, get_db
from app.models.domain import (
    User, Officer, PoliceStation, Case, Evidence, RoleEnum, FIRStatus,
)
from app.security.auth import get_password_hash, create_access_token
from app.services.integrity_service import integrity_service
from app.services.audit_service import audit_service
from app.services.storage import LocalFileStorage

_tmpdir = tempfile.mkdtemp(prefix="dhristi_localstore_e2e_")
_db_path = os.path.join(_tmpdir, "e2e.db")
assert "pramana.db" not in _db_path
engine = create_engine(f"sqlite:///{_db_path}", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)

CONTENT = b"SYNTHETIC LOCAL-STORAGE EVIDENCE \x00\x01\x02 end-to-end"


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    st = PoliceStation(name="Station L", district="D", state="S")
    db.add(st)
    db.commit()
    u = User(officer_id="IO-L", mobile_number="9300000001",
             hashed_password=get_password_hash("password123"),
             role=RoleEnum.IO, is_active=True)
    db.add(u)
    db.commit()
    db.add(Officer(user_id=u.id, station_id=st.id, name="IO-L", rank="X"))
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    shutil.rmtree(_tmpdir, ignore_errors=True)


@pytest.fixture
def root(tmp_path, monkeypatch):
    """Point the evidence API at a LOCAL storage folder inside pytest's temp dir."""
    r = tmp_path / "evidence"
    monkeypatch.setattr(evidence_module, "storage", LocalFileStorage(r))
    return r


def H():
    return {"Authorization": f"Bearer {create_access_token(data={'sub': 'IO-L'})}"}


def make_case():
    db = TestingSessionLocal()
    try:
        creator = db.query(User).filter(User.officer_id == "IO-L").first()
        st = db.query(PoliceStation).filter(PoliceStation.name == "Station L").first()
        c = Case(
            case_id_display=f"PRM-L-{uuid.uuid4().hex[:6].upper()}",
            fir_number=f"FIR-{uuid.uuid4().hex[:6]}",
            station_id=st.id,
            fir_status=FIRStatus.INVESTIGATION_ACTIVE,
            created_by_id=creator.id,
        )
        c.integrity_hash = integrity_service.generate_case_hash(c)
        db.add(c)
        db.commit()
        return c.id
    finally:
        db.close()


def upload(case_id, content=CONTENT):
    return client.post(
        f"/cases/{case_id}/evidence", headers=H(),
        data={"evidence_type": "Document", "description": "synthetic"},
        files={"file": ("clip.pdf", io.BytesIO(content), "application/pdf")},
    )


def verify(case_id, eid):
    return client.post(f"/cases/{case_id}/evidence/{eid}/verify", headers=H())


def db_row(eid):
    db = TestingSessionLocal()
    try:
        e = db.query(Evidence).filter(Evidence.id == eid).first()
        return {"ref": e.storage_reference, "sha": e.sha256_hash,
                "integrity_status": e.integrity_status}
    finally:
        db.close()


def uploaded():
    cid = make_case()
    r = upload(cid)
    assert r.status_code == 200, r.text
    return cid, r.json()["id"]


def test_upload_stores_file_on_disk_and_verifies(root):
    cid, eid = uploaded()
    row = db_row(eid)
    assert [p.name for p in root.iterdir()] == [row["ref"]]
    assert (root / row["ref"]).read_bytes() == CONTENT
    r = verify(cid, eid)
    assert r.status_code == 200, r.text
    assert r.json()["verified"] is True
    assert r.json()["stored_hash"] == r.json()["calculated_hash"] == row["sha"]


def test_evidence_survives_storage_restart(root, monkeypatch):
    cid, eid = uploaded()
    # simulate a backend restart: brand-new storage object over the same folder
    monkeypatch.setattr(evidence_module, "storage", LocalFileStorage(root))
    r = verify(cid, eid)
    assert r.status_code == 200, r.text
    assert r.json()["verified"] is True


def test_deleted_file_reports_integrity_violation(root):
    cid, eid = uploaded()
    (root / db_row(eid)["ref"]).unlink()
    r = verify(cid, eid)
    assert r.status_code == 200, r.text
    assert r.json()["verified"] is False
    assert r.json()["status"] == "INTEGRITY_VIOLATION"
    assert r.json()["message"] == "Evidence file missing from storage"


def test_tampered_file_is_detected(root):
    cid, eid = uploaded()
    (root / db_row(eid)["ref"]).write_bytes(CONTENT + b"TAMPERED")
    r = verify(cid, eid)
    assert r.status_code == 200, r.text
    assert r.json()["verified"] is False
    assert r.json()["stored_hash"] != r.json()["calculated_hash"]


def test_unavailable_folder_is_503_and_record_untouched(root):
    cid, eid = uploaded()
    before = db_row(eid)
    moved = root.parent / "evidence-moved"
    root.rename(moved)  # folder "unmounted"
    try:
        r = verify(cid, eid)
        assert r.status_code == 503, r.text
        assert r.json()["detail"]["status"] == "VERIFICATION_UNAVAILABLE"
        assert db_row(eid) == before  # not marked as tampering
    finally:
        moved.rename(root)


def test_upload_fails_with_503_when_root_is_not_a_folder(tmp_path, monkeypatch):
    blocker = tmp_path / "blocker"
    blocker.write_bytes(b"x")
    monkeypatch.setattr(evidence_module, "storage", LocalFileStorage(blocker))
    cid = make_case()
    r = upload(cid)
    assert r.status_code == 503, r.text
    db = TestingSessionLocal()
    try:
        assert db.query(Evidence).filter(Evidence.case_id == cid).count() == 0
    finally:
        db.close()


def test_audit_chain_still_valid(root):
    cid, eid = uploaded()
    verify(cid, eid)
    db = TestingSessionLocal()
    try:
        assert audit_service.verify_audit_chain(db)["valid"] is True
    finally:
        db.close()
