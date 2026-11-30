"""Seed a FRESH, ISOLATED PRAMANA demo database with SYNTHETIC data only.

Safety rules (enforced below):
  * ENV must not be production and DEMO_MODE must be true.
  * DATABASE_URL must be an absolute SQLite path OUTSIDE this repository.
  * The target must not already contain any rows or foreign tables.
  * Everything is written in one transaction (all or nothing).

Usage (from PRAMANA/backend, with the demo env exported):
    python app/seed.py
"""
import os
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy.engine import make_url

from app.config import settings, is_production

REPO_ROOT = Path(__file__).resolve().parents[3]
DEMO_PASSWORD = "password123"  # DEMO ONLY - synthetic users


def _refuse(msg: str):
    sys.exit(f"REFUSED: {msg}")


def _guard_target() -> Path:
    if is_production(settings) or not settings.DEMO_MODE:
        _refuse("seeding requires ENV=development and DEMO_MODE=true.")
    url = make_url(settings.DATABASE_URL)
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        _refuse("DATABASE_URL must be a file-based SQLite URL.")
    path = Path(url.database)
    if not path.is_absolute():
        _refuse("DATABASE_URL must be an ABSOLUTE path (relative paths depend on the working directory).")
    path = path.resolve()
    try:
        path.relative_to(REPO_ROOT)
        _refuse(f"{path} is inside the repository. Use a database outside it.")
    except ValueError:
        pass
    return path


def _guard_contents(path: Path, known_tables: set):
    if not path.exists() or path.stat().st_size == 0:
        return
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        foreign = {t for t in tables if not t.startswith("sqlite_")} - known_tables
        if foreign:
            _refuse(f"{path} has tables that are not PRAMANA's: {sorted(foreign)}")
        for t in sorted(tables & known_tables):
            if con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] > 0:
                _refuse(f"{path} already contains data (table '{t}' is not empty). "
                        "Delete the demo file deliberately to reseed.")
    finally:
        con.close()


