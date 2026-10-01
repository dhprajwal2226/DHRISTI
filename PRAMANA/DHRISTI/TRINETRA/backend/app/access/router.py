from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from db.session import get_db
from db.models import AccessRequest, Officer
from auth.dependencies import get_current_officer, require_clearance
from audit.ledger import CryptoAuditLedger
from pydantic import BaseModel
from typing import List
from datetime import datetime, timezone
import uuid

router = APIRouter(prefix="/access", tags=["access"])
ledger = CryptoAuditLedger()

class AccessRequestCreate(BaseModel):
    requested_case_id: str
    reason: str

class AccessRequestResponse(BaseModel):
    id: str
    requested_case_id: str
    requesting_officer_id: str
    reason: str
    status: str
    timestamp: datetime
    department: str
    decision_timestamp: datetime | None
    approver_id: str | None

    class Config:
        from_attributes = True

@router.get("/requests", response_model=List[AccessRequestResponse])
async def list_requests(db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(get_current_officer)):
    query = select(AccessRequest)
    if current_officer.clearance_level < 3:
        query = query.where(AccessRequest.requesting_officer_id == current_officer.id)
    result = await db.execute(query)
    return result.scalars().all()

@router.post("/requests", response_model=AccessRequestResponse)
async def create_request(req: AccessRequestCreate, db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(get_current_officer)):
    new_req = AccessRequest(
        id=f"AR-{uuid.uuid4().hex[:8]}",
        requested_case_id=req.requested_case_id,
        requesting_officer_id=current_officer.id,
        reason=req.reason,
        status="PENDING",
        department=current_officer.department
    )
    db.add(new_req)
    await ledger.append_entry(db, current_officer.id, "REQUEST_ACCESS", req.requested_case_id, "CASE", "PENDING", "0.0.0.0", current_officer.station_id)
    await db.commit()
    return new_req

@router.post("/requests/{req_id}/decision")
async def decide_request(req_id: str, approve: bool, db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(require_clearance(3))):
    result = await db.execute(select(AccessRequest).where(AccessRequest.id == req_id))
    req = result.scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
        
    req.status = "APPROVED" if approve else "DENIED"
    req.approver_id = current_officer.id
    req.decision_timestamp = datetime.now(timezone.utc)
    
    # Update officer authorized cases if approved
    if approve:
        off_res = await db.execute(select(Officer).where(Officer.id == req.requesting_officer_id))
        requester = off_res.scalar_one()
        auth_cases = list(requester.authorized_case_ids)
        if req.requested_case_id not in auth_cases:
            auth_cases.append(req.requested_case_id)
            requester.authorized_case_ids = auth_cases
            
    await ledger.append_entry(db, current_officer.id, "DECIDE_ACCESS", req.requested_case_id, "CASE", req.status, "0.0.0.0", current_officer.station_id)
    await db.commit()
    return {"message": f"Request {req.status}", "request_id": req_id}
