export type CaseStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type SensitivityLevel = 'PUBLIC' | 'RESTRICTED' | 'CONFIDENTIAL' | 'TOP_SECRET';
export type EntityType = 'PERSON' | 'PHONE' | 'VEHICLE' | 'LOCATION' | 'ORGANIZATION' | 'BANK_ACCOUNT' | 'DEVICE' | 'CASE' | 'IMEI';
export type NexusAccessStatus = 'AUTHORIZED' | 'RESTRICTED' | 'PENDING_REQUEST' | 'DENIED';
export type NexusDetectionMethod = 'COMMUNICATION_OVERLAP' | 'LOCATION_PROXIMITY' | 'FINANCIAL_TRAIL' | 'VEHICLE_SIGHTING' | 'ENTITY_REUSE' | 'PATTERN_MATCH';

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
  type: string;
  source: string;
  relatedEntityIds: string[];
  timestamp: string;
  integrityStatus: 'VERIFIED' | 'PENDING' | 'FLAGGED';
  confidence: number;
  extractedInfo: string;
}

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

export interface Nexus {
  id: string;
  confidence: number;
  commonEntityId: string;
  connectedCases: string[];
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
