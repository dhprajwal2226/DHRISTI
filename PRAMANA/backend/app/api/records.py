from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.domain import (
    Case, User, ITRecord, CDRRecord, FinancialRecord, CCTVRecord,
    VehicleRecord, LocationRecord, StatementRecord, AuditLog, FIRStatus, Evidence
)
from app.schemas.domain import (
    ITRecordCreate, CDRRecordCreate, FinancialRecordCreate,
    CCTVRecordCreate, VehicleRecordCreate, LocationRecordCreate, StatementRecordCreate
)
from app.security.auth import get_current_active_user
from app.security.case_access import authorize_case_or_404
from app.services.audit_service import audit_service
from datetime import datetime

router = APIRouter(prefix="/cases", tags=["records"])

def ensure_investigation_active(case: Case):
    if case.fir_status not in [FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE]:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "INVESTIGATION_NOT_ACTIVE",
                "message": "Investigation cannot begin until the FIR is approved by the SI."
            }
        )

@router.post("/{case_id}/it-records")
def create_it_record(case_id: int, data: ITRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)
    
    record = ITRecord(
        case_id=case_id, record_type=data.record_type, 
        suspect_info=data.suspect_info, narrative=data.narrative
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added {data.record_type} IT record",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.post("/{case_id}/cdr")
def create_cdr_record(case_id: int, data: CDRRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)
    
    record = CDRRecord(
        case_id=case_id, phone_number=data.phone_number, other_phone=data.other_phone,
        call_time=data.call_time, duration_seconds=data.duration_seconds,
        call_type=data.call_type, cell_tower_id=data.cell_tower_id, imei=data.imei
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added CDR for {data.phone_number}",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.post("/{case_id}/financial")
def create_financial_record(case_id: int, data: FinancialRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)
    
    record = FinancialRecord(
        case_id=case_id, transaction_id=data.transaction_id, date_time=data.date_time,
        sender=data.sender, receiver=data.receiver, amount=data.amount,
        transaction_type=data.transaction_type, bank_name=data.bank_name
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added financial transaction {data.transaction_id}",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.post("/{case_id}/cctv")
def create_cctv_record(case_id: int, data: CCTVRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)

    # A supplied evidence reference must exist AND belong to this same case.
    # Same generic 404 for both cases so other cases' evidence IDs are not revealed.
    if data.evidence_ref_id is not None:
        linked_evidence = db.query(Evidence).filter(
            Evidence.id == data.evidence_ref_id,
            Evidence.case_id == case_id
        ).first()
        if not linked_evidence:
            raise HTTPException(status_code=404, detail="Evidence not found")

    record = CCTVRecord(
        case_id=case_id, camera_id=data.camera_id, location=data.location,
        capture_timestamp=data.capture_timestamp, description=data.description,
        evidence_ref_id=data.evidence_ref_id
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added CCTV record for {data.camera_id}",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.post("/{case_id}/vehicles")
def create_vehicle_record(case_id: int, data: VehicleRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)
    
    record = VehicleRecord(
        case_id=case_id, registration_number=data.registration_number, vehicle_type=data.vehicle_type,
        make_model=data.make_model, color=data.color, source=data.source, notes=data.notes
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added vehicle record {data.registration_number}",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.post("/{case_id}/locations")
def create_location_record(case_id: int, data: LocationRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)
    
    record = LocationRecord(
        case_id=case_id, location_name=data.location_name, address=data.address,
        latitude=data.latitude, longitude=data.longitude, description=data.description
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added location record {data.location_name}",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.post("/{case_id}/statements")
def create_statement_record(case_id: int, data: StatementRecordCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    ensure_investigation_active(case)
    
    record = StatementRecord(
        case_id=case_id, person_reference=data.person_reference,
        statement_type=data.statement_type, statement_text=data.statement_text,
        officer_id=current_user.officer_profile.id if current_user.officer_profile else None
    )
    db.add(record)
    audit_service.record_event(
        db=db, action="DATA_CREATED", user=current_user, case_id=case.case_id_display,
        description=f"Added statement record for {data.person_reference}",
        ip_address=req.client.host if req.client else None, user_agent=req.headers.get("user-agent")
    )
    db.commit()
    db.refresh(record)
    return record

@router.get("/{case_id}/records")
def get_case_records(case_id: int, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "records access")
    
    return {
        "it_records": case.it_records,
        "cdr": case.cdr_records,
        "financial": case.financial_records,
        "cctv": case.cctv_records,
        "vehicles": case.vehicles,
        "locations": case.locations,
        "statements": case.statements
    }
