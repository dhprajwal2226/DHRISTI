import os
from sqlalchemy import create_engine, text

DATABASE_URL = "postgresql+psycopg2://pramana:pramanapassword@db:5432/pramanadb"
engine = create_engine(DATABASE_URL)

with engine.connect() as conn:
    # 1. Update Cases table
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS fir_status character varying;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS submitted_by_id integer;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS submitted_at timestamp without time zone;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS approved_by_id integer;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS approved_at timestamp without time zone;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS rejected_by_id integer;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS rejected_at timestamp without time zone;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS rejection_reason text;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS investigation_started_by_id integer;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS investigation_started_at timestamp without time zone;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS integrity_hash character varying;"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS integrity_status character varying DEFAULT 'VERIFIED';"))
    conn.execute(text("ALTER TABLE cases ADD COLUMN IF NOT EXISTS last_verified_at timestamp without time zone;"))
    
    # Update Cases existing FIR status if null
    conn.execute(text("UPDATE cases SET fir_status = 'APPROVED' WHERE fir_status IS NULL;"))
    
    # 2. Update Evidence table
    conn.execute(text("ALTER TABLE evidence ADD COLUMN IF NOT EXISTS integrity_status character varying DEFAULT 'VERIFIED';"))
    conn.execute(text("ALTER TABLE evidence ADD COLUMN IF NOT EXISTS last_verified_at timestamp without time zone;"))
    
    # 3. Update AuditLog table
    conn.execute(text("ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS user_id integer;"))
    conn.execute(text("ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS department_id character varying;"))
    conn.execute(text("ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS evidence_id character varying;"))
    conn.execute(text("ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS ip_address character varying;"))
    conn.execute(text("ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS user_agent character varying;"))
    conn.execute(text("ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS extra_metadata text;"))
    
    conn.commit()

print("Database schema successfully updated!")
