from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime

class NexusSummary(BaseModel):
    id: str
    confidence: float
    connected_cases: List[str]
    relationship_type: str
    severity: str
    detected_at: datetime
    access_status: str

    class Config:
        from_attributes = True

class NexusDetailResponse(BaseModel):
    id: str
    confidence: float
    common_entity_id: Optional[str] = None
    connected_cases: List[str]
    relationship_type: Optional[str] = None
    detection_method: Optional[str] = None
    explanation: Optional[str] = None
    ai_reasoning: Optional[str] = None
    recommended_action: Optional[str] = None
    severity: str
    evidence_breakdown: Optional[Dict[str, Any]] = None
    entity_chain: Optional[List[str]] = None
    timeline: Optional[List[Dict[str, Any]]] = None
    next_steps: Optional[List[str]] = None
    jurisdictions: Optional[List[str]] = None
    detected_at: datetime
    last_updated: datetime
    flagged_by: Optional[str] = None
    access_grants: Optional[Dict[str, Any]] = None
    access_status: str

    class Config:
        from_attributes = True

class NexusCreate(BaseModel):
    confidence: float
    common_entity_id: str
    connected_cases: List[str]
    relationship_type: str
    detection_method: str
    explanation: str
    ai_reasoning: str
    recommended_action: str
    severity: str
    evidence_breakdown: Dict[str, Any]
    entity_chain: List[str]
    timeline: List[Dict[str, Any]]
    next_steps: List[str]
    jurisdictions: List[str]

class NexusRead(NexusDetailResponse):
    pass

class NexusFilterParams(BaseModel):
    severity: Optional[str] = None
    min_confidence: Optional[float] = None
    detection_method: Optional[str] = None
    case_id: Optional[str] = None
    jurisdiction: Optional[str] = None

class CrossCaseIntelResponse(BaseModel):
    total_nexus: int
    high_severity_count: int
    key_entities: List[str]
    active_jurisdictions: List[str]
