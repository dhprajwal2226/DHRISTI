from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.cases.models import Case
from app.db.database import get_db
from app.audit.logger import create_audit_log


router = APIRouter(
    prefix="/api/cases",
    tags=["Cases"]
)


@router.post("")
def create_case(
    case_data: dict,
    request: Request,
    db: Session = Depends(get_db)
):
    case = Case(
        case_id=case_data["case_id"],
        fir_number=case_data["fir_number"],
        title=case_data["title"],
        status=case_data["status"],
        investigating_unit=case_data["investigating_unit"],
        sensitivity=case_data["sensitivity"],
        description=case_data.get("description"),
    )

    db.add(case)
    db.commit()
    db.refresh(case)

    # Create audit log automatically
    ip_address = request.client.host if request.client else "unknown"

    create_audit_log(
        db=db,
        officer_id=case_data.get("officer_id", "OFF-001"),
officer_name=case_data.get("officer_name", "Arjun Kumar"),
        action="CREATE_CASE",
        resource=case.case_id,
        decision="ALLOWED",
        ip_address=ip_address,
    )

    return {
        "message": "Case created successfully",
        "case": {
            "id": case.id,
            "case_id": case.case_id,
            "fir_number": case.fir_number,
            "title": case.title,
            "status": case.status,
            "investigating_unit": case.investigating_unit,
            "sensitivity": case.sensitivity,
            "description": case.description,
        }
    }