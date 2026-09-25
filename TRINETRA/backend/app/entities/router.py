from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from db.session import get_db
from db.models import Entity
from auth.dependencies import get_current_officer
from pydantic import BaseModel
from typing import List, Dict, Any

router = APIRouter(prefix="/entities", tags=["entities"])

class EntityResponse(BaseModel):
    id: str
    type: str
    label: str
    confidence: float
    properties: Dict[str, Any]
    station_id: str

    class Config:
        from_attributes = True

@router.get("", response_model=List[EntityResponse])
async def list_entities(db: AsyncSession = Depends(get_db), current_officer = Depends(get_current_officer)):
    result = await db.execute(select(Entity))
    entities = result.scalars().all()
    
    response = []
    for ent in entities:
        if current_officer.clearance_level < 4 and ent.station_id != current_officer.station_id:
            # Mask cross-station entities
            response.append(EntityResponse(
                id=ent.id,
                type=ent.type,
                label="REDACTED",
                confidence=ent.confidence,
                properties={},
                station_id=ent.station_id
            ))
        else:
            response.append(ent)
            
    return response

@router.get("/{entity_id}/neighbors")
async def get_entity_neighbors(entity_id: str, db: AsyncSession = Depends(get_db), current_officer = Depends(get_current_officer)):
    # Placeholder for graph neighbors
    return {"neighbors": []}
