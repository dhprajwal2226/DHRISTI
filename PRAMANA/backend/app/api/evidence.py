import uuid
import os
from io import BytesIO
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Request
from minio.error import S3Error
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.domain import Case, Evidence, EvidenceStatus, FIRStatus, RoleEnum, User, AuditLog
from app.schemas.domain import EvidenceOut
from app.security.auth import get_current_active_user, require_roles
from app.security.case_access import authorize_case_or_404
from app.config import settings
from app.services.storage import storage, StorageObjectNotFound
from app.services.audit_service import audit_service
from app.services.integrity_service import integrity_service

router = APIRouter(prefix="/cases", tags=["evidence"])

# Upload size limit. Uses settings.MAX_EVIDENCE_FILE_SIZE_MB if it is ever added to config.py.
MAX_UPLOAD_BYTES = int(getattr(settings, "MAX_EVIDENCE_FILE_SIZE_MB", 50)) * 1024 * 1024

# MinIO error codes that mean "the object really is not there"
MISSING_OBJECT_CODES = ("NoSuchKey", "NoSuchObject")


class ArchiveRequest(BaseModel):
    reason: str


def _ip(req: Request):
    return req.client.host if req.client else None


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
    authorize_case_or_404(db, case, current_user, req, "evidence upload")

    # Enforce SI Approval / Active Investigation Requirement
    active_states = [FIRStatus.APPROVED, FIRStatus.INVESTIGATION_ACTIVE]
    if case.fir_status not in active_states:
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=current_user,
            case_id=case.case_id_display,
            result="FAILED",
            description=f"Attempted evidence upload before SI approval (Status: {case.fir_status})",
            ip_address=_ip(req),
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

    # Safe filename: basename only, never trust path parts from the client
    safe_name = os.path.basename((file.filename or "").replace("\\", "/")).strip()[:255]
    if not safe_name:
        raise HTTPException(status_code=400, detail="A file name is required")
    ext = os.path.splitext(safe_name)[1][:16].lower()

    # 1. Receive file (bounded read) & 2. Calculate its SHA-256 hash
    file_bytes = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File too large. Maximum allowed is {MAX_UPLOAD_BYTES // (1024 * 1024)} MB"
        )
    hash_hex = integrity_service.calculate_file_sha256(file_bytes)
    file_size = len(file_bytes)

    # 3. Store the evidence file in storage
    try:
        object_name = storage.upload_stream(
            stream=BytesIO(file_bytes),
            file_size=file_size,
            content_type=file.content_type,
            extension=ext
        )
    except Exception:
        raise HTTPException(status_code=503, detail="Evidence storage is unavailable. Nothing was saved. Try again later.")

    evidence_id_disp = f"EVD-{datetime.now().year}-{uuid.uuid4().hex[:6].upper()}"

    # 4. Store the original hash in database
    evidence = Evidence(
        evidence_id_display=evidence_id_disp,
        case_id=case_id,
        evidence_type=evidence_type,
        file_name=safe_name,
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
        description=f"Uploaded evidence {evidence_id_disp} ({safe_name}) with SHA-256 {hash_hex[:16]}...",
        ip_address=_ip(req),
        user_agent=req.headers.get("user-agent"),
        extra_metadata={"file_name": safe_name, "sha256_hash": hash_hex}
    )

    db.commit()
    db.refresh(evidence)
    return evidence


@router.get("/{case_id}/evidence", response_model=list[EvidenceOut])
def get_evidence_for_case(case_id: int, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "evidence list")

    evidence_items = db.query(Evidence).filter(Evidence.case_id == case_id).order_by(Evidence.id.desc()).all()

    audit_service.record_event(
        db=db,
        action="EVIDENCE_VIEWED",
        user=current_user,
        case_id=case.case_id_display,
        result="SUCCESS",
        description=f"Viewed evidence list for case {case.case_id_display}",
        ip_address=_ip(req),
        user_agent=req.headers.get("user-agent")
    )
    db.commit()

    return evidence_items


