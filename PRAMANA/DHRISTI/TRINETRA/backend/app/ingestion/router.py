from fastapi import APIRouter, Depends, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from db.session import get_db
from db.models import Entity, Evidence
from auth.dependencies import get_current_officer
from ingestion.extractor import EntityExtractor
import uuid

router = APIRouter(prefix="/ingest", tags=["ingestion"])
extractor = EntityExtractor()

@router.post("/text")
async def ingest_text(
    text: str = Form(...),
    case_id: str = Form(...),
    db: AsyncSession = Depends(get_db), 
    current_officer = Depends(get_current_officer)
):
    extracted = extractor.extract_from_text(text)
    
    saved_entities = []
    for ext in extracted:
        ent_id = f"ENT-{uuid.uuid4().hex[:8]}"
        ent = Entity(
            id=ent_id,
            type=ext.type,
            label=ext.label,
            confidence=ext.confidence,
            station_id=current_officer.station_id
        )
        db.add(ent)
        saved_entities.append(ent)
        
    ev_id = f"EVD-{uuid.uuid4().hex[:8]}"
    evidence = Evidence(
        id=ev_id,
        case_id=case_id,
        type="STATEMENT",
        source="Text Upload",
        extracted_info=text[:100],
        integrity_hash="hash",
        confidence=0.9,
        station_id=current_officer.station_id
    )
    db.add(evidence)
    
    await db.commit()
    
    return {"message": "Extracted and ingested", "entities": [{"label": e.label, "type": e.type} for e in saved_entities]}

@router.post("/cdr")
async def ingest_cdr(
    file: UploadFile = File(...),
    case_id: str = Form(...),
    db: AsyncSession = Depends(get_db),
    current_officer = Depends(get_current_officer)
):
    content = await file.read()
    records = extractor.parse_cdr_csv(content.decode("utf-8"))
    
    # Normally we would create evidence and entities based on these records
    # For now, just logging evidence
    ev_id = f"EVD-{uuid.uuid4().hex[:8]}"
    evidence = Evidence(
        id=ev_id,
        case_id=case_id,
        type="CDR",
        source=file.filename,
        extracted_info=f"{len(records)} records parsed",
        integrity_hash="hash",
        confidence=0.95,
        station_id=current_officer.station_id
    )
    db.add(evidence)
    await db.commit()
    return {"message": f"Parsed {len(records)} CDR records", "records": records}

@router.post("/financial")
async def ingest_financial(
    file: UploadFile = File(...),
    case_id: str = Form(...),
    db: AsyncSession = Depends(get_db),
    current_officer = Depends(get_current_officer)
):
    content = await file.read()
    records = extractor.parse_financial_csv(content.decode("utf-8"))
    
    ev_id = f"EVD-{uuid.uuid4().hex[:8]}"
    evidence = Evidence(
        id=ev_id,
        case_id=case_id,
        type="FINANCIAL",
        source=file.filename,
        extracted_info=f"{len(records)} records parsed",
        integrity_hash="hash",
        confidence=0.95,
        station_id=current_officer.station_id
    )
    db.add(evidence)
    await db.commit()
    return {"message": f"Parsed {len(records)} financial records", "records": records}
