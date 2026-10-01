from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from app.database import get_db
from app.models.domain import User, OTPSession
from app.schemas.domain import LoginRequest, OTPVerifyRequest, Token
from app.security.auth import verify_password, create_access_token
from app.services.audit_service import audit_service
import uuid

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
    
    # Generate mock OTP (e.g., 123456 for demo)
    otp = "123456"
    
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
    
    return {"message": "OTP sent to registered mobile number", "mock_otp": otp}

@router.post("/verify-otp", response_model=Token)
def verify_otp(request: OTPVerifyRequest, req: Request, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    
    user = db.query(User).filter(User.officer_id == request.officer_id).first()
    
    # Find valid OTP
    otp_session = db.query(OTPSession).filter(
        OTPSession.officer_id == request.officer_id,
        OTPSession.otp_code == request.otp_code,
        OTPSession.is_used == False
    ).order_by(OTPSession.id.desc()).first()
    
    if not otp_session:
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=user,
            officer_id=request.officer_id,
            result="FAILED",
            description=f"Invalid OTP entered for officer {request.officer_id}",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent")
        )
        db.commit()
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
    access_token = create_access_token(data={"sub": request.officer_id, "role": "Investigating Officer"})
    return {"access_token": access_token, "token_type": "bearer"}
