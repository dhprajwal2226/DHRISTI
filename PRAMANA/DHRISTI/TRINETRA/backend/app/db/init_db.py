import asyncio
from datetime import datetime, timezone
import uuid
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from db.session import engine, Base, AsyncSessionLocal
from db.models import Officer, Case, Entity, Evidence, NexusRecord, AuditEntry, AccessRequest
from core.security import get_password_hash
from audit.ledger import CryptoAuditLedger

async def create_tables():
    async with engine.begin() as conn:
        # create_all is safe to call repeatedly — it's a no-op if tables exist
        await conn.run_sync(Base.metadata.create_all)
    
    async with AsyncSessionLocal() as session:
        # Check if already seeded — skip if Officer rows exist
        result = await session.execute(select(Officer).limit(1))
        if result.scalar_one_or_none():
            return
        
        # Seed 3 Officers
        o1 = Officer(id="OFC-101", name="Inspector Sharma", email="sharma@police.in", hashed_password=get_password_hash("pass123"), station_id="STN-A", clearance_level=3, department="Cyber Cell", authorized_case_ids=["CASE-001", "CASE-002"])
        o2 = Officer(id="OFC-102", name="SI Verma", email="verma@police.in", hashed_password=get_password_hash("pass123"), station_id="STN-B", clearance_level=2, department="Narcotics", authorized_case_ids=["CASE-003"])
        o3 = Officer(id="OFC-103", name="SP Rajan", email="rajan@police.in", hashed_password=get_password_hash("pass123"), station_id="HQ", clearance_level=5, department="HQ Intel", authorized_case_ids=["CASE-001", "CASE-002", "CASE-003"])
        session.add_all([o1, o2, o3])

        # Seed 3 Cases
        c1 = Case(id="CASE-001", fir_number="FIR-2024-001", title="Downtown Cyber Fraud", status="Open", sensitivity="High", investigating_unit="Cyber Cell", description="Large scale phishing.")
        c2 = Case(id="CASE-002", fir_number="FIR-2024-045", title="South Side Narcotics", status="Under Investigation", sensitivity="Critical", investigating_unit="Narcotics", description="Drug ring.")
        c3 = Case(id="CASE-003", fir_number="FIR-2024-099", title="Money Laundering Shells", status="Open", sensitivity="Medium", investigating_unit="EOW", description="Suspicious transactions.")
        session.add_all([c1, c2, c3])

        # Seed 6 Entities
        e1 = Entity(id="ENT-001", type="PHONE", label="+91 9876543210", confidence=0.95, properties={"carrier": "Jio"}, station_id="STN-A")
        e2 = Entity(id="ENT-002", type="BANK_ACCOUNT", label="HDFC-00192837465", confidence=0.99, properties={"ifsc": "HDFC0000001"}, station_id="STN-B")
        e3 = Entity(id="ENT-003", type="PERSON", label="Rahul Kumar", confidence=0.88, properties={"alias": "RK"}, station_id="STN-A")
        e4 = Entity(id="ENT-004", type="VEHICLE", label="MH-01-AB-1234", confidence=0.92, properties={"color": "black"}, station_id="STN-B")
        e5 = Entity(id="ENT-005", type="PHONE", label="+91 9876543210", confidence=0.85, properties={"carrier": "Jio"}, station_id="STN-C") # Fuzzy match
        e6 = Entity(id="ENT-006", type="LOCATION", label="Mumbai Central", confidence=0.9, properties={"type": "station"}, station_id="STN-A")
        session.add_all([e1, e2, e3, e4, e5, e6])

        # Seed 3 Evidence
        ev1 = Evidence(id="EVD-001", case_id="CASE-001", type="CDR", source="Telecom", extracted_info="Call to +91 9876543210", integrity_hash="hash1", confidence=0.95, station_id="STN-A")
        ev2 = Evidence(id="EVD-002", case_id="CASE-002", type="FINANCIAL", source="Bank", extracted_info="Transfer from HDFC-00192837465", integrity_hash="hash2", confidence=0.99, station_id="STN-B")
        ev3 = Evidence(id="EVD-003", case_id="CASE-003", type="STATEMENT", source="Witness", extracted_info="Saw MH-01-AB-1234", integrity_hash="hash3", confidence=0.85, station_id="STN-A")
        session.add_all([ev1, ev2, ev3])

        # Seed 3 NexusRecords
        n1 = NexusRecord(id="NEX-001", confidence=0.94, common_entity_id="ENT-001", connected_cases=["CASE-001", "CASE-003"], relationship_type="SHARED_PHONE", detection_method="GRAPH_TRAVERSAL", explanation="Same phone number used across cyber fraud and money laundering cases.", ai_reasoning="High confidence due to exact match on phone number in CDR logs.", recommended_action="Initiate joint investigation.", severity="HIGH", evidence_breakdown={"EVD-001": 0.95}, entity_chain=["ENT-001", "ENT-003"], timeline=[{"date": "2024-01-01", "event": "Call made"}], next_steps=["Monitor number"], jurisdictions=["STN-A", "STN-B"], flagged_by="SYSTEM")
        n2 = NexusRecord(id="NEX-002", confidence=0.88, common_entity_id="ENT-002", connected_cases=["CASE-002", "CASE-003"], relationship_type="SHARED_BANK", detection_method="FUZZY_MATCH", explanation="Same bank account involved in narcotics and laundering.", ai_reasoning="Direct transaction links found.", recommended_action="Freeze account.", severity="CRITICAL", evidence_breakdown={"EVD-002": 0.99}, entity_chain=["ENT-002"], timeline=[{"date": "2024-02-01", "event": "Transfer"}], next_steps=["Issue notice to bank"], jurisdictions=["STN-B"], flagged_by="SYSTEM")
        n3 = NexusRecord(id="NEX-003", confidence=0.75, common_entity_id="ENT-004", connected_cases=["CASE-001", "CASE-002"], relationship_type="SHARED_VEHICLE", detection_method="GRAPH_TRAVERSAL", explanation="Vehicle seen at both crime scenes.", ai_reasoning="Witness reports match.", recommended_action="Track vehicle.", severity="MEDIUM", evidence_breakdown={"EVD-003": 0.85}, entity_chain=["ENT-004"], timeline=[], next_steps=["Alert traffic police"], jurisdictions=["STN-A", "STN-B"], flagged_by="SYSTEM")
        session.add_all([n1, n2, n3])

        # Seed AuditEntries using Ledger
        ledger = CryptoAuditLedger()
        await ledger.append_entry(session, "SYSTEM", "DB_INIT", "ALL", "SYSTEM", "GRANTED", "127.0.0.1", "HQ")
        await ledger.append_entry(session, "OFC-101", "LOGIN", "OFC-101", "USER", "GRANTED", "192.168.1.10", "STN-A")
        await ledger.append_entry(session, "OFC-102", "VIEW_CASE", "CASE-002", "CASE", "GRANTED", "192.168.1.11", "STN-B")
        
        # Seed Access Requests
        ar1 = AccessRequest(id="AR-001", requested_case_id="CASE-003", requesting_officer_id="OFC-101", reason="Need to check cross-links.", status="PENDING", department="Cyber Cell")
        ar2 = AccessRequest(id="AR-002", requested_case_id="CASE-001", requesting_officer_id="OFC-102", reason="Suspect linked to my case.", status="APPROVED", department="Narcotics", decision_timestamp=datetime.now(timezone.utc), approver_id="OFC-103")
        session.add_all([ar1, ar2])

        await session.commit()