def _build(db):
    import app.models.domain as md
    from app.security.auth import get_password_hash
    from app.services.audit_service import audit_service
    from app.services.integrity_service import integrity_service

    now = datetime.now(timezone.utc).replace(tzinfo=None)  # naive UTC, as the app stores it

    ps = md.PoliceStation(name="Central Cyber Cell", district="Metropolis", state="Demo State")
    db.add(ps)
    db.flush()

    people = [
        ("OFF-101", "9876543210", md.RoleEnum.IO, "Officer A", "Inspector"),
        ("OFF-102", "9876543211", md.RoleEnum.IO, "Officer B", "Sub-Inspector"),
        ("OFF-103", "9876543212", md.RoleEnum.SUPERVISOR, "Officer C", "Superintendent"),
        ("OFF-104", "9876543213", md.RoleEnum.SO, "Officer D", "Station Officer"),
        ("OFF-105", "9876543214", md.RoleEnum.ADMIN, "Admin E", "System Administrator"),
    ]
    users, officers = {}, {}
    pw_hash = get_password_hash(DEMO_PASSWORD)
    for oid, mobile, role, name, rank in people:
        u = md.User(officer_id=oid, mobile_number=mobile, hashed_password=pw_hash, role=role)
        db.add(u)
        db.flush()
        o = md.Officer(user_id=u.id, station_id=ps.id, name=name, rank=rank)
        db.add(o)
        db.flush()
        users[oid], officers[oid] = u, o

    F = md.FIRStatus
    # Only states reachable through the real API are seeded (file_fir creates PENDING_SI_APPROVAL).
    # Case.status is deliberately NOT set: lifecycle endpoints never write it.
    # (n, fir_status, creator, approver/rejecter, starter)
    plan = [
        (1, F.PENDING_SI_APPROVAL, "OFF-102", None, None),
        (2, F.PENDING_SI_APPROVAL, "OFF-101", None, None),
        (3, F.PENDING_SI_APPROVAL, "OFF-102", None, None),
        (4, F.APPROVED, "OFF-101", "OFF-103", None),
        (5, F.INVESTIGATION_ACTIVE, "OFF-101", "OFF-103", "OFF-104"),
        (6, F.REJECTED, "OFF-102", "OFF-104", None),
    ]

    def audit(action, user, case, text):
        audit_service.record_event(db=db, action=action, user=user, case_id=case.case_id_display,
                                   result="SUCCESS", description=text)

    cases = {}
    for n, fir, creator, decider, starter in plan:
        cu = users[creator]
        reg = now - timedelta(days=10 - n)
        c = md.Case(
            case_id_display=f"PRM-2026-{n:04d}",
            fir_number=f"FIR/2026/{100 + n}",
            station_id=ps.id, district=ps.district, state=ps.state,
            date_of_registration=reg,
            offence_sections="IPC 420, IT Act 66D",
            complainant_info=f"Synthetic Complainant {n}",
            incident_date=reg - timedelta(days=1),
            incident_location="Main Street, Metropolis",
            description=f"Synthetic Case {n} for demonstration purposes.",
            priority="Medium",
            fir_status=fir,
            investigating_officer_id=officers[creator].id,
            created_by_id=cu.id, created_at=reg, last_modified_at=reg,
        )
        c.submitted_by_id, c.submitted_at = cu.id, reg
        if fir in (F.APPROVED, F.INVESTIGATION_ACTIVE):
            c.approved_by_id, c.approved_at = users[decider].id, reg + timedelta(hours=2)
        if fir == F.REJECTED:
            c.rejected_by_id, c.rejected_at = users[decider].id, reg + timedelta(hours=2)
            c.rejection_reason = "Synthetic: offence section needs clarification."
        if fir == F.INVESTIGATION_ACTIVE:
            c.investigation_started_by_id = users[starter].id
            c.investigation_started_at = reg + timedelta(hours=4)
        db.add(c)
        db.flush()
        # Hash is computed from the FINAL canonical data, after all fields are set.
        c.integrity_hash = integrity_service.generate_case_hash(c)
        c.integrity_status = "VERIFIED"
        c.last_verified_at = now
        db.flush()
        cases[n] = c

        # Audit trail consistent with the lifecycle
        audit("FIR_CREATED", cu, c, f"FIR {c.fir_number} created")
        audit("FIR_SUBMITTED", cu, c, f"FIR {c.fir_number} submitted for SI approval")
        if c.approved_by_id:
            audit("FIR_APPROVED", users[decider], c, f"FIR {c.fir_number} approved")
        if fir == F.REJECTED:
            audit("FIR_REJECTED", users[decider], c, f"FIR {c.fir_number} rejected. Reason: {c.rejection_reason}")
        if starter:
            audit("INVESTIGATION_STARTED", users[starter], c, f"Investigation started for FIR {c.fir_number}")

    # Records only on the investigation-active case (records are blocked before that)
    c5, io1 = cases[5], officers["OFF-101"]
    t = now - timedelta(days=4)
    db.add_all([
        md.StatementRecord(case_id=c5.id, person_reference="Witness 5", statement_type="Witness",
                           statement_text="Observed the incident at about 9 PM.", officer_id=io1.id),
        md.CCTVRecord(case_id=c5.id, camera_id="CAM-500", location="Main Street Intersection",
                      capture_timestamp=t, description="Subject spotted entering a black sedan."),
        md.VehicleRecord(case_id=c5.id, registration_number="KA01 XY 1005", vehicle_type="Car",
                         make_model="Sedan", color="Black", source="CCTV"),
        md.LocationRecord(case_id=c5.id, location_name="Main Street", address="123 Main St",
                          latitude=12.9716, longitude=77.5946, description="Crime scene"),
        md.ITRecord(case_id=c5.id, record_type="IT-1", suspect_info="Synthetic suspect S-1",
                    narrative="Synthetic IT record for demonstration."),
        md.CDRRecord(case_id=c5.id, phone_number="9000000001", other_phone="9000000002",
                     call_time=t, duration_seconds=120, call_type="Outgoing",
                     cell_tower_id="TWR-001", imei="000000000000001"),
        md.FinancialRecord(case_id=c5.id, transaction_id="TXN-0001", date_time=t, sender="Account A",
                           receiver="Account B", amount=5000.0, transaction_type="UPI", bank_name="Demo Bank"),
    ])
    db.flush()

    # Self-check inside the same transaction: reload every case from the database and
    # re-verify its stored hash. A mismatch aborts (rolls back) the whole seed.
    db.expire_all()
    for n, c in cases.items():
        ok, _, _ = integrity_service.verify_case_integrity(c)
        if not ok:
            raise RuntimeError(f"Seed self-check failed: integrity hash mismatch on case {n}")


def seed_db():
    path = _guard_target()
    from app.database import SessionLocal, engine, Base
    import app.models.domain  # noqa: F401  (register tables)
    _guard_contents(path, set(Base.metadata.tables))

    print(f"Seeding isolated demo database: {path}")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        _build(db)
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
    print("Seeding complete. Demo logins (synthetic, DEMO ONLY): "
          f"OFF-101/9876543210 IO, OFF-102/9876543211 IO, OFF-103/9876543212 Supervisor, "
          f"OFF-104/9876543213 Station Officer, OFF-105/9876543214 Admin; password {DEMO_PASSWORD}")


if __name__ == "__main__":
    seed_db()
