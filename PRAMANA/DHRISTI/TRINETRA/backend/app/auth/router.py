from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from core.security import verify_password, create_access_token
from db.session import get_db
from db.models import Officer
from auth.dependencies import get_current_officer
from pydantic import BaseModel

router = APIRouter(prefix="/auth", tags=["auth"])

class OfficerProfile(BaseModel):
    id: str
    name: str
    station_id: str
    clearance: int
    department: str
    
    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    officer: OfficerProfile

@router.post("/token", response_model=TokenResponse)
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Officer).where(Officer.email == form_data.username))
    officer = result.scalar_one_or_none()
    
    if not officer or not verify_password(form_data.password, officer.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = create_access_token(
        data={
            "sub": officer.id,
            "station_id": officer.station_id,
            "clearance": officer.clearance_level,
            "authorized_case_ids": officer.authorized_case_ids,
            "department": officer.department,
            "name": officer.name
        }
    )
    return {
        "access_token": access_token, 
        "token_type": "bearer", 
        "officer": {
            "id": officer.id,
            "name": officer.name,
            "station_id": officer.station_id,
            "clearance": officer.clearance_level,
            "department": officer.department
        }
    }

@router.get("/me", response_model=OfficerProfile)
async def read_users_me(current_officer: Officer = Depends(get_current_officer)):
    return {
        "id": current_officer.id,
        "name": current_officer.name,
        "station_id": current_officer.station_id,
        "clearance": current_officer.clearance_level,
        "department": current_officer.department
    }
