from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from app.database import get_db
from app.models.domain import User, OTPSession
from app.schemas.domain import LoginRequest, OTPVerifyRequest, Token
from app.security.auth import verify_password, create_access_token
from app.services.audit_service import audit_service
import uuid
import secrets
from app.config import settings

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/login")
def login(request: LoginRequest, req: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(
        User.officer_id == request.officer_id,
        User.mobile_number == request.mobile_number
    ).first()
    
    if not user or not verify_password(request.password, user.hashed_password):
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            officer_id=request.officer_id,
            result="FAILED",
            description=f"Failed login attempt for officer {request.officer_id}",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username, mobile number, or password",
        )
    
    # Random 6-digit OTP from a cryptographically secure source
    otp = f"{secrets.randbelow(1000000):06d}"
    
    # Invalidate previous OTPs
    db.query(OTPSession).filter(OTPSession.officer_id == user.officer_id).update({"is_used": True})
    
    new_otp = OTPSession(
        officer_id=user.officer_id,
        otp_code=otp,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=5)
    )
    db.add(new_otp)

    audit_service.record_event(
        db=db,
        action="LOGIN",
        user=user,
        result="SUCCESS",
        description=f"Initial login step triggered for officer {user.officer_id}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    
    response = {"message": "OTP sent to registered mobile number"}
    # The OTP is only returned when demo mode is explicitly on and we are not in production
    if settings.DEMO_MODE and settings.ENV.strip().lower() not in ("production", "prod"):
        response["mock_otp"] = otp
    return response

@router.post("/verify-otp", response_model=Token)
def verify_otp(request: OTPVerifyRequest, req: Request, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    
    user = db.query(User).filter(User.officer_id == request.officer_id).first()
    
    # Latest unused OTP session for this officer; the code is compared below
    otp_session = db.query(OTPSession).filter(
        OTPSession.officer_id == request.officer_id,
        OTPSession.is_used == False
    ).order_by(OTPSession.id.desc()).first()

    code_ok = bool(otp_session) and secrets.compare_digest(
        (otp_session.otp_code or "").encode("utf-8"),
        request.otp_code.encode("utf-8"),
    )

    if not code_ok:
        locked = False
        attempt_info = "no active OTP session"
        if otp_session:
            otp_session.failed_attempts = (otp_session.failed_attempts or 0) + 1
            locked = otp_session.failed_attempts >= settings.OTP_MAX_ATTEMPTS
            if locked:
                otp_session.is_used = True  # invalidate: a new login is required
            attempt_info = f"attempt {otp_session.failed_attempts} of {settings.OTP_MAX_ATTEMPTS}"
        # The submitted OTP is never written to the audit log
        audit_service.record_event(
            db=db,
            action="OTP_LOCKED" if locked else "ACCESS_DENIED",
            user=user,
            officer_id=request.officer_id,
            result="FAILED",
            description=f"Invalid OTP for officer {request.officer_id} ({attempt_info})",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        if locked:
            raise HTTPException(status_code=429, detail="Too many failed OTP attempts. Request a new OTP.")
        raise HTTPException(status_code=400, detail="Invalid OTP")
        
    expires = otp_session.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
        
    if expires < now:
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=user,
            officer_id=request.officer_id,
            result="FAILED",
            description=f"Expired OTP used for officer {request.officer_id}",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
        raise HTTPException(status_code=400, detail="OTP expired")
        
    if not user or not user.is_active:
        raise HTTPException(status_code=403, detail="Account not available")

    # Mark as used
    otp_session.is_used = True

    audit_service.record_event(
        db=db,
        action="OTP_VERIFIED",
        user=user,
        result="SUCCESS",
        description=f"OTP verified successfully for officer {request.officer_id}",
        ip_address=req.client.host if req.client else None,
        user_agent=req.headers.get("user-agent")
    )

    db.commit()
    
    # Generate JWT
    access_token = create_access_token(data={"sub": request.officer_id, "role": user.role.value})
    return {"access_token": access_token, "token_type": "bearer"}
