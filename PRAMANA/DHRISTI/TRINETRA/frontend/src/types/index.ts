export type CaseStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
<<<<<<< HEAD
export type SensitivityLevel = 'PUBLIC' | 'RESTRICTED' | 'CONFIDENTIAL' | 'TOP_SECRET';
export type EntityType = 'PERSON' | 'PHONE' | 'VEHICLE' | 'LOCATION' | 'ORGANIZATION' | 'BANK_ACCOUNT' | 'DEVICE' | 'CASE' | 'IMEI';
export type NexusAccessStatus = 'AUTHORIZED' | 'RESTRICTED' | 'PENDING_REQUEST' | 'DENIED';
export type NexusDetectionMethod = 'COMMUNICATION_OVERLAP' | 'LOCATION_PROXIMITY' | 'FINANCIAL_TRAIL' | 'VEHICLE_SIGHTING' | 'ENTITY_REUSE' | 'PATTERN_MATCH';
=======
export type SensitivityLevel = 'PUBLIC' | 'RESTRICTED' | 'CONFIDENTIAL' | 'TOP_SECRET' | 'SENSITIVE' | 'NON-SENSITIVE';
export type EntityType = 'PERSON' | 'PHONE' | 'VEHICLE' | 'LOCATION' | 'ORGANIZATION' | 'BANK_ACCOUNT' | 'DEVICE' | 'CASE' | 'IMEI';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

export interface Case {
  id: string;
  firNumber: string;
  title: string;
  status: CaseStatus;
  investigatingUnit: string;
  entityCount: number;
  evidenceCount: number;
  nexusCount: number;
  lastAnalyzedTime: string;
  sensitivity: SensitivityLevel;
  description: string;
<<<<<<< HEAD
=======
  assignedOfficerId?: string;
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
}

export interface Entity {
  id: string;
  type: EntityType;
  label: string;
  description?: string;
  confidence: number;
  relatedCases: string[];
}

export interface Relationship {
  id: string;
  source: string;
  target: string;
  label: string;
  confidence: number;
}

export interface Evidence {
  id: string;
  caseId: string;
<<<<<<< HEAD
  type: string;
=======
  type: string; // e.g., 'CDR', 'Financial Record', 'Location Data'
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
  source: string;
  relatedEntityIds: string[];
  timestamp: string;
  integrityStatus: 'VERIFIED' | 'PENDING' | 'FLAGGED';
  confidence: number;
  extractedInfo: string;
}

<<<<<<< HEAD
export interface NexusEvidenceBreakdown {
  cdr: number;
  financial: number;
  cctv: number;
  location: number;
  witness: number;
  vehicle: number;
}

export interface NexusEntityChain {
  id: string;
  label: string;
  type: EntityType;
  role: string;
}

export interface NexusTimelineEvent {
  timestamp: string;
  event: string;
  caseId: string;
}

=======
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
export interface Nexus {
  id: string;
  confidence: number;
  commonEntityId: string;
  connectedCases: string[];
<<<<<<< HEAD
  connectedCaseTitles: string[];
  relationshipType: string;
  detectionMethod: NexusDetectionMethod;
  evidenceCount: number;
  evidenceBreakdown: NexusEvidenceBreakdown;
  entityChain: NexusEntityChain[];
  timeline: NexusTimelineEvent[];
  explanation: string;
  aiReasoning: string;
  recommendedAction: string;
  nextSteps: string[];
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  accessStatus: NexusAccessStatus;
  detectedAt: string;
  lastUpdated: string;
  flaggedBy: string;
  jurisdictions: string[];
=======
  relationshipType: string;
  evidenceCount: number;
  explanation: string;
  recommendedAction: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
}

export interface AuditLog {
  id: string;
  timestamp: string;
  officerId: string;
  officerName: string;
  action: string;
  caseId?: string;
  resource: string;
  decision: 'ALLOWED' | 'DENIED' | 'PENDING';
  ipAddress?: string;
}

export interface AccessRequest {
  id: string;
  requestedCaseId: string;
  requestingOfficerId: string;
  requestingOfficerName: string;
  reason: string;
<<<<<<< HEAD
  status: 'PENDING' | 'GRANTED' | 'DENIED' | 'LIMITED';
=======
  status: 'PENDING' | 'GRANTED' | 'DENIED' | 'LIMITED' | 'APPROVED';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
  timestamp: string;
  department: string;
  decisionTimestamp?: string;
}
<<<<<<< HEAD
=======

// ── Real backend payload types ─────────────────────────────────────────────────

export interface RealCaseDetails {
  case_id: string;
  case_number?: string;
  incident_type?: string;
  location_id?: string;
  incident_time?: string;
  description?: string;
}

export interface RealFIR {
  fir_id: string;
  case_id: string;
  report_time: string;
  capture_time: string;
  text_file: string;
}

export interface RealPerson {
  person_id: string;
  name: string;
  alt_names?: string;
  dob?: string;
  gender?: string;
  location_id?: string;
}

export interface RealPhone {
  phone_id: string;
  phone_number: string;
  owner_person_id: string;
}

export interface RealCDR {
  cdr_id: string;
  caller_phone_id: string;
  receiver_phone_id: string;
  timestamp: string;
  duration_seconds: string;
  location_id?: string;
  case_id?: string;
}

export interface RealCCTV {
  cctv_event_id: string;
  timestamp: string;
  location_id?: string;
  vehicle_id?: string;
  person_id?: string;
  event_type: string;
  case_id?: string;
}

export interface RealVehicle {
  vehicle_id: string;
  plate: string;
  make_model: string;
  owner_person_id: string;
}

export interface RealLocation {
  location_id: string;
  name: string;
  latitude?: string;
  longitude?: string;
  location_type?: string;
}

export interface RealAccount {
  account_id: string;
  holder_person_id: string;
  institution_label: string;
}

export interface RealTransaction {
  transaction_id: string;
  timestamp: string;
  from_account: string;
  to_account: string;
  amount: string;
  case_id?: string;
}

export interface RealStatement {
  statement_id: string;
  timestamp: string;
  person_id: string;
  case_id: string;
  text: string;
}

/** Shape returned by GET /cases/{case_id}/access → response.case */
export interface RealCasePayload {
  case_details: RealCaseDetails | null;
  sensitivity?: string;
  assigned_officer_id?: string;
  abac_status?: string;
  fir_reports?: RealFIR[];
  persons?: RealPerson[];
  phones?: RealPhone[];
  cdr?: RealCDR[];
  cctv_events?: RealCCTV[];
  vehicles?: RealVehicle[];
  locations?: RealLocation[];
  accounts?: RealAccount[];
  financial_transactions?: RealTransaction[];
  statements?: RealStatement[];
}

// ABAC types
export type AbacDecision = 'FULL_ACCESS' | 'METADATA_ONLY' | 'REQUEST_ACCESS';

export interface AbacResponse {
  decision: AbacDecision;
  case_id: string;
  case: RealCasePayload | null;
  message: string | null;
}

export interface Officer {
  officer_id: string;
  name: string;
  role: string;
  department: string;
}
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