@router.post("/{case_id}/evidence/{evidence_id}/archive")
def archive_evidence(
    case_id: int,
    evidence_id: int,
    body: ArchiveRequest,
    req: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(RoleEnum.SUPERVISOR, RoleEnum.ADMIN))
):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "evidence archive")

    evidence = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.case_id == case_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")

    reason = (body.reason or "").strip()
    if not reason:
        raise HTTPException(status_code=400, detail="An archive reason is required")
    if evidence.status == EvidenceStatus.ARCHIVED:
        raise HTTPException(status_code=409, detail="Evidence is already archived")

    # Archiving only changes the status. The stored object and hash are never deleted or changed.
    previous_status = evidence.status.value if evidence.status else None
    evidence.status = EvidenceStatus.ARCHIVED
    now = datetime.now(timezone.utc)

    audit_service.record_event(
        db=db,
        action="EVIDENCE_ARCHIVED",
        user=current_user,
        case_id=case.case_id_display,
        evidence_id=evidence.evidence_id_display,
        record_id=evidence.evidence_id_display,
        result="SUCCESS",
        description=f"Archived evidence {evidence.evidence_id_display}. Reason: {reason}",
        ip_address=_ip(req),
        user_agent=req.headers.get("user-agent"),
        extra_metadata={
            "reason": reason,
            "previous_status": previous_status,
            "archived_at": now.isoformat(),
        }
    )

    db.commit()
    return {"message": "Evidence archived successfully"}


@router.post("/{case_id}/evidence/{evidence_id}/verify")
def verify_evidence(case_id: int, evidence_id: int, req: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "evidence verification")

    evidence = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.case_id == case_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")

    # 1. Retrieve the evidence from storage and classify any failure
    file_bytes = None
    missing = False
    unavailable = False
    error_type = None
    try:
        response = storage.download_stream(evidence.storage_reference)
        try:
            file_bytes = response.read()
        finally:
            response.close()
            response.release_conn()
    except StorageObjectNotFound:
        missing = True
    except S3Error as e:
        if e.code in MISSING_OBJECT_CODES:
            missing = True
        else:
            unavailable = True
            error_type = type(e).__name__
    except Exception as e:
        unavailable = True
        error_type = type(e).__name__

    if unavailable:
        # Storage problem: NOT evidence tampering. Do not touch the evidence record.
        audit_service.record_event(
            db=db,
            action="VERIFICATION_UNAVAILABLE",
            user=current_user,
            case_id=case.case_id_display,
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="ERROR",
            description=f"Could not verify {evidence.evidence_id_display}: storage unavailable ({error_type})",
            ip_address=_ip(req),
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        raise HTTPException(
            status_code=503,
            detail={
                "status": "VERIFICATION_UNAVAILABLE",
                "message": "Evidence storage is currently unavailable. Integrity was not checked. Try again later."
            }
        )

    if missing:
        audit_service.record_event(
            db=db,
            action="INTEGRITY_VIOLATION",
            user=current_user,
            case_id=case.case_id_display,
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="FAILED",
            description=f"Storage reports evidence object missing for {evidence.evidence_id_display}",
            ip_address=_ip(req),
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

    # 2. Recalculate SHA-256 (the stored hash is never overwritten)
    calculated_hash = integrity_service.calculate_file_sha256(file_bytes)
    is_valid = (calculated_hash == evidence.sha256_hash)
    evidence.last_verified_at = datetime.now(timezone.utc)

    if is_valid:
        evidence.integrity_status = "VERIFIED"
        audit_service.record_event(
            db=db,
            action="EVIDENCE_VERIFIED",
            user=current_user,
            case_id=case.case_id_display,
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="SUCCESS",
            description=f"Verified integrity of {evidence.evidence_id_display}. Hash matched: {calculated_hash[:16]}...",
            ip_address=_ip(req),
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
        evidence.integrity_status = "INTEGRITY_VIOLATION"
        audit_service.record_event(
            db=db,
            action="INTEGRITY_VIOLATION",
            user=current_user,
            case_id=case.case_id_display,
            evidence_id=evidence.evidence_id_display,
            record_id=evidence.evidence_id_display,
            result="FAILED",
            description=f"INTEGRITY VIOLATION DETECTED for {evidence.evidence_id_display}. Stored hash {evidence.sha256_hash[:12]}... != Calculated {calculated_hash[:12]}...",
            ip_address=_ip(req),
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
def get_evidence_audit(
    case_id: int,
    evidence_id: int,
    req: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(RoleEnum.SUPERVISOR, RoleEnum.ADMIN))
):
    case = db.query(Case).filter(Case.id == case_id).first()
    authorize_case_or_404(db, case, current_user, req, "evidence audit trail")

    evidence = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.case_id == case_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")

    logs = db.query(AuditLog).filter(
        (AuditLog.evidence_id == evidence.evidence_id_display) | (AuditLog.record_id == evidence.evidence_id_display)
    ).order_by(AuditLog.timestamp.desc()).all()
    return logs
