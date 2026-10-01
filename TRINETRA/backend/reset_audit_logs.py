from app.audit.logger import create_audit_log
from app.audit.models import AuditLog
from app.db.database import SessionLocal


db = SessionLocal()

# Delete existing test audit records
db.query(AuditLog).delete()
db.commit()

# Recreate audit records using the hash-chain logger
test_logs = [
    {
        "officer_id": "OFF-001",
        "officer_name": "Arjun Kumar",
        "action": "VIEW_CASE",
        "resource": "CASE-2026-001",
        "decision": "ALLOWED",
        "ip_address": "192.168.1.10",
    },
    {
        "officer_id": "OFF-002",
        "officer_name": "Priya Sharma",
        "action": "VIEW_EVIDENCE",
        "resource": "EVIDENCE-2026-045",
        "decision": "ALLOWED",
        "ip_address": "192.168.1.11",
    },
    {
        "officer_id": "OFF-003",
        "officer_name": "Rahul Verma",
        "action": "ACCESS_RESTRICTED_CASE",
        "resource": "CASE-2026-099",
        "decision": "DENIED",
        "ip_address": "192.168.1.12",
    },
]

for data in test_logs:
    create_audit_log(db=db, **data)

db.close()

print("AUDIT LOGS RESET WITH HASH CHAIN SUCCESSFULLY")