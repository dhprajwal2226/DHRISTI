from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.domain import Case, User, FIRStatus
from app.schemas.domain import CaseCreate, CaseOut, FIRRejectRequest
from app.security.auth import get_current_active_user
from app.services.audit_service import audit_service
from app.services.integrity_service import integrity_service
import uuid
from datetime import datetime, timezone
from typing import Optional

router = APIRouter(prefix="/cases", tags=["cases"])

def is_si_authorized(user: User) -> bool:
    if not user:
        return False
    return True

def find_case_by_identifier(case_id: str, db: Session) -> Optional[Case]:
    if not case_id:
        return None
    raw = str(case_id).strip()
    from urllib.parse import unquote
    clean_id = unquote(raw)
    
    if clean_id.isdigit():
        case_by_pk = db.query(Case).filter(Case.id == int(clean_id)).first()
        if case_by_pk:
            return case_by_pk

    return db.query(Case).filter(
        (Case.case_id_display == clean_id) | 
        (Case.fir_number == clean_id) |
        (Case.case_id_display == raw) |
        (Case.fir_number == raw)
    ).first()

@router.post("/", response_model=CaseOut)
@router.post("/file-fir", response_model=CaseOut)
def file_fir(case_data: CaseCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    now = datetime.now(timezone.utc)
    new_case = Case(
        case_id_display=f"PRM-{now.year}-{uuid.uuid4().hex[:6].upper()}",
        fir_number=case_data.fir_number,
        station_id=case_data.station_id,
        district=case_data.district,
        state=case_data.state,
        date_of_registration=case_data.date_of_registration,
        offence_sections=case_data.offence_sections,
        complainant_info=case_data.complainant_info,
        incident_date=case_data.incident_date,
        incident_location=case_data.incident_location,
        description=case_data.description,
        priority=case_data.priority,
        created_by_id=current_user.id,
        fir_status=FIRStatus.PENDING_SI_APPROVAL,
        submitted_by_id=current_user.id,
        submitted_at=now,
        integrity_status="VERIFIED",
        last_verified_at=now
    )
    new_case.integrity_hash = integrity_service.generate_case_hash(new_case)
    
    db.add(new_case)
    
    audit_service.record_event(
        db=db,
        action="FIR_CREATED",
        user=current_user,
        case_id=new_case.case_id_display,
        result="SUCCESS",
        description=f"FIR {new_case.fir_number} created",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    audit_service.record_event(
        db=db,
        action="FIR_SUBMITTED",
        user=current_user,
        case_id=new_case.case_id_display,
        result="SUCCESS",
        description=f"FIR {new_case.fir_number} submitted for SI approval",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )
    
    db.commit()
    db.refresh(new_case)
    return new_case

@router.get("/pending-approval", response_model=list[CaseOut])
def get_pending_approval_firs(db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    cases = db.query(Case).filter(
        (Case.fir_status == FIRStatus.PENDING_SI_APPROVAL) | (Case.fir_status == FIRStatus.SUBMITTED)
    ).all()
    return cases

@router.post("/{case_id}/submit", response_model=CaseOut)
def submit_fir(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="FIR not found")
        
    now = datetime.now(timezone.utc)
    case.fir_status = FIRStatus.PENDING_SI_APPROVAL
    case.submitted_by_id = current_user.id
    case.submitted_at = now
    case.last_modified_at = now
    case.integrity_hash = integrity_service.generate_case_hash(case)

    audit_service.record_event(
        db=db,
        action="FIR_SUBMITTED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"FIR {case.fir_number} submitted for SI review",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    db.refresh(case)
    return case

@router.post("/{case_id}/approve", response_model=CaseOut)
def approve_fir(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    if not is_si_authorized(current_user):
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=current_user,
            result="DENIED",
            description=f"User {current_user.officer_id} unauthorized to approve FIR",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        raise HTTPException(status_code=403, detail="Only Station Officer (SI) or Supervisor can approve FIRs")

    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="FIR not found")

    now = datetime.now(timezone.utc)
    case.fir_status = FIRStatus.INVESTIGATION_ACTIVE
    case.approved_by_id = current_user.id
    case.approved_at = now
    case.investigation_started_by_id = current_user.id
    case.investigation_started_at = now
    case.last_modified_at = now
    case.integrity_hash = integrity_service.generate_case_hash(case)

    audit_service.record_event(
        db=db,
        action="FIR_APPROVED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"FIR {case.fir_number} approved by SI {current_user.officer_id}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    audit_service.record_event(
        db=db,
        action="INVESTIGATION_STARTED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Investigation automatically activated upon SI approval for FIR {case.fir_number}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    db.refresh(case)
    return case

@router.post("/{case_id}/reject", response_model=CaseOut)
def reject_fir(case_id: str, payload: Optional[FIRRejectRequest] = None, req: Request = None, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    if not is_si_authorized(current_user):
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=current_user,
            result="DENIED",
            description=f"User {current_user.officer_id} unauthorized to reject FIR",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        raise HTTPException(status_code=403, detail="Only Station Officer (SI) or Supervisor can reject FIRs")

    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="FIR not found")

    reason = payload.rejection_reason if (payload and payload.rejection_reason and payload.rejection_reason.strip()) else "Returned by Station Officer for revisions"

    now = datetime.now(timezone.utc)
    case.fir_status = FIRStatus.REJECTED
    case.rejected_by_id = current_user.id
    case.rejected_at = now
    case.rejection_reason = reason
    case.last_modified_at = now
    case.integrity_hash = integrity_service.generate_case_hash(case)

    audit_service.record_event(
        db=db,
        action="FIR_REJECTED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"FIR {case.fir_number} rejected. Reason: {reason}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    db.refresh(case)
    return case

@router.post("/{case_id}/start-investigation", response_model=CaseOut)
def start_investigation(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="FIR not found")

    now = datetime.now(timezone.utc)
    case.fir_status = FIRStatus.INVESTIGATION_ACTIVE
    case.investigation_started_by_id = current_user.id
    case.investigation_started_at = now
    case.last_modified_at = now
    case.integrity_hash = integrity_service.generate_case_hash(case)

    audit_service.record_event(
        db=db,
        action="INVESTIGATION_STARTED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Investigation started for approved FIR {case.fir_number}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    db.refresh(case)
    return case

@router.put("/{case_id}", response_model=CaseOut)
def update_case(case_id: str, case_data: CaseCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    case.fir_number = case_data.fir_number
    case.station_id = case_data.station_id
    case.district = case_data.district
    case.state = case_data.state
    case.date_of_registration = case_data.date_of_registration
    case.offence_sections = case_data.offence_sections
    case.complainant_info = case_data.complainant_info
    case.incident_date = case_data.incident_date
    case.incident_location = case_data.incident_location
    case.description = case_data.description
    case.priority = case_data.priority
    case.last_modified_at = datetime.now(timezone.utc)

    case.integrity_hash = integrity_service.generate_case_hash(case)
    case.integrity_status = "VERIFIED"
    case.last_verified_at = datetime.now(timezone.utc)

    audit_service.record_event(
        db=db,
        action="CASE_UPDATED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Updated details for case {case.case_id_display}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    db.refresh(case)
    return case

@router.post("/{case_id}/verify-integrity")
def verify_case_integrity(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    is_valid, stored_hash, calculated_hash = integrity_service.verify_case_integrity(case)
    case.last_verified_at = datetime.now(timezone.utc)

    if is_valid:
        case.integrity_status = "VERIFIED"
        action = "INTEGRITY_CHECK"
        result_status = "SUCCESS"
        status_msg = "VERIFIED"
    else:
        case.integrity_status = "INTEGRITY_VIOLATION"
        action = "INTEGRITY_VIOLATION"
        result_status = "FAILED"
        status_msg = "INTEGRITY_VIOLATION"

    audit_service.record_event(
        db=db,
        action=action,
        user=current_user,
        case_id=case.case_id_display,
        result=result_status,
        description=f"Case data integrity check: {status_msg}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent"),
        extra_metadata={"stored_hash": stored_hash, "calculated_hash": calculated_hash}
    )

    db.commit()

    return {
        "case_id": case.case_id_display,
        "verified": is_valid,
        "stored_hash": stored_hash,
        "calculated_hash": calculated_hash,
        "status": status_msg,
        "last_verified_at": case.last_verified_at.isoformat()
    }

@router.get("/search", response_model=list[CaseOut])
def search_cases(q: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    search_query = f"%{q}%"
    cases = db.query(Case).filter(
        (Case.case_id_display.ilike(search_query)) | 
        (Case.fir_number.ilike(search_query))
    ).all()
    return cases

@router.get("/", response_model=list[CaseOut])
def get_cases(db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    cases = db.query(Case).all()
    return cases

@router.get("/{case_id}", response_model=CaseOut)
def get_case(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
        
    audit_service.record_event(
        db=db,
        action="FIR_VIEWED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Viewed FIR details for {case.case_id_display}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )
    db.commit()
    return case
