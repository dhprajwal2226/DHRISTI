from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy import update
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.domain import Case, User, FIRStatus, RoleEnum, PoliceStation, AuditLog
from app.schemas.domain import CaseCreate, CaseOut, FIRRejectRequest, FIRCreate, CaseUpdate
from app.security.auth import get_current_active_user
from app.services.audit_service import audit_service
from app.services.integrity_service import integrity_service
import uuid
from urllib.parse import unquote
import json
from datetime import datetime, timezone
from app.services.datetime_utils import to_utc_naive
from typing import Optional
from app.security.case_access import can_access_case, filter_visible_cases, authorize_case_or_404

router = APIRouter(prefix="/cases", tags=["cases"])

def is_si_authorized(user: User) -> bool:
    if not user or not user.is_active:
        return False
    return user.role in (RoleEnum.SO, RoleEnum.SUPERVISOR)

def find_case_by_identifier(case_id: str, db: Session) -> Optional[Case]:
    """Resolve a case by database primary key (ASCII digits) or exact case_id_display.

    fir_number is a business field and may be duplicated across stations, so it is
    never used as a lookup identifier. Digit strings are always primary keys.
    """
    if not case_id:
        return None
    clean_id = unquote(str(case_id).strip())
    if clean_id.isascii() and clean_id.isdigit():
        if len(clean_id) > 18:  # cannot be a valid SQLite integer key
            return None
        return db.query(Case).filter(Case.id == int(clean_id)).first()
    return db.query(Case).filter(Case.case_id_display == clean_id).first()

def require_fir_state(case: Case, allowed: list):
    if case.fir_status not in allowed:
        current = case.fir_status.value if hasattr(case.fir_status, "value") else str(case.fir_status)
        raise HTTPException(
            status_code=409,
            detail=f"Action not allowed while FIR is in state {current}",
        )

def ensure_case_integrity_or_409(db: Session, case: Case, user: User, req: Request, blocked_action: str):
    """Verify the stored hash against the real canonical data BEFORE any transition.

    On mismatch nothing about the case is rewritten (no new hash, no state change).
    One INTEGRITY_VIOLATION event is recorded per tampering episode: if the case's latest
    integrity event is already a violation with the same stored/calculated hashes, no new
    event is written. The violation is committed before the 409 is raised.
    """
    is_valid, stored_hash, calculated_hash = integrity_service.verify_case_integrity(case)
    if is_valid:
        return

    last = (
        db.query(AuditLog)
        .filter(
            AuditLog.case_id == case.case_id_display,
            AuditLog.action.in_(["INTEGRITY_VIOLATION", "INTEGRITY_CHECK"]),
        )
        .order_by(AuditLog.id.desc())
        .first()
    )
    already_recorded = False
    if last is not None and last.action == "INTEGRITY_VIOLATION":
        try:
            meta = json.loads(last.extra_metadata) if last.extra_metadata else {}
        except ValueError:
            meta = {}
        already_recorded = (
            meta.get("stored_hash") == stored_hash
            and meta.get("calculated_hash") == calculated_hash
        )

    if case.integrity_status != "INTEGRITY_VIOLATION":
        # Core UPDATE with an explicit last_modified_at: the column has onupdate=, which
        # would otherwise bump it. Flagging a violation is not a modification of case data.
        db.execute(
            update(Case)
            .where(Case.id == case.id)
            .values(
                integrity_status="INTEGRITY_VIOLATION",
                last_modified_at=case.last_modified_at,
            )
            .execution_options(synchronize_session=False)
        )
        db.refresh(case)
    if not already_recorded:
        audit_service.record_event(
            db=db,
            action="INTEGRITY_VIOLATION",
            user=user,
            case_id=case.case_id_display,
            result="FAILED",
            description=f"Case data integrity violation detected; {blocked_action} blocked",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent"),
            extra_metadata={
                "stored_hash": stored_hash,
                "calculated_hash": calculated_hash,
                "blocked_action": blocked_action,
            },
        )
    db.commit()
    raise HTTPException(
        status_code=409,
        detail={
            "code": "CASE_INTEGRITY_VIOLATION",
            "message": "Case data does not match its stored integrity hash. The requested action was blocked.",
        },
    )


