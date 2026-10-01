from app.db.database import SessionLocal
from app.audit.models import AuditLog

db = SessionLocal()

log = (
    db.query(AuditLog)
    .order_by(AuditLog.id.asc())
    .first()
)

print("Original action:", log.action)

log.action = "TAMPERED_ACTION"

db.commit()
db.close()

print("AUDIT LOG TAMPERED")
