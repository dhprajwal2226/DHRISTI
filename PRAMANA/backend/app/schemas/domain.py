from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime
from app.models.domain import RoleEnum, CaseStatus, EvidenceStatus

class UserBase(BaseModel):
    officer_id: str
    mobile_number: str
    role: RoleEnum

class UserOut(UserBase):
    id: int
    is_active: bool
    created_at: datetime
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    officer_id: Optional[str] = None

class LoginRequest(BaseModel):
    officer_id: str
    mobile_number: str
    password: str

class OTPVerifyRequest(BaseModel):
    officer_id: str
    otp_code: str

from app.models.domain import RoleEnum, CaseStatus, EvidenceStatus, FIRStatus

# Case / FIR Schemas
class CaseCreate(BaseModel):
    fir_number: Optional[str] = None
    station_id: Optional[int] = 1
    district: Optional[str] = None
    state: Optional[str] = None
    date_of_registration: Optional[datetime] = None
    offence_sections: Optional[str] = None
    complainant_info: Optional[str] = None
    incident_date: Optional[datetime] = None
    incident_location: Optional[str] = None
    description: Optional[str] = None
    priority: str = "Medium"

def _strip_required(v):
    if not isinstance(v, str):
        raise ValueError("must be text")
    v = v.strip()
    if not v:
        raise ValueError("must not be blank")
    return v


class FIRCreate(CaseCreate):
    """Body for filing an FIR: fir_number, district and state are mandatory."""
    fir_number: str
    district: str
    state: str

    @field_validator("fir_number", "district", "state")
    @classmethod
    def _required_text(cls, v):
        return _strip_required(v)


class CaseUpdate(BaseModel):
    """Partial update of a rejected FIR. Omitted fields are left unchanged.
    station_id is deliberately absent; unknown keys are ignored."""
    fir_number: str = None
    district: str = None
    state: str = None
    priority: str = None
    date_of_registration: Optional[datetime] = None
    offence_sections: Optional[str] = None
    complainant_info: Optional[str] = None
    incident_date: Optional[datetime] = None
    incident_location: Optional[str] = None
    description: Optional[str] = None

    @field_validator("fir_number", "district", "state", "priority", mode="before")
    @classmethod
    def _non_null_text(cls, v):
        return _strip_required(v)


class FIRRejectRequest(BaseModel):
    rejection_reason: Optional[str] = "FIR returned / rejected by Station Officer"

class CaseOut(CaseCreate):
    id: int
    case_id_display: str
    status: CaseStatus
    fir_status: Optional[FIRStatus] = FIRStatus.PENDING_SI_APPROVAL
    submitted_by_id: Optional[int] = None
    submitted_at: Optional[datetime] = None
    approved_by_id: Optional[int] = None
    approved_at: Optional[datetime] = None
    rejected_by_id: Optional[int] = None
    rejected_at: Optional[datetime] = None
    rejection_reason: Optional[str] = None
    investigation_started_by_id: Optional[int] = None
    investigation_started_at: Optional[datetime] = None
    investigating_officer_id: Optional[int] = None
    created_by_id: int
    created_at: datetime
    last_modified_at: datetime
    integrity_hash: Optional[str] = None
    integrity_status: Optional[str] = "VERIFIED"
    last_verified_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True

class ITRecordCreate(BaseModel):
    record_type: str
    suspect_info: Optional[str] = None
    narrative: Optional[str] = None

class CDRRecordCreate(BaseModel):
    phone_number: str
    other_phone: Optional[str] = None
    call_time: datetime
    duration_seconds: Optional[int] = None
    call_type: Optional[str] = None
    cell_tower_id: Optional[str] = None
    imei: Optional[str] = None

class FinancialRecordCreate(BaseModel):
    transaction_id: str
    date_time: datetime
    sender: Optional[str] = None
    receiver: Optional[str] = None
    amount: float
    transaction_type: str
    bank_name: Optional[str] = None

class CCTVRecordCreate(BaseModel):
    camera_id: Optional[str] = None
    location: Optional[str] = None
    capture_timestamp: datetime
    description: Optional[str] = None
    evidence_ref_id: Optional[int] = None

class VehicleRecordCreate(BaseModel):
    registration_number: str
    vehicle_type: Optional[str] = None
    make_model: Optional[str] = None
    color: Optional[str] = None
    source: Optional[str] = None
    notes: Optional[str] = None

class LocationRecordCreate(BaseModel):
    location_name: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    description: Optional[str] = None

class StatementRecordCreate(BaseModel):
    person_reference: str
    statement_type: str
    statement_text: str


class EvidenceCreateBase(BaseModel):
    evidence_type: str
    description: Optional[str] = None

class EvidenceOut(BaseModel):
    id: int
    evidence_id_display: str
    case_id: int
    evidence_type: str
    file_name: str
    file_size: int
    mime_type: str
    description: Optional[str] = None
    collected_by_id: Optional[int] = None
    upload_timestamp: datetime
    sha256_hash: str
    status: EvidenceStatus
    integrity_status: Optional[str] = "VERIFIED"
    last_verified_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True

class AuditLogOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    officer_id: Optional[str] = None
    department_id: Optional[str] = None
    role: Optional[str] = None
    case_id: Optional[str] = None
    evidence_id: Optional[str] = None
    record_id: Optional[str] = None
    action: str
    timestamp: datetime
    result: Optional[str] = "SUCCESS"
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    description: Optional[str] = None
    extra_metadata: Optional[str] = None
    previous_hash: str
    current_hash: str

    class Config:
        from_attributes = True
