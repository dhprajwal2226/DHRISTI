# PRAMANA: Police Evidence & Case Data Collection System

PRAMANA is a production-quality prototype web application designed as a Police Evidence & Case Data Collection System. It acts as the primary data ingestion layer (Application 1) for a larger criminal investigation platform. The application is built to gather structured case information securely, preserve digital evidence integrity with SHA-256 hashing, and maintain strict limits on active evidence.

## Architecture & Tech Stack

- **Frontend**: React, Vite, TypeScript, Tailwind CSS, Lucide Icons.
- **Backend**: Python, FastAPI, SQLAlchemy, Pydantic.
- **Database**: PostgreSQL / SQLite (configured for local development by default).
- **Security**: JWT Authentication, Mock OTP, Role-based Access Control (RBAC), Evidence Hashing.

## Features

- **Authentication**: Secure Login with Mock OTP (`123456`) and role enforcement.
- **Case Management**: Create and track police investigation cases.
- **Data Collection**: Modular structure for IT-records, CDRs, financials, CCTV, vehicles, locations, and statements.
- **Evidence Management**:
  - Secure file uploads with automatic SHA-256 hash generation.
  - **Maximum 5 ACTIVE Evidence Rule**: Strictly enforces a maximum of 5 active evidence files per case.
  - Evidence integrity verification.
  - Non-destructive evidence archiving.
- **Audit Logs**: Tamper-evident, hash-chained activity ledger for all sensitive actions.
- **Integration API**: Dedicated endpoints for seamless ingestion by Application 2 (AI-Powered Network Analysis).

## Setup & Running the Application

### Using Docker Compose (Recommended)

1. Ensure Docker and Docker Compose are installed.
2. In the root directory, run:
   ```bash
   docker-compose up --build
   ```
3. Access the frontend at `http://localhost:5173`
4. Access the API documentation at `http://localhost:8000/docs`

### Manual Setup (Local)

**Backend:**
1. Navigate to the `backend` directory.
2. Create and activate a virtual environment: `python3 -m venv venv && source venv/bin/activate`
3. Install dependencies: `pip install -r requirements.txt` and `pip install "bcrypt<4.0.0"`
4. Run the seed script to populate demo data: `python3 app/seed.py`
5. Start the FastAPI server: `uvicorn app.main:app --reload`

**Frontend:**
1. Navigate to the `frontend` directory.
2. Install dependencies: `npm install`
3. Start the development server: `npm run dev`

## Usage (Demo Flow)

1. Navigate to `http://localhost:5173/login`.
2. Enter **Officer ID**: `OFF-101`, **Mobile**: `9876543210`, **Password**: `password123`.
3. Enter the mock OTP `123456`.
4. View assigned active cases.
5. Click a case to view details and upload evidence. Upload 5 files to test the **Maximum 5 ACTIVE Evidence Limit**, archive one, and verify you can upload a new one.

## Integration API
Application 2 can access normalized case structured data by hitting:
`GET /integration/cases/{case_id_display}`
*(Requires Supervisor or Admin privileges).*
