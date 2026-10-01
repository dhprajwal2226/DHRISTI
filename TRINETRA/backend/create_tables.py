from app.db.database import Base, engine
from app.audit.models import AuditLog
from app.cases.models import Case


Base.metadata.create_all(bind=engine)

print("AUDIT LOG TABLE CREATED SUCCESSFULLY")