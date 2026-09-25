from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from db.session import get_db
from db.models import Case, Entity, Evidence, NexusRecord
from auth.dependencies import get_current_officer
from pydantic import BaseModel
from typing import List
from datetime import datetime

router = APIRouter(prefix="/cases", tags=["cases"])

class CaseResponse(BaseModel):
    id: str
    fir_number: str
    title: str
    status: str
    sensitivity: str
    investigating_unit: str
    description: str
    created_at: datetime

    class Config:
        from_attributes = True

@router.get("", response_model=List[CaseResponse])
async def list_cases(db: AsyncSession = Depends(get_db), current_officer = Depends(get_current_officer)):
    query = select(Case)
    if current_officer.clearance_level < 4:
        # Filter by authorized case ids
        query = query.where(Case.id.in_(current_officer.authorized_case_ids))
    result = await db.execute(query)
    return result.scalars().all()

@router.get("/{case_id}")
async def get_case_detail(case_id: str, db: AsyncSession = Depends(get_db), current_officer = Depends(get_current_officer)):
    if current_officer.clearance_level < 4 and case_id not in current_officer.authorized_case_ids:
        raise HTTPException(status_code=403, detail="Not authorized to access this case")
        
    result = await db.execute(select(Case).where(Case.id == case_id))
    case_obj = result.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=404, detail="Case not found")
        
    # Get stats
    ev_count = (await db.execute(select(func.count(Evidence.id)).where(Evidence.case_id == case_id))).scalar()
    
    return {
        "case": case_obj,
        "stats": {
            "evidence_count": ev_count,
            "entity_count": 0, # Placeholder
            "nexus_count": 0 # Placeholder
        }
    }
