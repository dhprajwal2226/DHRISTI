from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.domain import Case, User, RoleEnum, FIRStatus, CaseStatus
from app.security.auth import get_current_active_user
from app.security.case_access import authorize_case_or_404
from app.services.audit_service import audit_service

router = APIRouter(prefix="/integration", tags=["integration"])

INTEGRATION_ROLES = (RoleEnum.SUPERVISOR, RoleEnum.ADMIN)
INTEGRATION_FIR_STATES = (FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE)

# case.status is a stored column that lifecycle endpoints never update (it stays "Draft").
# The integration payload derives it from the authoritative fir_status instead.
FIR_TO_CASE_STATUS = {
    FIRStatus.APPROVED: CaseStatus.ACTIVE,
    FIRStatus.INVESTIGATION_ACTIVE: CaseStatus.UNDER_INVESTIGATION,
}


def _audit(db, req, user, action, result, description, case_id=None, extra=None):
    audit_service.record_event(
        db=db,
        action=action,
        user=user,
        case_id=case_id,
        result=result,
        description=description,
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent"),
        extra_metadata=extra,
    )
    db.commit()


@router.get("/cases/{case_id_display}")
def get_case_integration_data(
    case_id_display: str,
    req: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """
    PRAMANA Application 2 Integration Boundary.
    Provides structured case data for the AI-Powered Criminal Network Analysis System.
    """
    # 1. Role gate (enum, not raw strings). Denials are audited.
    if current_user.role not in INTEGRATION_ROLES:
        _audit(db, req, current_user, "INTEGRATION_ACCESS_DENIED", "FAILED",
               "Integration access denied: role not permitted",
               extra={"reason": "role_not_permitted",
                      "requested_case_id": case_id_display[:64]})
        raise HTTPException(status_code=403, detail="Not authorized to access integration layer")

    # 2 + 3. Look up the case, then case-level access check.
    # Missing and forbidden both give the same 404 (forbidden is audited by the helper).
    case = db.query(Case).filter(Case.case_id_display == case_id_display).first()
    authorize_case_or_404(db, case, current_user, req, "integration read")

    # 4. FIR-state gate: only APPROVED / INVESTIGATION_ACTIVE leave PRAMANA.
    # Same 404 as a missing case, so the caller can't tell the case exists.
    if case.fir_status not in INTEGRATION_FIR_STATES:
        fir_value = case.fir_status.value if hasattr(case.fir_status, "value") else str(case.fir_status)
        _audit(db, req, current_user, "INTEGRATION_ACCESS_DENIED", "FAILED",
               f"Integration read blocked for {case.case_id_display}: FIR state not eligible",
               case_id=case.case_id_display,
               extra={"reason": "fir_status_not_allowed", "fir_status": fir_value})
        raise HTTPException(status_code=404, detail="Case not found")

    # 5. Build the response BEFORE committing (commit expires ORM objects).
    # Fields and shape are identical to the existing contract.
    payload = {
        "case": {
            "case_id": case.case_id_display,
            "fir_number": case.fir_number,
            "status": (FIR_TO_CASE_STATUS.get(case.fir_status) or case.status).value,
            "fir_status": case.fir_status.value,
            "registration_date": case.date_of_registration,
        },
        "entities": {
            "persons": [{"name": st.person_reference, "role": st.statement_type} for st in case.statements],
            "phones": [{"number": cdr.phone_number, "other": cdr.other_phone} for cdr in case.cdr_records],
            "vehicles": [{"reg": v.registration_number, "type": v.vehicle_type} for v in case.vehicles],
            "bank_accounts": [{"sender": fin.sender, "receiver": fin.receiver} for fin in case.financial_records],
        },
        "evidence_metadata": [
            {"id": ev.evidence_id_display, "hash": ev.sha256_hash, "status": ev.status}
            for ev in case.evidence
        ],
    }

    # 6. Audit the successful read.
    _audit(db, req, current_user, "INTEGRATION_CASE_READ", "SUCCESS",
           f"Integration data read for {case.case_id_display}",
           case_id=case.case_id_display)
    return payload