"""
FIR lifecycle regression tests.

Section H3: timezone handling and integrity hashing.
Synthetic data and a fresh temporary SQLite file only. Run only with DATABASE_URL
pointing at a temp SQLite file so the real pramana.db can never be touched.

H3 contract:
  * Aware datetimes are real instants: converted to UTC, stored UTC-naive.
  * The initial hash is computed from the same value that SQLite will reload.
  * Naive datetimes keep their existing behaviour (stored as given).
"""
import hashlib
import json
import os
import shutil
import tempfile
import uuid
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
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.database import Base, get_db
from app.models.domain import User, Officer, PoliceStation, Case, RoleEnum, FIRStatus
from app.security.auth import get_password_hash, create_access_token
from app.services.integrity_service import integrity_service

_tmpdir = tempfile.mkdtemp(prefix="dhristi_fir_test_")
_db_path = os.path.join(_tmpdir, "fir_test.db")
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


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    # Re-set the override: other test files in the same process override get_db too.
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    sa = PoliceStation(name="Station A", district="D", state="S")
    db.add(sa)
    db.commit()
    for oid, mobile, role in (("IO-A", "9300000001", RoleEnum.IO),
                              ("SO-A", "9300000002", RoleEnum.SO)):
        u = User(officer_id=oid, mobile_number=mobile,
                 hashed_password=get_password_hash("password123"),
                 role=role, is_active=True)
        db.add(u)
        db.commit()
        db.add(Officer(user_id=u.id, station_id=sa.id, name=oid, rank="X"))
        db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    shutil.rmtree(_tmpdir, ignore_errors=True)


# ----------------------------- helpers -----------------------------

def H(officer_id):
    return {"Authorization": f"Bearer {create_access_token(data={'sub': officer_id})}"}


def fir_body(**extra):
    body = {
        "fir_number": f"FIR-{uuid.uuid4().hex[:6]}",
        "district": "D",
        "state": "S",
        "offence_sections": "IPC 420",
        "incident_location": "Synthetic Road",
        "description": "Synthetic description",
        "priority": "Medium",
    }
    body.update(extra)
    return body


def create_fir(**extra):
    r = client.post("/cases/file-fir", json=fir_body(**extra), headers=H("IO-A"))
    assert r.status_code == 200, r.text
    return r.json()["id"]


def load_case(case_pk):
    db = TestingSessionLocal()
    try:
        c = db.query(Case).filter(Case.id == case_pk).first()
        db.expunge(c)
        return c
    finally:
        db.close()


def hash_check(case_pk):
    """Independent check straight from the database: (is_valid, stored, calculated)."""
    db = TestingSessionLocal()
    try:
        c = db.query(Case).filter(Case.id == case_pk).first()
        return integrity_service.verify_case_integrity(c)
    finally:
        db.close()


