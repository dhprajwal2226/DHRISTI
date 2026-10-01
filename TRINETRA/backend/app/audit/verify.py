import hashlib
import json

from sqlalchemy.orm import Session

from app.audit.models import AuditLog


def verify_audit_chain(db: Session) -> bool:
    logs = (
        db.query(AuditLog)
        .order_by(AuditLog.id.asc())
        .all()
    )

    previous_hash = None

    for log in logs:

        # 1. Check the stored previous hash
        if log.previous_hash != previous_hash:
            return False

        # 2. Recreate the exact data used to generate the hash
        log_data = {
            "timestamp": log.timestamp.isoformat(),
            "officer_id": log.officer_id,
            "officer_name": log.officer_name,
            "action": log.action,
            "resource": log.resource,
            "decision": log.decision,
            "ip_address": log.ip_address,
            "previous_hash": previous_hash,
        }

        # 3. Recalculate SHA-256
        calculated_hash = hashlib.sha256(
            json.dumps(
                log_data,
                sort_keys=True
            ).encode()
        ).hexdigest()

        # 4. Compare calculated hash with stored hash
        if log.entry_hash != calculated_hash:
            return False

        previous_hash = log.entry_hash

    return True

if __name__ == "__main__":
    from app.db.database import SessionLocal

    db = SessionLocal()

    try:
        result = verify_audit_chain(db)
        print("AUDIT CHAIN VALID:", result)
    finally:
        db.close()