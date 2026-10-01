import hashlib
import json
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.domain import AuditLog, Case, Evidence, ITRecord, CDRRecord, FinancialRecord, CCTVRecord, VehicleRecord, LocationRecord, StatementRecord

class IntegrityService:
    @staticmethod
    def calculate_file_sha256(file_bytes: bytes) -> str:
        """Calculate SHA-256 hash for raw file bytes."""
        sha256 = hashlib.sha256()
        sha256.update(file_bytes)
        return sha256.hexdigest()

    @staticmethod
    def generate_case_canonical_dict(case: Case) -> dict:
        """Create a deterministic dictionary representation of protected case record data."""
        return {
            "case_id_display": case.case_id_display or "",
            "fir_number": case.fir_number or "",
            "station_id": case.station_id,
            "district": case.district or "",
            "state": case.state or "",
            "date_of_registration": case.date_of_registration.isoformat() if case.date_of_registration else "",
            "offence_sections": case.offence_sections or "",
            "complainant_info": case.complainant_info or "",
            "incident_date": case.incident_date.isoformat() if case.incident_date else "",
            "incident_location": case.incident_location or "",
            "description": case.description or "",
            "priority": case.priority or "Medium",
            "created_by_id": case.created_by_id,
            "fir_status": case.fir_status.value if (hasattr(case.fir_status, 'value')) else str(case.fir_status or "")
        }

    @classmethod
    def generate_case_hash(cls, case: Case) -> str:
        """Generate deterministic SHA-256 hash for case canonical representation."""
        canonical_dict = cls.generate_case_canonical_dict(case)
        canonical_json = json.dumps(canonical_dict, sort_keys=True)
        return hashlib.sha256(canonical_json.encode('utf-8')).hexdigest()

    @classmethod
    def verify_case_integrity(cls, case: Case) -> tuple[bool, str, str]:
        """
        Calculates current hash and compares against stored integrity_hash.
        Returns: (is_valid, stored_hash, current_hash)
        """
        current_hash = cls.generate_case_hash(case)
        stored_hash = case.integrity_hash
        if not stored_hash:
            # If no hash was set yet, current hash is expected
            return True, current_hash, current_hash
        return (stored_hash == current_hash), stored_hash, current_hash

    @staticmethod
    def verify_file_integrity(stored_hash: str, file_bytes: bytes) -> tuple[bool, str]:
        """Calculates file SHA-256 hash and compares with stored hash."""
        calculated_hash = IntegrityService.calculate_file_sha256(file_bytes)
        return (stored_hash == calculated_hash), calculated_hash

integrity_service = IntegrityService()
