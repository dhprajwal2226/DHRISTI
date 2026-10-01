from app.audit.models import AuditLog
from app.db.database import SessionLocal

db = SessionLocal()

try:
    deleted = (
        db.query(AuditLog)
        .filter(AuditLog.action == "CREATE_CASE")
        .delete(synchronize_session=False)
    )

    db.commit()

    print(f"Removed {deleted} CREATE_CASE audit logs.")

finally:
    db.close()