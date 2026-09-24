export type CaseStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type SensitivityLevel = 'PUBLIC' | 'RESTRICTED' | 'CONFIDENTIAL' | 'TOP_SECRET';
export type EntityType = 'PERSON' | 'PHONE' | 'VEHICLE' | 'LOCATION' | 'ORGANIZATION' | 'BANK_ACCOUNT' | 'DEVICE' | 'CASE' | 'IMEI';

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
  type: string; // e.g., 'CDR', 'Financial Record', 'Location Data'
  source: string;
  relatedEntityIds: string[];
  timestamp: string;
  integrityStatus: 'VERIFIED' | 'PENDING' | 'FLAGGED';
  confidence: number;
  extractedInfo: string;
}

export interface Nexus {
  id: string;
  confidence: number;
  commonEntityId: string;
  connectedCases: string[];
  relationshipType: string;
  evidenceCount: number;
  explanation: string;
  recommendedAction: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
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
  status: 'PENDING' | 'GRANTED' | 'DENIED' | 'LIMITED';
  timestamp: string;
  department: string;
  decisionTimestamp?: string;
}
