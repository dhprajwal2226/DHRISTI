from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from db.models import NexusRecord, Officer, Entity, Evidence, Case
from nexus.schemas import NexusSummary, NexusDetailResponse, NexusFilterParams, CrossCaseIntelResponse
from graph.engine import NexusGraphEngine

class NexusService:
    def __init__(self):
        self.graph_engine = NexusGraphEngine()

    def apply_abac_mask(self, nexus: NexusRecord, officer: Officer) -> NexusDetailResponse:
        # Check authorization
        authorized = False
        if officer.clearance_level >= 4:
            authorized = True
        else:
            for case_id in nexus.connected_cases:
                if case_id in officer.authorized_case_ids:
                    authorized = True
                    break

        # Check limited (station match)
        limited = False
        if not authorized:
            for jurisdiction in nexus.jurisdictions:
                if jurisdiction == officer.station_id:
                    limited = True
                    break

        if authorized:
            # Full view
            return NexusDetailResponse(
                id=nexus.id,
                confidence=nexus.confidence,
                common_entity_id=nexus.common_entity_id,
                connected_cases=nexus.connected_cases,
                relationship_type=nexus.relationship_type,
                detection_method=nexus.detection_method,
                explanation=nexus.explanation,
                ai_reasoning=nexus.ai_reasoning,
                recommended_action=nexus.recommended_action,
                severity=nexus.severity,
                evidence_breakdown=nexus.evidence_breakdown,
                entity_chain=nexus.entity_chain,
                timeline=nexus.timeline,
                next_steps=nexus.next_steps,
                jurisdictions=nexus.jurisdictions,
                detected_at=nexus.detected_at,
                last_updated=nexus.last_updated,
                flagged_by=nexus.flagged_by,
                access_grants=nexus.access_grants,
                access_status="AUTHORIZED"
            )
        elif limited:
            # Limited view
            return NexusDetailResponse(
                id=nexus.id,
                confidence=nexus.confidence,
                common_entity_id="REDACTED",
                connected_cases=nexus.connected_cases,
                relationship_type=nexus.relationship_type,
                detection_method=nexus.detection_method,
                explanation=nexus.explanation,
                ai_reasoning="REDACTED",
                recommended_action="REDACTED",
                severity=nexus.severity,
                evidence_breakdown={},
                entity_chain=[],
                timeline=[],
                next_steps=[],
                jurisdictions=nexus.jurisdictions,
                detected_at=nexus.detected_at,
                last_updated=nexus.last_updated,
                flagged_by=nexus.flagged_by,
                access_grants=nexus.access_grants,
                access_status="LIMITED"
            )
        else:
            # Restricted view
            return NexusDetailResponse(
                id=nexus.id,
                confidence=nexus.confidence,
                common_entity_id="REDACTED",
                connected_cases=[],
                relationship_type="REDACTED",
                detection_method="REDACTED",
                explanation="Redacted Summary",
                ai_reasoning="REDACTED",
                recommended_action="REDACTED",
                severity=nexus.severity,
                evidence_breakdown={},
                entity_chain=[],
                timeline=[],
                next_steps=[],
                jurisdictions=[],
                detected_at=nexus.detected_at,
                last_updated=nexus.last_updated,
                flagged_by="REDACTED",
                access_grants=nexus.access_grants,
                access_status="RESTRICTED"
            )

    async def list_nexus(self, db: AsyncSession, officer: Officer, filters: NexusFilterParams) -> list[NexusSummary]:
        query = select(NexusRecord)
        if filters.severity:
            query = query.where(NexusRecord.severity == filters.severity)
        if filters.min_confidence is not None:
            query = query.where(NexusRecord.confidence >= filters.min_confidence)
        
        result = await db.execute(query)
        records = result.scalars().all()

        summaries = []
        for record in records:
            if filters.case_id and filters.case_id not in record.connected_cases:
                continue
            if filters.jurisdiction and filters.jurisdiction not in record.jurisdictions:
                continue
            
            detail = self.apply_abac_mask(record, officer)
            if detail.access_status == "RESTRICTED" and not filters.severity:
                # Optionally hide completely if restricted and no specific search, but we show for now
                pass
                
            summaries.append(NexusSummary(
                id=detail.id,
                confidence=detail.confidence,
                connected_cases=detail.connected_cases,
                relationship_type=detail.relationship_type or "REDACTED",
                severity=detail.severity,
                detected_at=detail.detected_at,
                access_status=detail.access_status
            ))
        return summaries

    async def get_nexus_detail(self, db: AsyncSession, nexus_id: str, officer: Officer) -> NexusDetailResponse:
        result = await db.execute(select(NexusRecord).where(NexusRecord.id == nexus_id))
        record = result.scalar_one_or_none()
        if not record:
            return None
        return self.apply_abac_mask(record, officer)

    async def detect_and_create(self, db: AsyncSession, officer: Officer) -> list[NexusRecord]:
        entities = (await db.execute(select(Entity))).scalars().all()
        evidence = (await db.execute(select(Evidence))).scalars().all()
        cases = (await db.execute(select(Case))).scalars().all()
        
        candidates = self.graph_engine.detect_nexus_candidates(entities, evidence, cases)
        
        new_records = []
        for i, cand in enumerate(candidates):
            new_record = NexusRecord(
                id=f"NEX-NEW-{i}",
                confidence=cand.confidence,
                common_entity_id=cand.common_entity_id,
                connected_cases=cand.cases,
                relationship_type=cand.relationship_type,
                detection_method="GRAPH_TRAVERSAL",
                explanation=f"Auto-detected link via {cand.common_entity_id}",
                ai_reasoning="Graph intersection found.",
                recommended_action="Investigate link.",
                severity="HIGH" if cand.confidence > 0.9 else "MEDIUM",
                evidence_breakdown={},
                entity_chain=[cand.common_entity_id],
                timeline=[],
                next_steps=[],
                jurisdictions=["STN-A"], # Simplified
                flagged_by="SYSTEM"
            )
            db.add(new_record)
            new_records.append(new_record)
            
        if new_records:
            await db.commit()
            
        return new_records

    async def get_cross_case_intel(self, db: AsyncSession, officer: Officer) -> CrossCaseIntelResponse:
        records = (await db.execute(select(NexusRecord))).scalars().all()
        high_sev = sum(1 for r in records if r.severity in ["HIGH", "CRITICAL"])
        jurisdictions = set()
        entities = set()
        for r in records:
            detail = self.apply_abac_mask(r, officer)
            if detail.access_status != "RESTRICTED":
                for j in (detail.jurisdictions or []):
                    jurisdictions.add(j)
                if detail.common_entity_id and detail.common_entity_id != "REDACTED":
                    entities.add(detail.common_entity_id)
                    
        return CrossCaseIntelResponse(
            total_nexus=len(records),
            high_severity_count=high_sev,
            key_entities=list(entities)[:5],
            active_jurisdictions=list(jurisdictions)
        )

nexus_service = NexusService()
