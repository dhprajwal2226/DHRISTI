import hashlib
import json
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from db.models import AuditEntry
from typing import Optional

class CryptoAuditLedger:
    def compute_hash(self, prev_hash: str, timestamp: str, officer_id: str, action: str, resource_id: str) -> str:
        data = f"{prev_hash}|{timestamp}|{officer_id}|{action}|{resource_id}"
        return hashlib.sha256(data.encode('utf-8')).hexdigest()

    async def append_entry(self, db_session: AsyncSession, officer_id: str, action: str, resource_id: str, resource_type: str, decision: str, ip_address: str, station_id: str) -> AuditEntry:
        # Get last entry
        result = await db_session.execute(select(AuditEntry).order_by(AuditEntry.sequence_num.desc()).limit(1))
        last_entry = result.scalar_one_or_none()
        
        sequence_num = 1 if last_entry is None else last_entry.sequence_num + 1
        prev_hash = "GENESIS" if last_entry is None else last_entry.current_hash
        timestamp_dt = datetime.now(timezone.utc)
        timestamp_str = timestamp_dt.isoformat()
        
        current_hash = self.compute_hash(prev_hash, timestamp_str, officer_id, action, resource_id)
        
        entry = AuditEntry(
            id=f"AUD-{sequence_num}",
            sequence_num=sequence_num,
            prev_hash=prev_hash,
            current_hash=current_hash,
            timestamp=timestamp_dt,
            officer_id=officer_id,
            action=action,
            resource_id=resource_id,
            resource_type=resource_type,
            decision=decision,
            ip_address=ip_address,
            station_id=station_id
        )
        db_session.add(entry)
        await db_session.flush()
        return entry

    async def verify_chain(self, db_session: AsyncSession) -> dict:
        result = await db_session.execute(select(AuditEntry).order_by(AuditEntry.sequence_num.asc()))
        entries = result.scalars().all()
        
        if not entries:
            return {"valid": True, "broken_at": None, "total_entries": 0}
            
        for i, entry in enumerate(entries):
            if i == 0:
                expected_prev = "GENESIS"
            else:
                expected_prev = entries[i-1].current_hash
                
            if entry.prev_hash != expected_prev:
                return {"valid": False, "broken_at": entry.sequence_num, "total_entries": len(entries)}
                
            computed_current = self.compute_hash(entry.prev_hash, entry.timestamp.isoformat(), entry.officer_id, entry.action, entry.resource_id)
            if entry.current_hash != computed_current:
                return {"valid": False, "broken_at": entry.sequence_num, "total_entries": len(entries)}
                
        return {"valid": True, "broken_at": None, "total_entries": len(entries)}

    async def get_recent(self, db_session: AsyncSession, limit: int = 50) -> list[AuditEntry]:
        result = await db_session.execute(select(AuditEntry).order_by(AuditEntry.sequence_num.desc()).limit(limit))
        return list(result.scalars().all())
