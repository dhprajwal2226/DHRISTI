from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.audit.models import AuditLog
from app.db.database import get_db


router = APIRouter(
    prefix="/api/audit-logs",
    tags=["Audit Logs"]
)


@router.get("")
def get_audit_logs(db: Session = Depends(get_db)):
    logs = (
        db.query(AuditLog)
        .order_by(AuditLog.timestamp.desc())
        .all()
    )

    return [
        {
            "id": log.id,
            "timestamp": log.timestamp,
            "officerId": log.officer_id,
            "officerName": log.officer_name,
            "action": log.action,
            "resource": log.resource,
            "decision": log.decision,
            "ipAddress": log.ip_address,
        }
        for log in logs
    ]