import hashlib
import uuid
import os
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Request
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from app.database import get_db
from app.models.domain import Case, Evidence, EvidenceStatus, User, AuditLog
from app.schemas.domain import EvidenceOut
from app.security.auth import get_current_active_user
from app.config import settings
from app.services.storage import storage
from app.services.audit_service import audit_service
from app.services.integrity_service import integrity_service

router = APIRouter(prefix="/cases", tags=["evidence"])

@router.post("/{case_id}/evidence", response_model=EvidenceOut)
def upload_evidence(
    case_id: int, 
    req: Request,
    evidence_type: str = Form(...),
    description: str = Form(""),
    file: UploadFile = File(...), 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_active_user)
):
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    # Enforce SI Approval / Active Investigation Requirement
    from app.models.domain import FIRStatus
    active_states = [FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE]
    if case.fir_status not in active_states:
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=current_user,
            case_id=case.case_id_display,
            result="FAILED",
            description=f"Attempted evidence upload before SI approval (Status: {case.fir_status})",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "INVESTIGATION_NOT_ACTIVE",
                "message": "Investigation cannot begin until the FIR is approved by the SI."
            }
        )
    active_evidence_count = db.query(Evidence).filter(
        Evidence.case_id == case_id,
        Evidence.status == EvidenceStatus.ACTIVE
    ).count()
    
    if active_evidence_count >= settings.MAX_EVIDENCE_FILES_PER_CASE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Maximum active evidence limit reached: {settings.MAX_EVIDENCE_FILES_PER_CASE}/{settings.MAX_EVIDENCE_FILES_PER_CASE}. Archive an existing evidence item before adding new evidence."
        )

    # 1. Receive file & 2. Calculate its SHA-256 cryptographic hash
    file_bytes = file.file.read()
    hash_hex = integrity_service.calculate_file_sha256(file_bytes)
    file_size = len(file_bytes)
    
    # 3. Store the evidence file in storage
    from io import BytesIO
    stream = BytesIO(file_bytes)
    ext = os.path.splitext(file.filename)[1]
    
    object_name = storage.upload_stream(
        stream=stream, 
        file_size=file_size, 
        content_type=file.content_type, 
        extension=ext
    )
    
    evidence_id_disp = f"EVD-{datetime.now().year}-{uuid.uuid4().hex[:6].upper()}"
    
    # 4. Store the original hash in database
    evidence = Evidence(
        evidence_id_display=evidence_id_disp,
        case_id=case_id,
        evidence_type=evidence_type,
        file_name=file.filename,
        file_size=file_size,
        mime_type=file.content_type,
        description=description,
        collected_by_id=current_user.officer_profile.id if current_user.officer_profile else None,
        sha256_hash=hash_hex,
        storage_reference=object_name,
        status=EvidenceStatus.ACTIVE,
        integrity_status="VERIFIED",
        last_verified_at=datetime.now(timezone.utc)
    )
    db.add(evidence)
    
    # 5. Record EVIDENCE_UPLOADED audit event
    audit_service.record_event(
        db=db,
        action="EVIDENCE_UPLOADED",
        user=current_user,
        case_id=case.case_id_display,
        evidence_id=evidence_id_disp,
        record_id=evidence_id_disp,
        result="SUCCESS",
        description=f"Uploaded evidence {evidence_id_disp} ({file.filename}) with SHA-256 {hash_hex[:16]}...",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent"),
        extra_metadata={"file_name": file.filename, "sha256_hash": hash_hex}
    )
    
    db.commit()
    db.refresh(evidence)
    return evidence

