from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    timestamp: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    officer_id: Mapped[str] = mapped_column(String(50), nullable=False)
    officer_name: Mapped[str] = mapped_column(String(100), nullable=False)

    action: Mapped[str] = mapped_column(String(100), nullable=False)
    resource: Mapped[str] = mapped_column(String(255), nullable=False)

    decision: Mapped[str] = mapped_column(String(20), nullable=False)

    ip_address: Mapped[str] = mapped_column(String(45), nullable=False)

    previous_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True
    )

    entry_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True
    )