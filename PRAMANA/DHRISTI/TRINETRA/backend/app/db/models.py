from sqlalchemy import Column, Integer, String, Float, DateTime, JSON, ForeignKey, Boolean
from datetime import datetime, timezone
from db.session import Base

class Officer(Base):
    __tablename__ = "officers"
    id = Column(String, primary_key=True, index=True)
    name = Column(String, index=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    station_id = Column(String, index=True)
    clearance_level = Column(Integer)
    department = Column(String)
    authorized_case_ids = Column(JSON, default=list)

class Case(Base):
    __tablename__ = "cases"
    id = Column(String, primary_key=True, index=True)
    fir_number = Column(String, unique=True, index=True)
    title = Column(String)
    status = Column(String)
    sensitivity = Column(String)
    investigating_unit = Column(String)
    description = Column(String)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

class Entity(Base):
    __tablename__ = "entities"
    id = Column(String, primary_key=True, index=True)
    type = Column(String, index=True)
    label = Column(String)
    confidence = Column(Float)
    properties = Column(JSON, default=dict)
    station_id = Column(String, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

class Evidence(Base):
    __tablename__ = "evidence"
    id = Column(String, primary_key=True, index=True)
    case_id = Column(String, index=True)
    type = Column(String)
    source = Column(String)
    extracted_info = Column(String)
    integrity_hash = Column(String)
    confidence = Column(Float)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    station_id = Column(String, index=True)

class NexusRecord(Base):
    __tablename__ = "nexus_records"
    id = Column(String, primary_key=True, index=True)
    confidence = Column(Float)
    common_entity_id = Column(String)
    connected_cases = Column(JSON, default=list)
    relationship_type = Column(String)
    detection_method = Column(String)
    explanation = Column(String)
    ai_reasoning = Column(String)
    recommended_action = Column(String)
    severity = Column(String)
    evidence_breakdown = Column(JSON, default=dict)
    entity_chain = Column(JSON, default=list)
    timeline = Column(JSON, default=list)
    next_steps = Column(JSON, default=list)
    jurisdictions = Column(JSON, default=list)
    detected_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_updated = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    flagged_by = Column(String)
    access_grants = Column(JSON, default=dict)

class AuditEntry(Base):
    __tablename__ = "audit_entries"
    id = Column(String, primary_key=True, index=True)
    sequence_num = Column(Integer, index=True)
    prev_hash = Column(String)
    current_hash = Column(String)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    officer_id = Column(String, index=True)
    action = Column(String)
    resource_id = Column(String)
    resource_type = Column(String)
    decision = Column(String)
    ip_address = Column(String)
    station_id = Column(String, index=True)

class AccessRequest(Base):
    __tablename__ = "access_requests"
    id = Column(String, primary_key=True, index=True)
    requested_case_id = Column(String, index=True)
    requesting_officer_id = Column(String, index=True)
    reason = Column(String)
    status = Column(String)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    department = Column(String)
    decision_timestamp = Column(DateTime, nullable=True)
    approver_id = Column(String, nullable=True)