@router.get("/{case_id}/evidence", response_model=list[EvidenceOut])
def get_evidence_for_case(case_id: int, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    
    evidence_items = db.query(Evidence).filter(Evidence.case_id == case_id).order_by(Evidence.id.desc()).all()
    
    audit_service.record_event(
        db=db,
        action="EVIDENCE_VIEWED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Viewed evidence list for case {case.case_id_display}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )
    db.commit()

    return evidence_items

@router.post("/{case_id}/evidence/{evidence_id}/archive")
def archive_evidence(case_id: int, evidence_id: int, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.case_id == case_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")
        
    evidence.status = EvidenceStatus.ARCHIVED
    case = db.query(Case).filter(Case.id == case_id).first()
    
    audit_service.record_event(
        db=db,
        action="EVIDENCE_ARCHIVED",
        user=current_user,
        case_id=case.case_id_display if case else str(case_id),
        evidence_id=evidence.evidence_id_display,
        record_id=evidence.evidence_id_display,
        result="SUCCESS",
        description=f"Archived evidence {evidence.evidence_id_display}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )
    
    db.commit()
    return {"message": "Evidence archived successfully"}

@router.post("/{case_id}/evidence/{evidence_id}/verify")
def verify_evidence(case_id: int, evidence_id: int, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.case_id == case_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")
        
    case = db.query(Case).filter(Case.id == case_id).first()
    
    # 1. Retrieve the evidence from storage
    try:
        response = storage.download_stream(evidence.storage_reference)
        file_bytes = response.read()
        response.close()
        response.release_conn()
    except Exception as e:
        audit_service.record_event(
            db=db,
            action="INTEGRITY_VIOLATION",
            user=current_user,
            case_id=case.case_id_display if case else str(case_id),
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="FAILED",
            description=f"Storage missing evidence file for {evidence.evidence_id_display}",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        evidence.integrity_status = "INTEGRITY_VIOLATION"
        evidence.last_verified_at = datetime.now(timezone.utc)
        db.commit()
        return {
            "evidence_id": evidence.evidence_id_display,
            "verified": False,
            "stored_hash": evidence.sha256_hash,
            "calculated_hash": None,
            "status": "INTEGRITY_VIOLATION",
            "message": "Evidence file missing from storage"
        }
        
    # 2. Recalculate SHA-256
    calculated_hash = integrity_service.calculate_file_sha256(file_bytes)
    is_valid = (calculated_hash == evidence.sha256_hash)
    evidence.last_verified_at = datetime.now(timezone.utc)
    
    if is_valid:
        evidence.integrity_status = "VERIFIED"
        audit_service.record_event(
            db=db,
            action="EVIDENCE_VERIFIED",
            user=current_user,
            case_id=case.case_id_display if case else str(case_id),
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="SUCCESS",
            description=f"Verified integrity of {evidence.evidence_id_display}. Hash matched: {calculated_hash[:16]}...",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent"),
            extra_metadata={"stored_hash": evidence.sha256_hash, "calculated_hash": calculated_hash}
        )
        db.commit()
        return {
            "evidence_id": evidence.evidence_id_display,
            "verified": True,
            "stored_hash": evidence.sha256_hash,
            "calculated_hash": calculated_hash,
            "status": "VERIFIED"
        }
    else:
        # Integrity mismatch detected! Do NOT update stored hash!
        evidence.integrity_status = "INTEGRITY_VIOLATION"
        audit_service.record_event(
            db=db,
            action="INTEGRITY_VIOLATION",
            user=current_user,
            case_id=case.case_id_display if case else str(case_id),
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="FAILED",
            description=f"INTEGRITY VIOLATION DETECTED for {evidence.evidence_id_display}. Stored hash {evidence.sha256_hash[:12]}... != Calculated {calculated_hash[:12]}...",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent"),
            extra_metadata={"stored_hash": evidence.sha256_hash, "calculated_hash": calculated_hash}
        )
        db.commit()
        return {
            "evidence_id": evidence.evidence_id_display,
            "verified": False,
            "stored_hash": evidence.sha256_hash,
            "calculated_hash": calculated_hash,
            "status": "INTEGRITY_VIOLATION"
        }

@router.get("/{case_id}/evidence/{evidence_id}/audit")
def get_evidence_audit(case_id: int, evidence_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.case_id == case_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")
        
    logs = db.query(AuditLog).filter(
        (AuditLog.evidence_id == evidence.evidence_id_display) | (AuditLog.record_id == evidence.evidence_id_display)
    ).order_by(AuditLog.timestamp.desc()).all()
    return logs
