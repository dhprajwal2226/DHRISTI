import { Case, Entity, Evidence, Nexus, AuditLog, AccessRequest, Relationship } from '../types';

export const mockCases: Case[] = [
  {
    id: 'CASE-101',
    firNumber: 'FIR/2026/08/112',
    title: 'Financial Fraud Network',
    status: 'ACTIVE',
    investigatingUnit: 'Cyber Crime Cell',
    entityCount: 47,
    evidenceCount: 126,
    nexusCount: 3,
    lastAnalyzedTime: '2026-09-22T06:12:00Z',
    sensitivity: 'CONFIDENTIAL',
    description: 'Investigation into a coordinated series of fraudulent international wire transfers linked to shell companies.'
  },
  {
    id: 'CASE-205',
    firNumber: 'FIR/2026/09/045',
    title: 'Illegal Arms Procurement',
    status: 'ACTIVE',
    investigatingUnit: 'Anti-Terror Squad',
    entityCount: 18,
    evidenceCount: 64,
    nexusCount: 1,
    lastAnalyzedTime: '2026-09-21T18:45:00Z',
    sensitivity: 'TOP_SECRET',
    description: 'Tracking procurement network of unregistered firearms across state borders.'
  },
  {
    id: 'CASE-088',
    firNumber: 'FIR/2026/05/012',
    title: 'Narcotics Distribution Syndicate',
    status: 'CLOSED',
    investigatingUnit: 'Narcotics Bureau',
    entityCount: 124,
    evidenceCount: 312,
    nexusCount: 0,
    lastAnalyzedTime: '2026-06-15T09:30:00Z',
    sensitivity: 'RESTRICTED',
    description: 'Dismantled supply chain distributing contraband via commercial logistics.'
  }
];

export const mockEntities: Entity[] = [
  { id: 'E-001', type: 'PERSON', label: 'Vikram Sharma', confidence: 95, relatedCases: ['CASE-101'] },
  { id: 'E-002', type: 'PHONE', label: '+91 98765 43210', confidence: 99, relatedCases: ['CASE-101', 'CASE-205'] },
  { id: 'E-003', type: 'VEHICLE', label: 'KA-01-AB-1234', confidence: 85, relatedCases: ['CASE-205'] },
  { id: 'E-004', type: 'ORGANIZATION', label: 'Global Tech Shell Corp', confidence: 92, relatedCases: ['CASE-101'] },
  { id: 'E-005', type: 'PERSON', label: 'Arun Kumar', confidence: 88, relatedCases: ['CASE-205'] },
  { id: 'E-006', type: 'LOCATION', label: 'Warehouse 42, Port Area', confidence: 90, relatedCases: ['CASE-101', 'CASE-205'] }
];

export const mockRelationships: Relationship[] = [
  { id: 'R-001', source: 'E-001', target: 'E-002', label: 'OWNED_BY', confidence: 98 },
  { id: 'R-002', source: 'E-002', target: 'E-005', label: 'COMMUNICATED_WITH', confidence: 95 },
  { id: 'R-003', source: 'E-005', target: 'E-003', label: 'DRIVES', confidence: 85 },
  { id: 'R-004', source: 'E-001', target: 'E-004', label: 'DIRECTOR_OF', confidence: 99 },
  { id: 'R-005', source: 'E-003', target: 'E-006', label: 'SPOTTED_AT', confidence: 88 },
  { id: 'R-006', source: 'E-004', target: 'E-006', label: 'LEASES', confidence: 92 }
];

export const mockEvidence: Evidence[] = [
  {
    id: 'EV-1011',
    caseId: 'CASE-101',
    type: 'CDR',
    source: 'Telecom Provider X',
    relatedEntityIds: ['E-002'],
    timestamp: '2026-09-20T14:30:00Z',
    integrityStatus: 'VERIFIED',
    confidence: 99,
    extractedInfo: '14 calls to unidentified international number between Sept 15-18.'
  },
  {
    id: 'EV-1012',
    caseId: 'CASE-101',
    type: 'Financial Record',
    source: 'Bank of India',
    relatedEntityIds: ['E-001', 'E-004'],
    timestamp: '2026-09-18T09:15:00Z',
    integrityStatus: 'VERIFIED',
    confidence: 100,
    extractedInfo: 'Transfer of ₹45,00,000 from Vikram Sharma to Global Tech Shell Corp.'
  },
  {
    id: 'EV-2051',
    caseId: 'CASE-205',
    type: 'CCTV Footage',
    source: 'Traffic Cam 4A',
    relatedEntityIds: ['E-003', 'E-006'],
    timestamp: '2026-09-21T23:45:00Z',
    integrityStatus: 'VERIFIED',
    confidence: 85,
    extractedInfo: 'Vehicle KA-01-AB-1234 observed entering Warehouse 42.'
  }
];

export const mockNexus: Nexus[] = [
  {
    id: 'NEX-001',
    confidence: 87,
    commonEntityId: 'E-002',
    connectedCases: ['CASE-101', 'CASE-205'],
    relationshipType: 'COMMUNICATION OVERLAP',
    evidenceCount: 6,
    explanation: 'The same phone identifier (+91 98765 43210) appears across both investigations. In CASE-101, it belongs to the primary suspect. In CASE-205, it was used to contact the arms supplier.',
    recommendedAction: 'Request collaboration with Anti-Terror Squad for Case-205.',
    severity: 'HIGH'
  }
];

export const mockAuditLogs: AuditLog[] = [
  {
    id: 'AL-001',
    timestamp: '2026-09-22T06:05:12Z',
    officerId: 'O-112',
    officerName: 'Inspector Rajesh',
    action: 'Opened Case',
    caseId: 'CASE-101',
    resource: 'CASE-101/Overview',
    decision: 'ALLOWED',
    ipAddress: '10.0.12.45'
  },
  {
    id: 'AL-002',
    timestamp: '2026-09-22T06:08:44Z',
    officerId: 'O-112',
    officerName: 'Inspector Rajesh',
    action: 'Requested Case Access',
    caseId: 'CASE-205',
    resource: 'CASE-205',
    decision: 'PENDING',
    ipAddress: '10.0.12.45'
  },
  {
    id: 'AL-003',
    timestamp: '2026-09-22T06:15:30Z',
    officerId: 'O-045',
    officerName: 'ACP Singh',
    action: 'Approved Collaboration',
    caseId: 'CASE-205',
    resource: 'AccessRequest/AR-001',
    decision: 'ALLOWED',
    ipAddress: '10.0.8.22'
  }
];

export const mockAccessRequests: AccessRequest[] = [
  {
    id: 'AR-001',
    requestedCaseId: 'CASE-205',
    requestingOfficerId: 'O-112',
    requestingOfficerName: 'Inspector Rajesh',
    reason: 'Potential nexus detected between CASE-101 financial fraud and arms procurement via shared communication device.',
    status: 'GRANTED',
    timestamp: '2026-09-22T06:08:44Z',
    department: 'Cyber Crime Cell',
    decisionTimestamp: '2026-09-22T06:15:30Z'
  },
  {
    id: 'AR-002',
    requestedCaseId: 'CASE-088',
    requestingOfficerId: 'O-215',
    requestingOfficerName: 'Sub-Inspector Anjali',
    reason: 'Investigating similar modus operandi in a recent local narcotics bust.',
    status: 'PENDING',
    timestamp: '2026-09-22T05:30:00Z',
    department: 'Local Police - East Zone'
  }
];
