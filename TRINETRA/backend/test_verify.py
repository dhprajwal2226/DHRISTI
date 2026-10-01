from app.db.database import SessionLocal
from app.audit.models import AuditLog


db = SessionLocal()

logs = (
    db.query(AuditLog)
    .order_by(AuditLog.id.asc())
    .all()
)

for log in logs:
    print(
        f"ID={log.id} | "
        f"ACTION={log.action} | "
        f"PREVIOUS_HASH={log.previous_hash} | "
        f"ENTRY_HASH={log.entry_hash}"
    )

db.close()