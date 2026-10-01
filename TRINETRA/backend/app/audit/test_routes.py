from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.audit.logger import create_audit_log
from app.db.database import get_db


router = APIRouter(
    prefix="/api/test",
    tags=["Test Action"]
)


@router.get("/view-case")
def view_case(
    request: Request,
    db: Session = Depends(get_db)
):
    officer_id = "OFF-001"
    officer_name = "Arjun Kumar"
    action = "VIEW_CASE"
    resource = "CASE-2026-001"
    decision = "ALLOWED"

    ip_address = request.client.host if request.client else "unknown"

    create_audit_log(
        db=db,
        officer_id=officer_id,
        officer_name=officer_name,
        action=action,
        resource=resource,
        decision=decision,
        ip_address=ip_address,
    )

    return {
        "message": "Case viewed successfully",
        "case_id": resource,
        "audit_logged": True
    }