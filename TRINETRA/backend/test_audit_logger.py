from app.audit.logger import create_audit_log
from app.db.database import SessionLocal


db = SessionLocal()

log = create_audit_log(
    db=db,
    officer_id="OFF-TEST",
    officer_name="Test Officer",
    action="TEST_AUDIT",
    resource="TEST-RESOURCE-001",
    decision="ALLOWED",
    ip_address="127.0.0.1",
)

print("AUDIT LOG CREATED")
print("ID:", log.id)
print("ENTRY HASH:", log.entry_hash)

db.close()