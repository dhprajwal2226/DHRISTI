from app.audit.models import AuditLog
from app.db.database import SessionLocal
from app.audit.logger import create_audit_log

db = SessionLocal()

logs = [
    AuditLog(
        officer_id="OFF-001",
        officer_name="Arjun Kumar",
        action="VIEW_CASE",
        resource="CASE-2026-001",
        decision="ALLOWED",
        ip_address="192.168.1.10",
    ),
    AuditLog(
        officer_id="OFF-002",
        officer_name="Priya Sharma",
        action="VIEW_EVIDENCE",
        resource="EVIDENCE-2026-045",
        decision="ALLOWED",
        ip_address="192.168.1.11",
    ),
    AuditLog(
        officer_id="OFF-003",
        officer_name="Rahul Verma",
        action="ACCESS_RESTRICTED_CASE",
        resource="CASE-2026-099",
        decision="DENIED",
        ip_address="192.168.1.12",
    ),
]

db.add_all(logs)
db.commit()
db.close()

print("AUDIT LOG TEST DATA INSERTED SUCCESSFULLY")