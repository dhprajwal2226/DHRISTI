import abc
from sqlalchemy.orm import Session
from app.services.audit_service import audit_service

class LedgerInterface(abc.ABC):
    """
    Abstract Interface for a Tamper-Evident Ledger.
    Can be implemented using Hyperledger Fabric or a local DB hash chain.
    """
    @abc.abstractmethod
    def record_event(self, db: Session, officer_id: str, action: str, case_id: str, desc: str, record_id: str = None) -> str:
        pass

class LocalHashChainLedger(LedgerInterface):
    """
    MVP Implementation using an append-only SHA-256 hash chain in PostgreSQL.
    "Hyperledger Fabric Ready" - just swap this class out in production.
    """
    def record_event(self, db: Session, officer_id: str, action: str, case_id: str, desc: str, record_id: str = None) -> str:
        log = audit_service.record_event(
            db=db,
            action=action,
            officer_id=officer_id,
            case_id=case_id,
            record_id=record_id,
            description=desc
        )
        return log.current_hash

# Singleton instance
ledger = LocalHashChainLedger()
