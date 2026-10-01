import hashlib
import json
from datetime import datetime

from sqlalchemy.orm import Session

from app.audit.models import AuditLog


def create_audit_log(
    db: Session,
    officer_id: str,
    officer_name: str,
    action: str,
    resource: str,
    decision: str,
    ip_address: str,
):
    # Get the most recent audit record
    previous_log = (
        db.query(AuditLog)
        .order_by(AuditLog.id.desc())
        .first()
    )

    previous_hash = previous_log.entry_hash if previous_log else None

    timestamp = datetime.utcnow()

    # Create a deterministic representation of this audit event
    log_data = {
        "timestamp": timestamp.isoformat(),
        "officer_id": officer_id,
        "officer_name": officer_name,
        "action": action,
        "resource": resource,
        "decision": decision,
        "ip_address": ip_address,
        "previous_hash": previous_hash,
    }

    entry_hash = hashlib.sha256(
        json.dumps(log_data, sort_keys=True).encode()
    ).hexdigest()

    audit_log = AuditLog(
        timestamp=timestamp,
        officer_id=officer_id,
        officer_name=officer_name,
        action=action,
        resource=resource,
        decision=decision,
        ip_address=ip_address,
        previous_hash=previous_hash,
        entry_hash=entry_hash,
    )

    db.add(audit_log)
    db.commit()
    db.refresh(audit_log)

    return audit_log