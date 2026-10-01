from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.domain import Case, User
from app.security.auth import get_current_active_user

router = APIRouter(prefix="/integration", tags=["integration"])

@router.get("/cases/{case_id_display}")
def get_case_integration_data(case_id_display: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    """
    PRAMANA Application 2 Integration Boundary.
    Provides structured case data for the AI-Powered Criminal Network Analysis System.
    """
    # Enforce supervisor or admin role for integration access (simplified check for prototype)
    if current_user.role not in ["Department Supervisor", "System Administrator"]:
         raise HTTPException(status_code=403, detail="Not authorized to access integration layer")

    case = db.query(Case).filter(Case.case_id_display == case_id_display).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    # Construct unified JSON structure representing the case entities
    return {
        "case": {
            "case_id": case.case_id_display,
            "fir_number": case.fir_number,
            "status": case.status,
            "registration_date": case.date_of_registration,
        },
        "entities": {
            "persons": [{"name": st.person_reference, "role": st.statement_type} for st in case.statements],
            "phones": [{"number": cdr.phone_number, "other": cdr.other_phone} for cdr in case.cdr_records],
            "vehicles": [{"reg": v.registration_number, "type": v.vehicle_type} for v in case.vehicles],
            "bank_accounts": [{"sender": fin.sender, "receiver": fin.receiver} for fin in case.financial_records]
        },
        "evidence_metadata": [
            {
                "id": ev.evidence_id_display, 
                "hash": ev.sha256_hash, 
                "status": ev.status
            } for ev in case.evidence
        ]
    }
