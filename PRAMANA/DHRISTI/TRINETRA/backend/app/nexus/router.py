from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from db.session import get_db
from db.models import Officer
from auth.dependencies import get_current_officer, require_clearance
from nexus.schemas import NexusSummary, NexusDetailResponse, NexusFilterParams, CrossCaseIntelResponse
from nexus.service import nexus_service

router = APIRouter(prefix="/nexus", tags=["nexus"])

@router.get("", response_model=List[NexusSummary])
async def list_nexus(
    severity: str = Query(None),
    min_confidence: float = Query(None),
    case_id: str = Query(None),
    jurisdiction: str = Query(None),
    db: AsyncSession = Depends(get_db), 
    current_officer: Officer = Depends(get_current_officer)
):
    filters = NexusFilterParams(
        severity=severity,
        min_confidence=min_confidence,
        case_id=case_id,
        jurisdiction=jurisdiction
    )
    return await nexus_service.list_nexus(db, current_officer, filters)

@router.get("/stats")
async def get_nexus_stats(db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(get_current_officer)):
    intel = await nexus_service.get_cross_case_intel(db, current_officer)
    return intel

@router.get("/{nexus_id}", response_model=NexusDetailResponse)
async def get_nexus_detail(nexus_id: str, db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(get_current_officer)):
    detail = await nexus_service.get_nexus_detail(db, nexus_id, current_officer)
    if not detail:
        raise HTTPException(status_code=404, detail="Nexus not found")
    return detail

@router.post("/detect")
async def detect_nexus(db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(require_clearance(3))):
    new_records = await nexus_service.detect_and_create(db, current_officer)
    return {"message": f"Detected and created {len(new_records)} new nexus records"}

@router.get("/{nexus_id}/timeline")
async def get_nexus_timeline(nexus_id: str, db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(get_current_officer)):
    detail = await nexus_service.get_nexus_detail(db, nexus_id, current_officer)
    if not detail:
        raise HTTPException(status_code=404, detail="Nexus not found")
    if detail.access_status in ["LIMITED", "RESTRICTED"]:
        raise HTTPException(status_code=403, detail="Not authorized to view timeline")
    return detail.timeline or []

@router.get("/{nexus_id}/graph")
async def get_nexus_graph(nexus_id: str, db: AsyncSession = Depends(get_db), current_officer: Officer = Depends(get_current_officer)):
    detail = await nexus_service.get_nexus_detail(db, nexus_id, current_officer)
    if not detail:
        raise HTTPException(status_code=404, detail="Nexus not found")
    if detail.access_status in ["LIMITED", "RESTRICTED"]:
        raise HTTPException(status_code=403, detail="Not authorized to view graph")
    
    # Placeholder graph data
    return {
        "nodes": [
            {"id": "node1", "label": "Case A"},
            {"id": "node2", "label": "Entity B"}
        ],
        "edges": [
            {"source": "node1", "target": "node2", "label": "mentions"}
        ]
    }