@router.post("/", response_model=CaseOut)
@router.post("/file-fir", response_model=CaseOut)
def file_fir(case_data: FIRCreate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    # Station comes from the officer's profile, never from the request (except Admin/Supervisor)
    if current_user.role in (RoleEnum.ADMIN, RoleEnum.SUPERVISOR):
        if "station_id" not in case_data.model_fields_set or case_data.station_id is None:
            raise HTTPException(status_code=400, detail="station_id is required for Admin/Supervisor")
        if not db.query(PoliceStation).filter(PoliceStation.id == case_data.station_id).first():
            raise HTTPException(status_code=400, detail="Unknown station_id")
        station_id = case_data.station_id
    else:
        profile = current_user.officer_profile
        if profile is None or profile.station_id is None:
            raise HTTPException(status_code=400, detail="Your officer profile has no station assigned. Contact an administrator.")
        station_id = profile.station_id

    now = datetime.now(timezone.utc)
    new_case = Case(
        case_id_display=f"PRM-{now.year}-{uuid.uuid4().hex[:6].upper()}",
        fir_number=case_data.fir_number,
        station_id=station_id,
        district=case_data.district,
        state=case_data.state,
        date_of_registration=to_utc_naive(case_data.date_of_registration),
        offence_sections=case_data.offence_sections,
        complainant_info=case_data.complainant_info,
        incident_date=to_utc_naive(case_data.incident_date),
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
    query = db.query(Case).filter(
        (Case.fir_status == FIRStatus.PENDING_SI_APPROVAL) | (Case.fir_status == FIRStatus.SUBMITTED)
    )
    return filter_visible_cases(query, current_user).all()

@router.post("/{case_id}/submit", response_model=CaseOut)
def submit_fir(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    authorize_case_or_404(db, case, current_user, req, "FIR resubmission")
        
    require_fir_state(case, [FIRStatus.REJECTED])
    if case.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the officer who filed the FIR can resubmit it")

    ensure_case_integrity_or_409(db, case, current_user, req, "FIR resubmission")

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
        db.commit()
        raise HTTPException(status_code=403, detail="Only Station Officer (SI) or Supervisor can approve FIRs")

    case = find_case_by_identifier(case_id, db)
    authorize_case_or_404(db, case, current_user, req, "FIR approval")

    require_fir_state(case, [FIRStatus.PENDING_SI_APPROVAL, FIRStatus.SUBMITTED])
    if current_user.id in (case.created_by_id, case.submitted_by_id):
        raise HTTPException(status_code=403, detail="You cannot approve an FIR you filed or submitted")

    ensure_case_integrity_or_409(db, case, current_user, req, "FIR approval")

    now = datetime.now(timezone.utc)
    case.fir_status = FIRStatus.APPROVED
    case.approved_by_id = current_user.id
    case.approved_at = now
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
        db.commit()
        raise HTTPException(status_code=403, detail="Only Station Officer (SI) or Supervisor can reject FIRs")

    case = find_case_by_identifier(case_id, db)
    authorize_case_or_404(db, case, current_user, req, "FIR rejection")

    require_fir_state(case, [FIRStatus.PENDING_SI_APPROVAL, FIRStatus.SUBMITTED])

    reason = payload.rejection_reason if (payload and payload.rejection_reason and payload.rejection_reason.strip()) else "Returned by Station Officer for revisions"

    ensure_case_integrity_or_409(db, case, current_user, req, "FIR rejection")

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
    authorize_case_or_404(db, case, current_user, req, "start investigation")

    profile = current_user.officer_profile
    assigned_io = (
        current_user.role == RoleEnum.IO
        and profile is not None
        and case.investigating_officer_id == profile.id
    )
    if not (is_si_authorized(current_user) or assigned_io):
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=current_user,
            case_id=case.case_id_display,
            result="DENIED",
            description=f"User {current_user.officer_id} not permitted to start investigation on {case.case_id_display}",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        raise HTTPException(status_code=403, detail="Only the assigned IO, or an authorized Station Officer/Supervisor, can start the investigation")

    require_fir_state(case, [FIRStatus.APPROVED])

    ensure_case_integrity_or_409(db, case, current_user, req, "start investigation")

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
def update_case(case_id: str, case_data: CaseUpdate, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    authorize_case_or_404(db, case, current_user, req, "case edit")

    # Only the creator may edit, and only while the FIR is REJECTED (before resubmission)
    if case.created_by_id != current_user.id or case.fir_status != FIRStatus.REJECTED:
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=current_user,
            case_id=case.case_id_display,
            result="FAILED",
            description=f"Denied edit of case {case.case_id_display} (FIR status: {case.fir_status})",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        raise HTTPException(status_code=403, detail="Only the creator can edit a rejected FIR before resubmission")

    # Only explicitly supplied editable fields are applied; omitted fields are kept.
    changes = case_data.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(
            status_code=422,
            detail={"code": "NO_EDITABLE_FIELDS",
                    "message": "No editable fields were supplied. Nothing was changed."},
        )

    # Verify the stored hash BEFORE changing anything (blocks 409 on tampering).
    ensure_case_integrity_or_409(db, case, current_user, req, "case edit")
    was_valid, previous_hash, _ = integrity_service.verify_case_integrity(case)

    # station_id, identifiers and lifecycle fields are intentionally NOT editable
    for field, value in changes.items():
        if field in ("date_of_registration", "incident_date"):
            value = to_utc_naive(value)
        setattr(case, field, value)
    case.last_modified_at = datetime.now(timezone.utc)

    # Hash is recalculated for the authorized edit. This is NOT an independent integrity
    # verification, so integrity_status / last_verified_at are left unchanged.
    case.integrity_hash = integrity_service.generate_case_hash(case)

    audit_service.record_event(
        db=db,
        action="CASE_UPDATED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Edited rejected FIR {case.case_id_display}. Hash recalculated after authorized edit (not an integrity verification).",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent"),
        extra_metadata={"hash_valid_before_edit": was_valid, "previous_hash": previous_hash, "new_hash": case.integrity_hash}
    )

    db.commit()
    db.refresh(case)
    return case


@router.post("/{case_id}/verify-integrity")
def verify_case_integrity(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    authorize_case_or_404(db, case, current_user, req, "integrity verification")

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
    query = db.query(Case).filter(
        (Case.case_id_display.ilike(search_query)) |
        (Case.fir_number.ilike(search_query))
    )
    return filter_visible_cases(query, current_user).all()


@router.get("/", response_model=list[CaseOut])
def get_cases(db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    return filter_visible_cases(db.query(Case), current_user).all()


@router.get("/{case_id}", response_model=CaseOut)
def get_case(case_id: str, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = find_case_by_identifier(case_id, db)
    authorize_case_or_404(db, case, current_user, req, "case view")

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