def assert_verifies(case_pk):
    ok, stored, calc = hash_check(case_pk)
    assert ok, f"fresh case fails integrity: stored={stored} calculated={calc}"
    r = client.post(f"/cases/{case_pk}/verify-integrity", headers=H("IO-A"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["stored_hash"] == body["calculated_hash"]


# (input string, expected UTC-naive instant that must be stored)
AWARE_CASES = [
    pytest.param("2026-11-20T10:00:00Z", datetime(2026, 11, 20, 10, 0), id="utc-Z"),
    pytest.param("2026-11-20T10:00:00+05:30", datetime(2026, 11, 20, 4, 30), id="plus0530"),
    pytest.param("2026-11-20T01:00:00+05:30", datetime(2026, 11, 19, 19, 30), id="plus0530-prev-day"),
    pytest.param("2026-11-20T10:00:00-04:00", datetime(2026, 11, 20, 14, 0), id="minus0400"),
]
DATE_FIELDS = ["incident_date", "date_of_registration"]


# ============================ H3: timezone ============================

@pytest.mark.parametrize("field", DATE_FIELDS)
def test_h3_naive_input_verifies_and_is_stored_as_given(field):
    pk = create_fir(**{field: "2026-11-20T10:00:00"})
    assert_verifies(pk)
    assert getattr(load_case(pk), field) == datetime(2026, 11, 20, 10, 0)


@pytest.mark.parametrize("field", DATE_FIELDS)
@pytest.mark.parametrize("raw,expected", AWARE_CASES)
def test_h3_aware_input_verifies_immediately_after_creation(field, raw, expected):
    pk = create_fir(**{field: raw})
    assert_verifies(pk)


@pytest.mark.parametrize("field", DATE_FIELDS)
@pytest.mark.parametrize("raw,expected", AWARE_CASES)
def test_h3_aware_input_is_persisted_as_equivalent_utc_instant(field, raw, expected):
    pk = create_fir(**{field: raw})
    stored = getattr(load_case(pk), field)
    assert stored.tzinfo is None
    assert stored == expected


def test_h3_missing_dates_still_verify():
    pk = create_fir()
    assert_verifies(pk)
    c = load_case(pk)
    assert c.incident_date is None and c.date_of_registration is None


def _make_rejected_case():
    pk = create_fir(incident_date="2026-11-20T10:00:00")
    r = client.post(f"/cases/{pk}/reject", json={"rejection_reason": "fix"}, headers=H("SO-A"))
    assert r.status_code == 200, r.text
    assert load_case(pk).fir_status == FIRStatus.REJECTED
    return pk


@pytest.mark.parametrize("raw,expected", AWARE_CASES)
def test_h3_rejected_case_update_with_aware_dates_stays_verifiable(raw, expected):
    pk = _make_rejected_case()
    r = client.put(f"/cases/{pk}", json=fir_body(incident_date=raw, date_of_registration=raw),
                   headers=H("IO-A"))
    assert r.status_code == 200, r.text
    c = load_case(pk)
    assert c.incident_date == expected
    assert c.date_of_registration == expected
    assert_verifies(pk)


def test_h3_rejected_case_update_with_naive_dates_stays_verifiable():
    pk = _make_rejected_case()
    r = client.put(f"/cases/{pk}", json=fir_body(incident_date="2026-11-21T09:15:00"),
                   headers=H("IO-A"))
    assert r.status_code == 200, r.text
    assert load_case(pk).incident_date == datetime(2026, 11, 21, 9, 15)
    assert_verifies(pk)


def test_h3_existing_naive_hash_algorithm_is_unchanged():
    """Pins the exact historical hash for a naive-date case so old hashes stay valid."""
    c = Case(
        case_id_display="PRM-PIN-0001", fir_number="FIR-PIN", station_id=1,
        district="D", state="S",
        date_of_registration=datetime(2026, 11, 1, 8, 30),
        offence_sections="IPC 420", complainant_info="C",
        incident_date=datetime(2026, 11, 20, 10, 0),
        incident_location="L", description="Desc", priority="Medium",
        created_by_id=7, fir_status=FIRStatus.PENDING_SI_APPROVAL,
    )
    expected_dict = {
        "case_id_display": "PRM-PIN-0001", "fir_number": "FIR-PIN", "station_id": 1,
        "district": "D", "state": "S",
        "date_of_registration": "2026-11-01T08:30:00",
        "offence_sections": "IPC 420", "complainant_info": "C",
        "incident_date": "2026-11-20T10:00:00",
        "incident_location": "L", "description": "Desc", "priority": "Medium",
        "created_by_id": 7, "fir_status": "PENDING_SI_APPROVAL",
    }
    expected = hashlib.sha256(json.dumps(expected_dict, sort_keys=True).encode("utf-8")).hexdigest()
    assert integrity_service.generate_case_hash(c) == expected


# ============ H1: integrity laundering via lifecycle transitions ============
# Contract: a transition must verify the stored hash against the real canonical data
# BEFORE changing anything. On mismatch: HTTP 409 CASE_INTEGRITY_VIOLATION, nothing
# mutated, flag set, exactly one INTEGRITY_VIOLATION/FAILED event per tampering episode.
from app.models.domain import AuditLog
from app.services.audit_service import audit_service

TRANSITIONS = ["submit", "approve", "reject", "start"]
ACTOR = {"submit": "IO-A", "approve": "SO-A", "reject": "SO-A", "start": "SO-A"}
SUCCESS_ACTION = {
    "submit": "FIR_SUBMITTED", "approve": "FIR_APPROVED",
    "reject": "FIR_REJECTED", "start": "INVESTIGATION_STARTED",
}
EXPECTED_STATE = {
    "submit": FIRStatus.PENDING_SI_APPROVAL, "approve": FIRStatus.APPROVED,
    "reject": FIRStatus.REJECTED, "start": FIRStatus.INVESTIGATION_ACTIVE,
}
SNAP_FIELDS = [
    "fir_status", "submitted_by_id", "submitted_at", "approved_by_id", "approved_at",
    "rejected_by_id", "rejected_at", "rejection_reason", "investigation_started_by_id",
    "investigation_started_at", "integrity_hash", "description", "last_modified_at",
    "last_verified_at",
]


def prep(name):
    """Valid starting state for each transition (filed by IO-A at Station A)."""
    if name == "submit":
        return _make_rejected_case()          # REJECTED by SO-A, creator IO-A
    pk = create_fir()                          # PENDING_SI_APPROVAL
    if name == "start":
        r = client.post(f"/cases/{pk}/approve", headers=H("SO-A"))
        assert r.status_code == 200, r.text    # APPROVED
    return pk


def call(name, pk):
    h = H(ACTOR[name])
    if name == "submit":
        return client.post(f"/cases/{pk}/submit", headers=h)
    if name == "approve":
        return client.post(f"/cases/{pk}/approve", headers=h)
    if name == "reject":
        return client.post(f"/cases/{pk}/reject", json={"rejection_reason": "H1 test"}, headers=h)
    return client.post(f"/cases/{pk}/start-investigation", headers=h)


def tamper(pk, text="TAMPERED BY DIRECT DB EDIT"):
    db = TestingSessionLocal()
    try:
        c = db.query(Case).filter(Case.id == pk).first()
        c.description = text
        db.commit()
    finally:
        db.close()


def snapshot(pk):
    c = load_case(pk)
    snap = {f: getattr(c, f) for f in SNAP_FIELDS}
    snap["integrity_status"] = c.integrity_status
    return snap


def without_flag(snap):
    return {k: v for k, v in snap.items() if k != "integrity_status"}


def case_events(pk):
    disp = load_case(pk).case_id_display
    db = TestingSessionLocal()
    try:
        rows = db.query(AuditLog).filter(AuditLog.case_id == disp).order_by(AuditLog.id).all()
        return [{"action": r.action, "result": r.result,
                 "meta": json.loads(r.extra_metadata) if r.extra_metadata else {}}
                for r in rows]
    finally:
        db.close()


def violation_events(pk):
    return [e for e in case_events(pk) if e["action"] == "INTEGRITY_VIOLATION"]


def chain_valid():
    db = TestingSessionLocal()
    try:
        return audit_service.verify_audit_chain(db)["valid"]
    finally:
        db.close()


def verify_endpoint(pk):
    r = client.post(f"/cases/{pk}/verify-integrity", headers=H("IO-A"))
    assert r.status_code == 200, r.text
    return r.json()


def assert_blocked_409(r):
    assert r.status_code == 409, r.text
    detail = r.json()["detail"]
    assert isinstance(detail, dict), detail
    assert detail["code"] == "CASE_INTEGRITY_VIOLATION"


@pytest.mark.parametrize("name", TRANSITIONS)
def test_h1_untampered_case_transitions_normally(name):
    pk = prep(name)
    r = call(name, pk)
    assert r.status_code == 200, r.text
    assert load_case(pk).fir_status == EXPECTED_STATE[name]
    assert_verifies(pk)
    assert violation_events(pk) == []


@pytest.mark.parametrize("name", TRANSITIONS)
def test_h1_tamper_not_yet_detected_blocks_transition(name):
    pk = prep(name)
    tamper(pk)
    before = snapshot(pk)
    assert before["integrity_status"] == "VERIFIED"      # nobody has detected it yet
    ev_before = case_events(pk)

    r = call(name, pk)
    assert_blocked_409(r)

    after = snapshot(pk)
    assert without_flag(after) == without_flag(before)   # state, metadata, hash, data unchanged
    assert after["description"] == "TAMPERED BY DIRECT DB EDIT"
    assert after["integrity_status"] == "INTEGRITY_VIOLATION"
    new = case_events(pk)[len(ev_before):]
    assert [e["action"] for e in new] == ["INTEGRITY_VIOLATION"]
    assert new[0]["result"] == "FAILED"
    assert new[0]["meta"]["stored_hash"] == before["integrity_hash"]
    assert new[0]["meta"]["calculated_hash"] != before["integrity_hash"]
    assert SUCCESS_ACTION[name] not in [e["action"] for e in new]
    assert len(violation_events(pk)) == 1
    assert chain_valid()


@pytest.mark.parametrize("name", TRANSITIONS)
def test_h1_tamper_already_detected_blocks_without_duplicate_event(name):
    pk = prep(name)
    tamper(pk)
    assert verify_endpoint(pk)["status"] == "INTEGRITY_VIOLATION"
    before = snapshot(pk)
    ev_before = case_events(pk)
    assert len(violation_events(pk)) == 1

    r = call(name, pk)
    assert_blocked_409(r)

    after = snapshot(pk)
    assert without_flag(after) == without_flag(before)
    assert after["integrity_status"] == "INTEGRITY_VIOLATION"
    assert case_events(pk)[len(ev_before):] == []        # nothing new written
    assert len(violation_events(pk)) == 1
    assert chain_valid()


@pytest.mark.parametrize("name", TRANSITIONS)
def test_h1_repeated_blocked_attempts_do_not_duplicate_violation(name):
    pk = prep(name)
    tamper(pk)
    before = snapshot(pk)
    for _ in range(3):
        assert_blocked_409(call(name, pk))
    assert len(violation_events(pk)) == 1
    assert without_flag(snapshot(pk)) == without_flag(before)
    assert chain_valid()


def test_h1_different_tampering_records_a_new_violation():
    pk = prep("approve")
    tamper(pk, "TAMPER ONE")
    assert_blocked_409(call("approve", pk))
    tamper(pk, "TAMPER TWO")
    assert_blocked_409(call("approve", pk))
    v = violation_events(pk)
    assert len(v) == 2
    assert v[0]["meta"]["calculated_hash"] != v[1]["meta"]["calculated_hash"]
    assert chain_valid()


def test_h1_new_episode_after_a_good_check_is_recorded():
    pk = prep("approve")
    original = snapshot(pk)["description"]
    tamper(pk)
    assert verify_endpoint(pk)["status"] == "INTEGRITY_VIOLATION"
    tamper(pk, original)                                  # data restored
    assert verify_endpoint(pk)["status"] == "VERIFIED"
    tamper(pk)                                            # same tampering again = new episode
    assert_blocked_409(call("approve", pk))
    assert len(violation_events(pk)) == 2
    assert chain_valid()


def test_h1_unauthorized_user_cannot_trigger_violation_record():
    pk = prep("approve")
    tamper(pk)
    r = client.post(f"/cases/{pk}/approve", headers=H("IO-A"))   # IO may not approve
    assert r.status_code == 403, r.text
    assert violation_events(pk) == []
    assert snapshot(pk)["integrity_status"] == "VERIFIED"


@pytest.mark.parametrize("name", TRANSITIONS)
def test_h1_stale_flag_with_valid_data_does_not_block(name):
    """The check must use real data, not the integrity_status string."""
    pk = prep(name)
    db = TestingSessionLocal()
    try:
        c = db.query(Case).filter(Case.id == pk).first()
        c.integrity_status = "INTEGRITY_VIOLATION"
        db.commit()
    finally:
        db.close()
    r = call(name, pk)
    assert r.status_code == 200, r.text
    assert load_case(pk).fir_status == EXPECTED_STATE[name]


# ============ H2: unambiguous case lookup (primary key or display ID only) ============
# Contract: cases resolve ONLY by database primary key (ASCII digits) or exact
# case_id_display. fir_number is a business field, never a lookup identifier.
soft_client = TestClient(app, raise_server_exceptions=False)


def ensure_station_b():
    db = TestingSessionLocal()
    try:
        sb = db.query(PoliceStation).filter(PoliceStation.name == "Station B").first()
        if sb is None:
            sb = PoliceStation(name="Station B", district="D", state="S")
            db.add(sb)
            db.commit()
        for oid, mobile, role in (("IO-B", "9300000003", RoleEnum.IO),
                                  ("SO-B", "9300000004", RoleEnum.SO)):
            if db.query(User).filter(User.officer_id == oid).first() is None:
                u = User(officer_id=oid, mobile_number=mobile,
                         hashed_password=get_password_hash("password123"),
                         role=role, is_active=True)
                db.add(u)
                db.commit()
                db.add(Officer(user_id=u.id, station_id=sb.id, name=oid, rank="X"))
                db.commit()
        return sb.id
    finally:
        db.close()


def insert_case(station_name, creator_oid, fir_number):
    """Insert a case directly (valid hash) so FIR numbers can be duplicated on purpose."""
    db = TestingSessionLocal()
    try:
        creator = db.query(User).filter(User.officer_id == creator_oid).first()
        st = db.query(PoliceStation).filter(PoliceStation.name == station_name).first()
        c = Case(
            case_id_display=f"PRM-H2-{uuid.uuid4().hex[:6].upper()}",
            fir_number=fir_number, station_id=st.id, district="D", state="S",
            fir_status=FIRStatus.PENDING_SI_APPROVAL, created_by_id=creator.id,
        )
        c.integrity_hash = integrity_service.generate_case_hash(c)
        db.add(c)
        db.commit()
        return c.id, c.case_id_display
    finally:
        db.close()


def call_ident(name, ident):
    h = H(ACTOR[name])
    if name == "submit":
        return client.post(f"/cases/{ident}/submit", headers=h)
    if name == "approve":
        return client.post(f"/cases/{ident}/approve", headers=h)
    if name == "reject":
        return client.post(f"/cases/{ident}/reject", json={"rejection_reason": "H2 test"}, headers=h)
    return client.post(f"/cases/{ident}/start-investigation", headers=h)


FIR_ROUTES = [
    pytest.param("get", "", id="get"),
    pytest.param("put", "", id="put"),
    pytest.param("post", "/submit", id="submit"),
    pytest.param("post", "/approve", id="approve"),
    pytest.param("post", "/reject", id="reject"),
    pytest.param("post", "/start-investigation", id="start"),
    pytest.param("post", "/verify-integrity", id="verify"),
]


@pytest.mark.parametrize("method,suffix", FIR_ROUTES)
def test_h2_fir_number_is_not_a_lookup_identifier(method, suffix):
    pk = create_fir()
    fir = load_case(pk).fir_number
    body = fir_body() if method == "put" else None
    r = client.request(method.upper(), f"/cases/{fir}{suffix}", json=body, headers=H("SO-A"))
    assert r.status_code == 404, f"{method} {suffix}: {r.status_code} {r.text}"
    assert load_case(pk).fir_status == FIRStatus.PENDING_SI_APPROVAL


@pytest.mark.parametrize("order", ["A_first", "B_first"])
def test_h2_duplicate_fir_numbers_never_resolve_by_fir_number(order):
    ensure_station_b()
    fir = f"FIR-DUP-{uuid.uuid4().hex[:8]}"
    specs = [("Station A", "IO-A"), ("Station B", "IO-B")]
    if order == "B_first":
        specs.reverse()
    ids = {oid: insert_case(st, oid, fir) for st, oid in specs}
    for oid in ("IO-A", "IO-B"):
        assert client.get(f"/cases/{fir}", headers=H(oid)).status_code == 404, oid
        pk, disp = ids[oid]
        r = client.get(f"/cases/{pk}", headers=H(oid))
        assert r.status_code == 200 and r.json()["id"] == pk
        r = client.get(f"/cases/{disp}", headers=H(oid))
        assert r.status_code == 200 and r.json()["id"] == pk
    # each officer still cannot see the other station's case
    assert client.get(f"/cases/{ids['IO-B'][0]}", headers=H("IO-A")).status_code == 404
    assert client.get(f"/cases/{ids['IO-A'][0]}", headers=H("IO-B")).status_code == 404


def test_h2_numeric_fir_number_matching_no_primary_key_is_404():
    fir = str(700000000 + int(uuid.uuid4().hex[:6], 16))
    pk, _ = insert_case("Station A", "IO-A", fir)
    assert client.get(f"/cases/{fir}", headers=H("IO-A")).status_code == 404
    assert client.get(f"/cases/{pk}", headers=H("IO-A")).json()["id"] == pk


def test_h2_numeric_fir_number_never_overrides_primary_key():
    target = create_fir()
    other_pk, _ = insert_case("Station A", "IO-A", str(target))   # FIR number == target's PK
    r = client.get(f"/cases/{target}", headers=H("IO-A"))
    assert r.status_code == 200
    assert r.json()["id"] == target and r.json()["id"] != other_pk
    assert client.get(f"/cases/{other_pk}", headers=H("IO-A")).json()["id"] == other_pk


@pytest.mark.parametrize("name", TRANSITIONS)
def test_h2_display_id_still_drives_transitions(name):
    pk = prep(name)
    disp = load_case(pk).case_id_display
    r = call_ident(name, disp)
    assert r.status_code == 200, r.text
    assert load_case(pk).fir_status == EXPECTED_STATE[name]


def test_h2_display_id_still_works_for_get_verify_and_put():
    pk = create_fir()
    disp = load_case(pk).case_id_display
    r = client.get(f"/cases/{disp}", headers=H("IO-A"))
    assert r.status_code == 200 and r.json()["id"] == pk
    r = client.post(f"/cases/{disp}/verify-integrity", headers=H("IO-A"))
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"
    rpk = _make_rejected_case()
    rdisp = load_case(rpk).case_id_display
    r = client.put(f"/cases/{rdisp}", json=fir_body(), headers=H("IO-A"))
    assert r.status_code == 200, r.text


def test_h2_unknown_display_id_is_404():
    assert client.get("/cases/PRM-NOPE-000000", headers=H("IO-A")).status_code == 404


@pytest.mark.parametrize("ident", ["\u00b2", "9" * 19, "9" * 30])
def test_h2_malformed_numeric_identifiers_are_404_not_500(ident):
    r = soft_client.get(f"/cases/{ident}", headers=H("IO-A"))
    assert r.status_code == 404, f"{ident!r}: {r.status_code}"


def test_h2_non_ascii_digits_do_not_resolve_a_primary_key():
    pk = create_fir()
    arabic = "".join(chr(0x0660 + int(d)) for d in str(pk))
    assert client.get(f"/cases/{pk}", headers=H("IO-A")).status_code == 200
    r = soft_client.get(f"/cases/{arabic}", headers=H("IO-A"))
    assert r.status_code == 404, f"{arabic!r}: {r.status_code}"


def test_h2_search_by_fir_number_still_works():
    pk = create_fir()
    fir = load_case(pk).fir_number
    r = client.get("/cases/search", params={"q": fir}, headers=H("IO-A"))
    assert r.status_code == 200
    assert pk in [c["id"] for c in r.json()]


# ============ H4: FIR validation and safe partial update ============
# Contract: creation requires non-blank fir_number, district and state (422 otherwise,
# nothing written). PUT applies only supplied fields; omitted fields are kept; explicit
# null clears only nullable fields; an empty PUT is 422 NO_EDITABLE_FIELDS. PUT verifies
# the stored hash BEFORE changing anything (409 CASE_INTEGRITY_VIOLATION on mismatch).
EDIT_FIELDS = ["fir_number", "district", "state", "date_of_registration", "offence_sections",
               "complainant_info", "incident_date", "incident_location", "description", "priority"]
REQUIRED_CREATE = ["fir_number", "district", "state"]
NULLABLE_EDIT = ["date_of_registration", "offence_sections", "complainant_info",
                 "incident_date", "incident_location", "description"]


def count_rows():
    db = TestingSessionLocal()
    try:
        return db.query(Case).count(), db.query(AuditLog).count()
    finally:
        db.close()


def make_rejected_full():
    pk = create_fir(incident_date="2026-11-20T10:00:00",
                    date_of_registration="2026-11-01T08:30:00",
                    complainant_info="Complainant Name")
    r = client.post(f"/cases/{pk}/reject", json={"rejection_reason": "fix"}, headers=H("SO-A"))
    assert r.status_code == 200, r.text
    assert load_case(pk).fir_status == FIRStatus.REJECTED
    return pk


def editable_snapshot(pk):
    c = load_case(pk)
    return {f: getattr(c, f) for f in EDIT_FIELDS}


def put(pk, body, who="IO-A"):
    return client.put(f"/cases/{pk}", json=body, headers=H(who))


def others_unchanged(before, after, changed):
    keep = lambda d: {k: v for k, v in d.items() if k not in changed}
    return keep(before) == keep(after)


# ---------- creation validation ----------

def test_h4_create_empty_body_is_rejected():
    r = client.post("/cases/file-fir", json={}, headers=H("IO-A"))
    assert r.status_code == 422, r.text


@pytest.mark.parametrize("field", REQUIRED_CREATE)
def test_h4_create_missing_required_field_is_rejected(field):
    body = fir_body()
    del body[field]
    r = client.post("/cases/file-fir", json=body, headers=H("IO-A"))
    assert r.status_code == 422, f"{field}: {r.status_code} {r.text}"


@pytest.mark.parametrize("value", ["", "   ", None])
@pytest.mark.parametrize("field", REQUIRED_CREATE)
def test_h4_create_blank_or_null_required_field_is_rejected(field, value):
    r = client.post("/cases/file-fir", json=fir_body(**{field: value}), headers=H("IO-A"))
    assert r.status_code == 422, f"{field}={value!r}: {r.status_code} {r.text}"


def test_h4_failed_creation_writes_no_case_and_no_audit_event():
    before = count_rows()
    for body in ({}, fir_body(fir_number=""), fir_body(district=None), fir_body(state="  ")):
        assert client.post("/cases/file-fir", json=body, headers=H("IO-A")).status_code == 422
    assert count_rows() == before


def test_h4_frontend_equivalent_payload_still_succeeds():
    body = {
        "fir_number": f"FIR-FE-{uuid.uuid4().hex[:6]}",
        "district": "Central District", "state": "State/UT",
        "date_of_registration": "2026-11-28T10:30",
        "offence_sections": "Sec 420 IPC", "complainant_info": "Name, Phone",
        "incident_location": "Some address", "description": "Brief facts",
        "priority": "Medium",
    }
    r = client.post("/cases/file-fir", json=body, headers=H("IO-A"))
    assert r.status_code == 200, r.text
    assert_verifies(r.json()["id"])


def test_h4_create_strips_surrounding_spaces_on_required_text():
    tag = uuid.uuid4().hex[:6]
    r = client.post("/cases/file-fir",
                    json=fir_body(fir_number=f"  FIR-S-{tag}  ", district=" D ", state=" S "),
                    headers=H("IO-A"))
    assert r.status_code == 200, r.text
    c = load_case(r.json()["id"])
    assert (c.fir_number, c.district, c.state) == (f"FIR-S-{tag}", "D", "S")
    assert_verifies(c.id)


# ---------- partial update ----------

def test_h4_put_only_fir_number_keeps_every_other_field():
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    r = put(pk, {"fir_number": "FIR-ONLY-NEW"})
    assert r.status_code == 200, r.text
    after = editable_snapshot(pk)
    assert after["fir_number"] == "FIR-ONLY-NEW"
    assert others_unchanged(before, after, {"fir_number"}), (before, after)
    assert_verifies(pk)


def test_h4_put_one_optional_field_keeps_unrelated_fields():
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    r = put(pk, {"incident_location": "New Road"})
    assert r.status_code == 200, r.text
    after = editable_snapshot(pk)
    assert after["incident_location"] == "New Road"
    assert others_unchanged(before, after, {"incident_location"}), (before, after)
    assert_verifies(pk)


@pytest.mark.parametrize("field", NULLABLE_EDIT)
def test_h4_explicit_null_clears_only_nullable_field(field):
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    r = put(pk, {field: None})
    assert r.status_code == 200, r.text
    after = editable_snapshot(pk)
    assert after[field] is None
    assert others_unchanged(before, after, {field}), (before, after)
    assert_verifies(pk)


@pytest.mark.parametrize("field", ["fir_number", "district", "state", "priority"])
def test_h4_explicit_null_on_required_field_is_rejected(field):
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    r = put(pk, {field: None})
    assert r.status_code == 422, r.text
    assert editable_snapshot(pk) == before


@pytest.mark.parametrize("field", ["fir_number", "district", "state"])
def test_h4_blank_required_field_on_update_is_rejected(field):
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    r = put(pk, {field: "   "})
    assert r.status_code == 422, r.text
    assert editable_snapshot(pk) == before


@pytest.mark.parametrize("body", [{}, {"station_id": 1}, {"bogus_key": "x"}],
                         ids=["empty", "station_only", "unknown_only"])
def test_h4_put_without_editable_fields_is_422_and_writes_nothing(body):
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    snap = snapshot(pk)
    ev_before = len(case_events(pk))
    r = put(pk, body)
    assert r.status_code == 422, r.text
    assert r.json()["detail"]["code"] == "NO_EDITABLE_FIELDS"
    assert editable_snapshot(pk) == before
    assert snapshot(pk) == snap
    assert len(case_events(pk)) == ev_before


def test_h4_restricted_fields_cannot_be_modified():
    sb = ensure_station_b()
    pk = make_rejected_full()
    c0 = load_case(pk)
    before = editable_snapshot(pk)
    body = {"fir_number": "FIR-RESTRICT", "station_id": sb, "case_id_display": "HACK-1",
            "created_by_id": 99999, "integrity_hash": "deadbeef",
            "fir_status": "APPROVED", "integrity_status": "VERIFIED"}
    r = put(pk, body)
    assert r.status_code == 200, r.text
    c = load_case(pk)
    assert c.station_id == c0.station_id and c.station_id != sb
    assert c.case_id_display == c0.case_id_display
    assert c.created_by_id == c0.created_by_id
    assert c.fir_status == FIRStatus.REJECTED
    assert c.integrity_hash != "deadbeef"
    assert others_unchanged(before, editable_snapshot(pk), {"fir_number"})
    assert_verifies(pk)


def test_h4_put_access_rules_unchanged():
    ensure_station_b()
    pk = make_rejected_full()
    assert put(pk, {}, "SO-A").status_code == 403           # authorization runs before body checks
    assert put(pk, {"fir_number": "X"}, "SO-A").status_code == 403
    assert put(pk, {"fir_number": "X"}, "IO-B").status_code == 404
    pending = create_fir()
    assert put(pending, {"fir_number": "X"}).status_code == 403


def test_h4_valid_partial_update_regenerates_hash_and_audits_once():
    pk = make_rejected_full()
    before = editable_snapshot(pk)
    old_hash = load_case(pk).integrity_hash
    ev_before = len(case_events(pk))
    new_fir = f"FIR-NEW-{uuid.uuid4().hex[:6]}"
    r = put(pk, {"fir_number": new_fir})
    assert r.status_code == 200, r.text
    new_events = case_events(pk)[ev_before:]          # read before verify adds its own event
    c = load_case(pk)
    assert c.fir_status == FIRStatus.REJECTED
    assert c.integrity_hash != old_hash
    after = editable_snapshot(pk)
    assert after["fir_number"] == new_fir
    assert others_unchanged(before, after, {"fir_number"})
    assert [e["action"] for e in new_events] == ["CASE_UPDATED"]
    assert new_events[0]["meta"]["hash_valid_before_edit"] is True
    assert_verifies(pk)


# ---------- integrity protection on PUT ----------

@pytest.mark.parametrize("detected", [False, True], ids=["undetected", "detected"])
@pytest.mark.parametrize("field", ["incident_location", "description"])
def test_h4_put_on_tampered_case_is_blocked(field, detected):
    pk = make_rejected_full()
    tamper(pk)
    if detected:
        assert verify_endpoint(pk)["status"] == "INTEGRITY_VIOLATION"
    before, before_edit = snapshot(pk), editable_snapshot(pk)
    ev_before = case_events(pk)

    r = put(pk, {field: "ATTEMPTED OVERWRITE"})
    assert_blocked_409(r)

    after = snapshot(pk)
    assert without_flag(after) == without_flag(before)
    assert editable_snapshot(pk) == before_edit
    assert after["description"] == "TAMPERED BY DIRECT DB EDIT" or field == "description"
    assert after["description"] != "ATTEMPTED OVERWRITE"
    assert after["fir_status"] == FIRStatus.REJECTED
    assert after["integrity_status"] == "INTEGRITY_VIOLATION"
    new = case_events(pk)[len(ev_before):]
    assert "CASE_UPDATED" not in [e["action"] for e in new]
    assert [e["action"] for e in new] == ([] if detected else ["INTEGRITY_VIOLATION"])
    if not detected:
        assert new[0]["result"] == "FAILED"
    assert len(violation_events(pk)) == 1
    assert chain_valid()
    assert verify_endpoint(pk)["status"] == "INTEGRITY_VIOLATION"   # hash was not replaced


def test_h4_repeated_blocked_puts_record_one_violation():
    pk = make_rejected_full()
    tamper(pk)
    for _ in range(3):
        assert_blocked_409(put(pk, {"incident_location": "TRY"}))
    assert len(violation_events(pk)) == 1
    assert "CASE_UPDATED" not in [e["action"] for e in case_events(pk)]
    assert chain_valid()


def test_h4_unauthorized_put_on_tampered_case_records_no_violation():
    pk = make_rejected_full()
    tamper(pk)
    assert put(pk, {"incident_location": "TRY"}, "SO-A").status_code == 403
    assert violation_events(pk) == []
    assert snapshot(pk)["integrity_status"] == "VERIFIED"
