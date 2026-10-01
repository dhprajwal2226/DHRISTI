import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal, engine, Base
import app.models.domain as md
from app.security.auth import get_password_hash
from datetime import datetime, timedelta, timezone

def seed_db():
    db = SessionLocal()
    try:
        print("Creating tables if they don't exist...")
        Base.metadata.create_all(bind=engine)
        
        print("Seeding demo data...")
        # Check if already seeded
        if db.query(md.User).first():
            print("Database already seeded. Skipping.")
            return

        # Create Police Station
        ps = md.PoliceStation(name="Central Cyber Cell", district="Metropolis", state="Demo State")
        db.add(ps)
        db.commit()
        db.refresh(ps)

        # Create 3 synthetic officers
        officers_data = [
            {"officer_id": "OFF-101", "name": "Officer A", "rank": "Inspector"},
            {"officer_id": "OFF-102", "name": "Officer B", "rank": "Sub-Inspector"},
            {"officer_id": "OFF-103", "name": "Officer C", "rank": "Superintendent"}
        ]
        
        users = []
        for i, o_data in enumerate(officers_data):
            user = md.User(
                officer_id=o_data["officer_id"],
                mobile_number=f"987654321{i}",
                hashed_password=get_password_hash("password123"),
                role=md.RoleEnum.IO if i < 2 else md.RoleEnum.SUPERVISOR
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            users.append(user)
            
            officer = md.Officer(
                user_id=user.id,
                station_id=ps.id,
                name=o_data["name"],
                rank=o_data["rank"]
            )
            db.add(officer)
        
        db.commit()
        
        # Create 10 cases with rich data
        for i in range(1, 11):
            c = md.Case(
                case_id_display=f"PRM-2026-{i:04d}",
                fir_number=f"FIR/2026/{100+i}",
                station_id=ps.id,
                district=ps.district,
                state=ps.state,
                date_of_registration=datetime.now(timezone.utc) - timedelta(days=i),
                offence_sections="IPC 420, IT Act 66D",
                status=md.CaseStatus.ACTIVE,
                investigating_officer_id=1,
                description=f"Synthetic Case {i} for demonstration purposes.",
                created_by_id=users[0].id
            )
            db.add(c)
            db.commit()
            db.refresh(c)
            
            # Add synthetic records
            stmt = md.StatementRecord(
                case_id=c.id, person_reference=f"Witness {i}",
                statement_type="Witness", statement_text=f"Observed incident {i} at 9 PM.",
                officer_id=1
            )
            cctv = md.CCTVRecord(
                case_id=c.id, camera_id=f"CAM-{i}00", location="Main Street Intersection",
                capture_timestamp=datetime.now(timezone.utc) - timedelta(days=i, hours=2),
                description=f"Subject spotted in vehicle {i}."
            )
            veh = md.VehicleRecord(
                case_id=c.id, registration_number=f"KA01 XY {1000+i}",
                vehicle_type="Car", make_model="Sedan", color="Black", source="CCTV"
            )
            loc = md.LocationRecord(
                case_id=c.id, location_name="Main Street", address="123 Main St",
                latitude=12.9716, longitude=77.5946, description="Crime Scene"
            )
            
            db.add_all([stmt, cctv, veh, loc])
        
        db.commit()
        print("Seeding complete.")
        
    finally:
        db.close()

if __name__ == "__main__":
    seed_db()
