from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Boolean, Text, Float, Enum as SQLEnum
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum
from app.database import Base

class RoleEnum(str, enum.Enum):
    IO = "Investigating Officer"
    SO = "Station Officer"
    SUPERVISOR = "Department Supervisor"
    ADMIN = "System Administrator"

class FIRStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    PENDING_SI_APPROVAL = "PENDING_SI_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    INVESTIGATION_ACTIVE = "INVESTIGATION_ACTIVE"
    CLOSED = "CLOSED"

class CaseStatus(str, enum.Enum):
    DRAFT = "Draft"
    ACTIVE = "Active"
    UNDER_INVESTIGATION = "Under Investigation"
    PENDING_REVIEW = "Pending Review"
    CLOSED = "Closed"
    ARCHIVED = "Archived"

class EvidenceStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    ARCHIVED = "ARCHIVED"
    UNDER_REVIEW = "UNDER_REVIEW"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    officer_id = Column(String, unique=True, index=True, nullable=False)
    mobile_number = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(SQLEnum(RoleEnum), default=RoleEnum.IO)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    officer_profile = relationship("Officer", back_populates="user", uselist=False)

class PoliceStation(Base):
    __tablename__ = "police_stations"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    district = Column(String, nullable=False)
    state = Column(String, nullable=False)
    
    officers = relationship("Officer", back_populates="station")
    cases = relationship("Case", back_populates="station")

class Officer(Base):
    __tablename__ = "officers"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    station_id = Column(Integer, ForeignKey("police_stations.id"))
    name = Column(String, nullable=False)
    rank = Column(String)
    
    user = relationship("User", back_populates="officer_profile")
    station = relationship("PoliceStation", back_populates="officers")
    cases = relationship("Case", back_populates="investigating_officer")

class Case(Base):
    __tablename__ = "cases"
    id = Column(Integer, primary_key=True, index=True)
    case_id_display = Column(String, unique=True, index=True, nullable=False) # e.g. PRM-2026-0001
    fir_number = Column(String, index=True)
    station_id = Column(Integer, ForeignKey("police_stations.id"))
    district = Column(String)
    state = Column(String)
    date_of_registration = Column(DateTime)
    offence_sections = Column(String)
    status = Column(SQLEnum(CaseStatus), default=CaseStatus.DRAFT)
    
    # FIR Workflow Fields
    fir_status = Column(SQLEnum(FIRStatus), default=FIRStatus.PENDING_SI_APPROVAL)
    submitted_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    submitted_at = Column(DateTime, nullable=True)
    approved_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    rejected_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    rejected_at = Column(DateTime, nullable=True)
    rejection_reason = Column(Text, nullable=True)
    investigation_started_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    investigation_started_at = Column(DateTime, nullable=True)
    
    investigating_officer_id = Column(Integer, ForeignKey("officers.id"))
    complainant_info = Column(Text)
    incident_date = Column(DateTime)
    incident_location = Column(String)
    description = Column(Text)
    priority = Column(String, default="Medium")
    
    # Data Integrity
    integrity_hash = Column(String, nullable=True)
    integrity_status = Column(String, default="VERIFIED")
    last_verified_at = Column(DateTime, nullable=True)
    
    created_by_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_modified_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    station = relationship("PoliceStation", back_populates="cases")
    investigating_officer = relationship("Officer", back_populates="cases")
    
    # Relationships to data collection
    evidence = relationship("Evidence", back_populates="case")
    it_records = relationship("ITRecord", back_populates="case")
    cdr_records = relationship("CDRRecord", back_populates="case")
    financial_records = relationship("FinancialRecord", back_populates="case")
    cctv_records = relationship("CCTVRecord", back_populates="case")
    vehicles = relationship("VehicleRecord", back_populates="case")
    locations = relationship("LocationRecord", back_populates="case")
    statements = relationship("StatementRecord", back_populates="case")

