from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from core.security import decode_token
from db.session import get_db
from db.models import Officer

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")

async def get_current_officer(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> Officer:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_token(token)
    officer_id: str = payload.get("sub")
    if officer_id is None:
        raise credentials_exception
    
    result = await db.execute(select(Officer).where(Officer.id == officer_id))
    officer = result.scalar_one_or_none()
    if officer is None:
        raise credentials_exception
    return officer

def require_clearance(level: int):
    async def clearance_dependency(current_officer: Officer = Depends(get_current_officer)) -> Officer:
        if current_officer.clearance_level < level:
            raise HTTPException(status_code=403, detail="Insufficient clearance level")
        return current_officer
    return clearance_dependency

def abac_check(case_id: str):
    async def abac_dependency(current_officer: Officer = Depends(get_current_officer)) -> str:
        if current_officer.clearance_level >= 4:
            return case_id
        if case_id in current_officer.authorized_case_ids:
            return case_id
        raise HTTPException(status_code=403, detail="Not authorized to access this case")
    return abac_dependency
