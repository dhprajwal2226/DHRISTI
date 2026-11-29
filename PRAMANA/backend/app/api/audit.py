from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional, List
from app.database import get_db
from app.models.domain import AuditLog, User, RoleEnum
from app.schemas.domain import AuditLogOut
from app.security.auth import get_current_active_user, require_roles
from app.services.audit_service import audit_service

router = APIRouter(prefix="/audit", tags=["audit"])

@router.get("/verify")
def verify_audit_chain(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(RoleEnum.SUPERVISOR, RoleEnum.ADMIN))
):
    """
    Cryptographically verifies the chronological tamper-evident audit log hash chain.
    """
    return audit_service.verify_audit_chain(db)

@router.get("/logs", response_model=List[AuditLogOut])
def get_audit_logs(
    case_id: Optional[str] = Query(None),
    officer_id: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    evidence_id: Optional[str] = Query(None),
    result: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(RoleEnum.SUPERVISOR, RoleEnum.ADMIN))
):
    """
    Retrieves persistent audit logs with filtering support by case, officer, action, evidence, or result.
    """
    query = db.query(AuditLog)

    if case_id:
        query = query.filter(AuditLog.case_id == case_id)
    if officer_id:
        query = query.filter(AuditLog.officer_id == officer_id)
    if action:
        query = query.filter(AuditLog.action == action)
    if evidence_id:
        query = query.filter((AuditLog.evidence_id == evidence_id) | (AuditLog.record_id == evidence_id))
    if result:
        query = query.filter(AuditLog.result == result)

    return query.order_by(AuditLog.timestamp.desc()).all()