class ITRecord(Base):
    __tablename__ = "it_records"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    record_type = Column(String) # IT-1 or IT-2
    date_logged = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    suspect_info = Column(Text)
    narrative = Column(Text)
    
    case = relationship("Case", back_populates="it_records")

class CDRRecord(Base):
    __tablename__ = "cdr_records"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    phone_number = Column(String, index=True)
    other_phone = Column(String)
    call_time = Column(DateTime)
    duration_seconds = Column(Integer)
    call_type = Column(String)
    cell_tower_id = Column(String)
    imei = Column(String)
    
    case = relationship("Case", back_populates="cdr_records")

class FinancialRecord(Base):
    __tablename__ = "financial_records"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    transaction_id = Column(String, index=True)
    date_time = Column(DateTime)
    sender = Column(String)
    receiver = Column(String)
    amount = Column(Float)
    transaction_type = Column(String)
    bank_name = Column(String)
    
    case = relationship("Case", back_populates="financial_records")

class CCTVRecord(Base):
    __tablename__ = "cctv_records"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    camera_id = Column(String)
    location = Column(String)
    capture_timestamp = Column(DateTime)
    description = Column(Text)
    evidence_ref_id = Column(Integer, ForeignKey("evidence.id"), nullable=True)
    
    case = relationship("Case", back_populates="cctv_records")

class VehicleRecord(Base):
    __tablename__ = "vehicles"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    registration_number = Column(String, index=True)
    vehicle_type = Column(String)
    make_model = Column(String)
    color = Column(String)
    source = Column(String)
    notes = Column(Text)
    
    case = relationship("Case", back_populates="vehicles")

class LocationRecord(Base):
    __tablename__ = "locations"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    location_name = Column(String)
    address = Column(String)
    latitude = Column(Float)
    longitude = Column(Float)
    description = Column(Text)
    
    case = relationship("Case", back_populates="locations")

class StatementRecord(Base):
    __tablename__ = "statements"
    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    person_reference = Column(String)
    statement_type = Column(String) # Witness, Complainant, etc.
    statement_text = Column(Text)
    recorded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    officer_id = Column(Integer, ForeignKey("officers.id"))
    
    case = relationship("Case", back_populates="statements")

class Evidence(Base):
    __tablename__ = "evidence"
    id = Column(Integer, primary_key=True, index=True)
    evidence_id_display = Column(String, unique=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    evidence_type = Column(String)
    file_name = Column(String)
    file_size = Column(Integer)
    mime_type = Column(String)
    description = Column(Text)
    collected_by_id = Column(Integer, ForeignKey("officers.id"))
    upload_timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    sha256_hash = Column(String, nullable=False)
    storage_reference = Column(String, nullable=False)
    status = Column(SQLEnum(EvidenceStatus), default=EvidenceStatus.ACTIVE)
    
    # Integrity Tracking
    integrity_status = Column(String, default="VERIFIED")
    last_verified_at = Column(DateTime, nullable=True)
    
    case = relationship("Case", back_populates="evidence")

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    officer_id = Column(String, nullable=True)
    department_id = Column(String, nullable=True)
    role = Column(String, nullable=True)
    case_id = Column(String, index=True, nullable=True)
    evidence_id = Column(String, index=True, nullable=True)
    record_id = Column(String, nullable=True)
    action = Column(String, index=True, nullable=False)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    result = Column(String, default="SUCCESS")
    ip_address = Column(String, nullable=True)
    user_agent = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    extra_metadata = Column(Text, nullable=True)
    
    # Tamper-evident chaining
    previous_hash = Column(String, nullable=False)
    current_hash = Column(String, nullable=False)

class OTPSession(Base):
    __tablename__ = "otp_sessions"
    id = Column(Integer, primary_key=True, index=True)
    officer_id = Column(String, index=True)
    otp_code = Column(String)
    expires_at = Column(DateTime)
    is_used = Column(Boolean, default=False)
    failed_attempts = Column(Integer, default=0, server_default="0", nullable=False)
