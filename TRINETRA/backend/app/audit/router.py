from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from db.session import get_db
from auth.dependencies import require_clearance
from audit.ledger import CryptoAuditLedger
from pydantic import BaseModel
from typing import List
from datetime import datetime

router = APIRouter(prefix="/audit", tags=["audit"])
ledger = CryptoAuditLedger()

class AuditEntryResponse(BaseModel):
    id: str
    sequence_num: int
    prev_hash: str
    current_hash: str
    timestamp: datetime
    officer_id: str
    action: str
    resource_id: str
    resource_type: str
    decision: str
    ip_address: str
    station_id: str

    class Config:
        from_attributes = True

class VerificationResponse(BaseModel):
    valid: bool
    broken_at: int | None
    total_entries: int

@router.get("/logs", response_model=List[AuditEntryResponse])
async def get_audit_logs(db: AsyncSession = Depends(get_db), current_officer=Depends(require_clearance(3))):
    entries = await ledger.get_recent(db, limit=100)
    return entries

@router.get("/verify", response_model=VerificationResponse)
async def verify_audit_chain(db: AsyncSession = Depends(get_db), current_officer=Depends(require_clearance(3))):
    result = await ledger.verify_chain(db)
    return result
