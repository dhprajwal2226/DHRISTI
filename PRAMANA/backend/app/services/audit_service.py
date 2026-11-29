import hashlib
import json
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
from fastapi import Request
from app.models.domain import AuditLog, User

class AuditService:
    @staticmethod
    def record_event(
        db: Session,
        action: str,
        user: Optional[User] = None,
        officer_id: Optional[str] = None,
        department_id: Optional[str] = None,
        role: Optional[str] = None,
        case_id: Optional[str] = None,
        evidence_id: Optional[str] = None,
        record_id: Optional[str] = None,
        result: str = "SUCCESS",
        description: Optional[str] = None,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
        extra_metadata: Optional[Dict[str, Any]] = None
    ) -> AuditLog:
        """
        Creates a persistent audit log record and links it cryptographically to the previous audit log.
        """
        # SQLite only: take the database writer lock BEFORE reading the audit head, so two
        # concurrent writers cannot read the same head and fork the hash chain.
        # We must look at the physical sqlite3 connection's in_transaction flag, not
        # Session.in_transaction(): in Python's legacy sqlite3 mode a SELECT does not open a
        # physical transaction, but the first INSERT/UPDATE/DELETE does (and takes the writer
        # lock). If a transaction is already open, the lock is already held and issuing
        # BEGIN IMMEDIATE again would fail, so we skip it.
        # The lock is deliberately NOT released here: it is held until the caller commits or
        # rolls back, which keeps business changes and their audit row atomic.
        # NOTE: PostgreSQL concurrency protection is NOT implemented or verified here.
        if db.get_bind().dialect.name == "sqlite":
            conn = db.connection()
            if not conn.connection.dbapi_connection.in_transaction:
                conn.exec_driver_sql("BEGIN IMMEDIATE")

        # Retrieve the last audit event to get previous_hash
        last_log = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
        prev_hash = last_log.current_hash if last_log else "0000000000000000000000000000000000000000000000000000000000000000"

        # Determine user info if user object provided
        eff_user_id = user.id if user else None
        eff_officer_id = officer_id or (user.officer_id if user else "SYSTEM")
        eff_role = role or (user.role.value if (user and hasattr(user.role, 'value')) else str(user.role) if user else "SYSTEM")
        eff_department_id = department_id or "CENTRAL_CELL"

        timestamp_obj = datetime.now(timezone.utc)
        timestamp_str = timestamp_obj.strftime("%Y-%m-%dT%H:%M:%S")

        metadata_json = json.dumps(extra_metadata, sort_keys=True) if extra_metadata else ""

        # Construct hash payload: SHA256(event_data + previous_hash)
        payload = f"{action}|{eff_officer_id}|{case_id or ''}|{evidence_id or ''}|{record_id or ''}|{result}|{timestamp_str}|{metadata_json}|{prev_hash}"
        current_hash = hashlib.sha256(payload.encode('utf-8')).hexdigest()

        log = AuditLog(
            user_id=eff_user_id,
            officer_id=eff_officer_id,
            department_id=eff_department_id,
            role=eff_role,
            action=action,
            case_id=case_id,
            evidence_id=evidence_id,
            record_id=record_id,
            timestamp=timestamp_obj,
            result=result,
            ip_address=ip_address,
            user_agent=user_agent,
            description=description,
            extra_metadata=metadata_json,
            previous_hash=prev_hash,
            current_hash=current_hash
        )

        db.add(log)
        db.flush()
        return log

    @staticmethod
    def verify_audit_chain(db: Session) -> Dict[str, Any]:
        """
        Verifies the cryptographic hash chain of all audit logs in chronological order.
        Returns detailed status of verification.
        """
        logs = db.query(AuditLog).order_by(AuditLog.id.asc()).all()
        if not logs:
            return {
                "valid": True,
                "total_events": 0,
                "verified_events": 0,
                "message": "No audit logs present"
            }

        expected_prev_hash = "0000000000000000000000000000000000000000000000000000000000000000"
        verified_count = 0

        for index, log in enumerate(logs):
            # 1. Check previous_hash link
            if log.previous_hash != expected_prev_hash:
                return {
                    "valid": False,
                    "tampered": True,
                    "failed_event_id": log.id,
                    "action": log.action,
                    "message": f"Audit chain link broken at event #{log.id} ({log.action}). Expected prev_hash {expected_prev_hash[:12]}..., got {log.previous_hash[:12]}..."
                }

            # 2. Recalculate event hash using consistent timestamp formatting
            ts_str = log.timestamp.strftime("%Y-%m-%dT%H:%M:%S") if log.timestamp else ""
            meta_str = log.extra_metadata or ""
            payload = f"{log.action}|{log.officer_id or ''}|{log.case_id or ''}|{log.evidence_id or ''}|{log.record_id or ''}|{log.result or ''}|{ts_str}|{meta_str}|{log.previous_hash}"
            recalculated_hash = hashlib.sha256(payload.encode('utf-8')).hexdigest()

            if recalculated_hash != log.current_hash:
                return {
                    "valid": False,
                    "tampered": True,
                    "failed_event_id": log.id,
                    "action": log.action,
                    "message": f"Audit log payload tampered at event #{log.id} ({log.action}). Recalculated hash does not match stored hash."
                }

            expected_prev_hash = log.current_hash
            verified_count += 1

        return {
            "valid": True,
            "total_events": len(logs),
            "verified_events": verified_count,
            "message": "Audit chain integrity verified successfully"
        }

audit_service = AuditService()
