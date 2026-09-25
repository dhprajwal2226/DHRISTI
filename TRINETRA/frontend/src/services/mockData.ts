<<<<<<< HEAD
import {
  Case, Entity, Evidence, Nexus, AuditLog, AccessRequest, Relationship,
} from '../types';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// ─── CASES ───────────────────────────────────────────────────────────────────

export const mockCases: Case[] = [
  {
    id: 'CASE-101', firNumber: 'FIR/2026/08/112', title: 'Financial Fraud Network',
    status: 'ACTIVE', investigatingUnit: 'Cyber Crime Cell',
    entityCount: 47, evidenceCount: 126, nexusCount: 3,
    lastAnalyzedTime: '2026-09-22T06:12:00Z', sensitivity: 'CONFIDENTIAL',
    description: 'Investigation into a coordinated series of fraudulent international wire transfers linked to shell companies.',
  },
  {
    id: 'CASE-205', firNumber: 'FIR/2026/09/045', title: 'Illegal Arms Procurement',
    status: 'ACTIVE', investigatingUnit: 'Anti-Terror Squad',
    entityCount: 18, evidenceCount: 64, nexusCount: 1,
    lastAnalyzedTime: '2026-09-21T18:45:00Z', sensitivity: 'TOP_SECRET',
    description: 'Tracking procurement network of unregistered firearms across state borders.',
  },
  {
    id: 'CASE-088', firNumber: 'FIR/2026/05/012', title: 'Narcotics Distribution Syndicate',
    status: 'CLOSED', investigatingUnit: 'Narcotics Bureau',
    entityCount: 124, evidenceCount: 312, nexusCount: 0,
    lastAnalyzedTime: '2026-06-15T09:30:00Z', sensitivity: 'RESTRICTED',
    description: 'Dismantled supply chain distributing contraband via commercial logistics.',
  },
  {
    id: 'CASE-317', firNumber: 'FIR/2026/09/317', title: 'Hawala Network - North Zone',
    status: 'ACTIVE', investigatingUnit: 'Economic Offences Wing',
    entityCount: 62, evidenceCount: 204, nexusCount: 2,
    lastAnalyzedTime: '2026-09-23T11:00:00Z', sensitivity: 'CONFIDENTIAL',
    description: 'Investigation into hawala transactions routed through informal value transfer networks.',
  },
  {
    id: 'CASE-422', firNumber: 'FIR/2026/09/422', title: 'CERT-In Ransomware Attribution',
    status: 'ACTIVE', investigatingUnit: 'CERT-In Cyber Forensics',
    entityCount: 33, evidenceCount: 88, nexusCount: 1,
    lastAnalyzedTime: '2026-09-23T20:00:00Z', sensitivity: 'TOP_SECRET',
    description: 'Attribution investigation for coordinated ransomware attack on critical national infrastructure.',
  },
];

// ─── ENTITIES ─────────────────────────────────────────────────────────────────

export const mockEntities: Entity[] = [
  { id: 'E-001', type: 'PERSON',       label: 'Vikram Sharma',           confidence: 95, relatedCases: ['CASE-101'] },
  { id: 'E-002', type: 'PHONE',        label: '+91 98765 43210',          confidence: 99, relatedCases: ['CASE-101', 'CASE-205'] },
  { id: 'E-003', type: 'VEHICLE',      label: 'KA-01-AB-1234',           confidence: 85, relatedCases: ['CASE-205'] },
  { id: 'E-004', type: 'ORGANIZATION', label: 'Global Tech Shell Corp',  confidence: 92, relatedCases: ['CASE-101'] },
  { id: 'E-005', type: 'PERSON',       label: 'Arun Kumar',              confidence: 88, relatedCases: ['CASE-205'] },
  { id: 'E-006', type: 'LOCATION',     label: 'Warehouse 42, Port Area', confidence: 90, relatedCases: ['CASE-101', 'CASE-205'] },
  { id: 'E-007', type: 'BANK_ACCOUNT', label: 'HDFC ****7812',           confidence: 97, relatedCases: ['CASE-101', 'CASE-317'] },
  { id: 'E-008', type: 'PERSON',       label: 'Farid Al-Jabari',         confidence: 82, relatedCases: ['CASE-205', 'CASE-317'] },
  { id: 'E-009', type: 'IMEI',         label: 'IMEI: 35291201xxxxxx',    confidence: 96, relatedCases: ['CASE-422', 'CASE-101'] },
  { id: 'E-010', type: 'DEVICE',       label: 'Burner SIM – TN2648',     confidence: 78, relatedCases: ['CASE-205', 'CASE-422'] },
  { id: 'E-011', type: 'LOCATION',     label: 'Safe House – Sector 14',  confidence: 88, relatedCases: ['CASE-205', 'CASE-088'] },
  { id: 'E-012', type: 'PERSON',       label: 'Meena Devi (alias)',      confidence: 71, relatedCases: ['CASE-088', 'CASE-317'] },
];

// ─── RELATIONSHIPS ─────────────────────────────────────────────────────────────

export const mockRelationships: Relationship[] = [
  { id: 'R-001', source: 'E-001', target: 'E-002', label: 'OWNS',              confidence: 98 },
  { id: 'R-002', source: 'E-002', target: 'E-005', label: 'COMMUNICATED_WITH', confidence: 95 },
  { id: 'R-003', source: 'E-005', target: 'E-003', label: 'DRIVES',            confidence: 85 },
  { id: 'R-004', source: 'E-001', target: 'E-004', label: 'DIRECTOR_OF',       confidence: 99 },
  { id: 'R-005', source: 'E-003', target: 'E-006', label: 'SPOTTED_AT',        confidence: 88 },
  { id: 'R-006', source: 'E-004', target: 'E-006', label: 'LEASES',            confidence: 92 },
  { id: 'R-007', source: 'E-007', target: 'E-004', label: 'FUNDS',             confidence: 91 },
  { id: 'R-008', source: 'E-008', target: 'E-007', label: 'BENEFICIARY_OF',    confidence: 79 },
  { id: 'R-009', source: 'E-009', target: 'E-001', label: 'REGISTERED_TO',     confidence: 94 },
  { id: 'R-010', source: 'E-010', target: 'E-005', label: 'USED_BY',           confidence: 82 },
];

// ─── EVIDENCE ─────────────────────────────────────────────────────────────────

export const mockEvidence: Evidence[] = [
  {
    id: 'EV-1011', caseId: 'CASE-101', type: 'CDR',
    source: 'Telecom Provider X', relatedEntityIds: ['E-002'],
    timestamp: '2026-09-20T14:30:00Z', integrityStatus: 'VERIFIED',
    confidence: 99, extractedInfo: '14 calls to unidentified international number between Sept 15–18.',
  },
  {
    id: 'EV-1012', caseId: 'CASE-101', type: 'Financial Record',
    source: 'Bank of India', relatedEntityIds: ['E-001', 'E-004'],
    timestamp: '2026-09-18T09:15:00Z', integrityStatus: 'VERIFIED',
    confidence: 100, extractedInfo: 'Transfer of ₹45,00,000 from Vikram Sharma to Global Tech Shell Corp.',
  },
  {
    id: 'EV-2051', caseId: 'CASE-205', type: 'CCTV Footage',
    source: 'Traffic Cam 4A', relatedEntityIds: ['E-003', 'E-006'],
    timestamp: '2026-09-21T23:45:00Z', integrityStatus: 'VERIFIED',
    confidence: 85, extractedInfo: 'Vehicle KA-01-AB-1234 observed entering Warehouse 42.',
  },
  {
    id: 'EV-3171', caseId: 'CASE-317', type: 'Financial Record',
    source: 'HDFC Bank Bulk Data', relatedEntityIds: ['E-007', 'E-008'],
    timestamp: '2026-09-19T11:00:00Z', integrityStatus: 'VERIFIED',
    confidence: 94, extractedInfo: 'Repeated micro-transfers < ₹49,999 (structuring) to HDFC ****7812 from 7 accounts.',
  },
  {
    id: 'EV-4221', caseId: 'CASE-422', type: 'CDR',
    source: 'Airtel IMEI Registry', relatedEntityIds: ['E-009', 'E-010'],
    timestamp: '2026-09-22T02:15:00Z', integrityStatus: 'VERIFIED',
    confidence: 91, extractedInfo: 'IMEI 35291201xxxxxx and Burner SIM TN2648 co-located at 3 tower sectors during attack window.',
  },
];

// ─── NEXUS RECORDS ─────────────────────────────────────────────────────────────

export const mockNexus: Nexus[] = [
  {
    id: 'NEX-001',
    confidence: 91,
    commonEntityId: 'E-002',
    connectedCases: ['CASE-101', 'CASE-205'],
    connectedCaseTitles: ['Financial Fraud Network', 'Illegal Arms Procurement'],
    relationshipType: 'COMMUNICATION OVERLAP',
    detectionMethod: 'COMMUNICATION_OVERLAP',
    evidenceCount: 6,
    evidenceBreakdown: { cdr: 4, financial: 2, cctv: 0, location: 0, witness: 0, vehicle: 0 },
    entityChain: [
      { id: 'E-001', label: 'Vikram Sharma',   type: 'PERSON', role: 'Primary Suspect (CASE-101)' },
      { id: 'E-002', label: '+91 98765 43210', type: 'PHONE',  role: 'Shared Communication Bridge' },
      { id: 'E-005', label: 'Arun Kumar',      type: 'PERSON', role: 'Known Associate (CASE-205)' },
    ],
    timeline: [
      { timestamp: '2026-09-15T08:00:00Z', event: 'First CDR overlap detected — phone used in CASE-101 context', caseId: 'CASE-101' },
      { timestamp: '2026-09-17T14:22:00Z', event: 'Same number contacts Arun Kumar (CASE-205 suspect) — 3 calls', caseId: 'CASE-205' },
      { timestamp: '2026-09-20T11:00:00Z', event: 'Graph engine flags communication bridge at 87% confidence', caseId: 'CASE-101' },
      { timestamp: '2026-09-22T06:12:00Z', event: 'Nexus confirmed after additional CDR corroboration — raised to 91%', caseId: 'CASE-101' },
    ],
    explanation: 'The same mobile phone identifier (+91 98765 43210) appears across both investigations. In CASE-101, it is registered to the primary suspect Vikram Sharma. In CASE-205, it was used to coordinate with Arun Kumar — a known arms intermediary — across 7 calls in a 4-day window.',
    aiReasoning: 'Graph traversal identified E-002 as a shared node with in-degree 1 (CASE-101) and out-degree 2 (CASE-205 contacts). Temporal clustering of calls within the CASE-205 operation window yields a co-occurrence probability of 0.94. Entity resolution confirmed distinct subscriber identity with Jaro-Winkler score 1.0 on subscriber data.',
    recommendedAction: 'Request collaboration with Anti-Terror Squad for CASE-205.',
    nextSteps: [
      'Obtain CASE-205 CDR dump from Anti-Terror Squad via formal collaboration request.',
      'Cross-map call logs of +91 98765 43210 with CASE-205 timeline.',
      'Run financial trace on Vikram Sharma → Arun Kumar payment channels.',
      'Check IMEI associated with this SIM for additional device fingerprinting.',
    ],
    severity: 'HIGH',
    accessStatus: 'AUTHORIZED',
    detectedAt: '2026-09-22T06:12:00Z',
    lastUpdated: '2026-09-22T06:12:00Z',
    flaggedBy: 'THRINETRA NLP Engine v1.4',
    jurisdictions: ['Mumbai Cyber Crime Cell', 'Maharashtra ATS'],
  },
  {
    id: 'NEX-002',
    confidence: 84,
    commonEntityId: 'E-007',
    connectedCases: ['CASE-101', 'CASE-317'],
    connectedCaseTitles: ['Financial Fraud Network', 'Hawala Network - North Zone'],
    relationshipType: 'FINANCIAL TRAIL',
    detectionMethod: 'FINANCIAL_TRAIL',
    evidenceCount: 9,
    evidenceBreakdown: { cdr: 0, financial: 7, cctv: 0, location: 1, witness: 1, vehicle: 0 },
    entityChain: [
      { id: 'E-004', label: 'Global Tech Shell Corp', type: 'ORGANIZATION', role: 'Recipient Entity (CASE-101)' },
      { id: 'E-007', label: 'HDFC ****7812',          type: 'BANK_ACCOUNT', role: 'Shared Financial Conduit' },
      { id: 'E-008', label: 'Farid Al-Jabari',        type: 'PERSON',       role: 'Hawala Operator (CASE-317)' },
    ],
    timeline: [
      { timestamp: '2026-09-10T09:00:00Z', event: 'Micro-transfer structuring pattern detected in CASE-317', caseId: 'CASE-317' },
      { timestamp: '2026-09-18T09:15:00Z', event: '₹45L transfer from CASE-101 suspect lands in same account', caseId: 'CASE-101' },
      { timestamp: '2026-09-19T11:00:00Z', event: 'EOW flags HDFC ****7812 as hawala conduit in CASE-317', caseId: 'CASE-317' },
      { timestamp: '2026-09-23T08:30:00Z', event: 'Nexus confirmed — financial trail links both investigations', caseId: 'CASE-101' },
    ],
    explanation: 'Bank account HDFC ****7812 is implicated in both cases. In CASE-101, it received a large wire transfer from the primary suspect. In CASE-317, it is identified as a hawala conduit receiving structured micro-payments. The account appears to be a shared laundering node.',
    aiReasoning: 'Financial graph analysis identified HDFC ****7812 as a convergence point with in-flow from CASE-101 shell entity (₹45L, single transfer) and out-flow consistent with CASE-317 hawala structuring pattern (7 sub-threshold transfers totalling ₹2.8Cr). Temporal proximity of transactions (72hr window) and shared beneficiary fingerprint elevate confidence to 0.84.',
    recommendedAction: 'Issue Section 102 CrPC account freezing order. Coordinate with EOW and Financial Intelligence Unit.',
    nextSteps: [
      'File for provisional attachment of HDFC ****7812 under PMLA.',
      'Obtain full account statement and cross-reference with CASE-317 hawala ledger.',
      'Identify KYC documents linked to the account for beneficiary tracing.',
      'Alert FIU-IND about structured transaction pattern.',
    ],
    severity: 'HIGH',
    accessStatus: 'RESTRICTED',
    detectedAt: '2026-09-23T08:30:00Z',
    lastUpdated: '2026-09-23T08:30:00Z',
    flaggedBy: 'THRINETRA NLP Engine v1.4',
    jurisdictions: ['Mumbai Cyber Crime Cell', 'Delhi EOW'],
  },
  {
    id: 'NEX-003',
    confidence: 76,
    commonEntityId: 'E-009',
    connectedCases: ['CASE-422', 'CASE-101'],
    connectedCaseTitles: ['CERT-In Ransomware Attribution', 'Financial Fraud Network'],
    relationshipType: 'DEVICE FINGERPRINT REUSE',
    detectionMethod: 'ENTITY_REUSE',
    evidenceCount: 5,
    evidenceBreakdown: { cdr: 2, financial: 0, cctv: 0, location: 2, witness: 0, vehicle: 1 },
    entityChain: [
      { id: 'E-001', label: 'Vikram Sharma',        type: 'PERSON', role: 'Registered Owner (CASE-101)' },
      { id: 'E-009', label: 'IMEI: 35291201xxxxxx', type: 'IMEI',   role: 'Shared Device Fingerprint' },
      { id: 'E-010', label: 'Burner SIM – TN2648',  type: 'DEVICE', role: 'Ransomware C2 Device (CASE-422)' },
    ],
    timeline: [
      { timestamp: '2026-09-01T00:00:00Z', event: 'IMEI registered to Vikram Sharma in CASE-101 CDR data', caseId: 'CASE-101' },
      { timestamp: '2026-09-22T02:15:00Z', event: 'Same IMEI co-located with ransomware C2 device during attack', caseId: 'CASE-422' },
      { timestamp: '2026-09-23T14:00:00Z', event: 'CERT-In confirms IMEI at 3 cell towers overlapping with attack window', caseId: 'CASE-422' },
      { timestamp: '2026-09-23T20:00:00Z', event: 'Nexus flagged — CASE-101 suspect potentially linked to cyberattack', caseId: 'CASE-422' },
    ],
    explanation: 'The IMEI identifier (35291201xxxxxx) registered to Vikram Sharma in CASE-101 CDR records was detected at the same cell towers as the ransomware command-and-control device during the attack window investigated in CASE-422. This suggests the primary fraud suspect may have a role in the cyber attack.',
    aiReasoning: 'Entity resolution matched IMEI 35291201xxxxxx across both case CDR datasets with exact-match confidence 1.0. Tower co-location analysis shows 3 overlapping sectors during the CASE-422 attack window (Sept 22, 02:00–03:30 IST). The probability of coincidental co-location at all 3 sectors during the 90-minute attack window is computed at < 0.004.',
    recommendedAction: 'Urgent: Issue Production Order to Airtel for full IMEI history. Coordinate with CERT-In for joint interrogation of CASE-101 suspect.',
    nextSteps: [
      'Issue 91B CrPC production order to Airtel for complete IMEI location history.',
      'Coordinate with CERT-In Cyber Forensics for joint suspect interrogation clearance.',
      'Perform digital forensics on any devices seized in CASE-101.',
      'Check for IMEI in other national cybercrime databases (NCRB CCTNS lookup).',
    ],
    severity: 'HIGH',
    accessStatus: 'PENDING_REQUEST',
    detectedAt: '2026-09-23T20:00:00Z',
    lastUpdated: '2026-09-23T20:00:00Z',
    flaggedBy: 'THRINETRA NLP Engine v1.4',
    jurisdictions: ['Mumbai Cyber Crime Cell', 'CERT-In National'],
  },
  {
    id: 'NEX-004',
    confidence: 68,
    commonEntityId: 'E-011',
    connectedCases: ['CASE-205', 'CASE-088'],
    connectedCaseTitles: ['Illegal Arms Procurement', 'Narcotics Distribution Syndicate'],
    relationshipType: 'SHARED SAFE HOUSE',
    detectionMethod: 'LOCATION_PROXIMITY',
    evidenceCount: 4,
    evidenceBreakdown: { cdr: 1, financial: 0, cctv: 2, location: 1, witness: 0, vehicle: 0 },
    entityChain: [
      { id: 'E-005', label: 'Arun Kumar',            type: 'PERSON',   role: 'Arms Network Contact (CASE-205)' },
      { id: 'E-011', label: 'Safe House – Sector 14', type: 'LOCATION', role: 'Shared Physical Location' },
      { id: 'E-012', label: 'Meena Devi (alias)',     type: 'PERSON',   role: 'Narcotics Associate (CASE-088)' },
    ],
    timeline: [
      { timestamp: '2026-05-10T00:00:00Z', event: 'Safe House in Sector 14 flagged in CASE-088 narcotics raid', caseId: 'CASE-088' },
      { timestamp: '2026-09-18T22:00:00Z', event: 'CCTV captures Arun Kumar entering same premises', caseId: 'CASE-205' },
      { timestamp: '2026-09-21T10:30:00Z', event: 'CDR places Kumar\'s phone at Sector 14 location twice in a week', caseId: 'CASE-205' },
      { timestamp: '2026-09-23T12:00:00Z', event: 'Location nexus flagged — same premises, 4 months apart, different cases', caseId: 'CASE-205' },
    ],
    explanation: 'A residential property in Sector 14 was identified as a safe house in the CASE-088 narcotics investigation. Months later, Arun Kumar — a suspect in CASE-205 arms procurement — was captured on CCTV and CDR data visiting the same address. The location may serve as a shared operational hub for both networks.',
    aiReasoning: 'Location entity E-011 resolved across both cases via geocoordinate matching (±50m radius, confidence 0.92). Temporal gap of 4 months between cases reduces confidence. However, CCTV face recognition of Arun Kumar at the location combined with CDR confirmation elevates the nexus to 0.68. Cross-network meeting hypothesis ranked highest by evidence weight.',
    recommendedAction: 'Place Safe House – Sector 14 under 24hr surveillance. Brief Narcotics Bureau on CASE-205 connection.',
    nextSteps: [
      'Deploy Technical Surveillance Unit on Safe House – Sector 14.',
      'Brief Narcotics Bureau DCP with nexus findings for joint action.',
      'Identify all associates of Meena Devi who visited the safe house post-CASE-088 closure.',
      'Check property ownership chain for connection to CASE-205 financing.',
    ],
    severity: 'MEDIUM',
    accessStatus: 'RESTRICTED',
    detectedAt: '2026-09-23T12:00:00Z',
    lastUpdated: '2026-09-23T12:00:00Z',
    flaggedBy: 'THRINETRA NLP Engine v1.4',
    jurisdictions: ['Maharashtra ATS', 'Narcotics Bureau'],
  },
  {
    id: 'NEX-005',
    confidence: 59,
    commonEntityId: 'E-012',
    connectedCases: ['CASE-088', 'CASE-317'],
    connectedCaseTitles: ['Narcotics Distribution Syndicate', 'Hawala Network - North Zone'],
    relationshipType: 'ALIAS PATTERN MATCH',
    detectionMethod: 'PATTERN_MATCH',
    evidenceCount: 3,
    evidenceBreakdown: { cdr: 0, financial: 1, cctv: 0, location: 1, witness: 1, vehicle: 0 },
    entityChain: [
      { id: 'E-012', label: 'Meena Devi (alias)', type: 'PERSON', role: 'Common Named Entity — potential same individual' },
    ],
    timeline: [
      { timestamp: '2026-04-20T00:00:00Z', event: 'Meena Devi named as hawala operator contact in CASE-317 witness statement', caseId: 'CASE-317' },
      { timestamp: '2026-05-30T00:00:00Z', event: 'Same alias found in CASE-088 financial ledger seized during raid', caseId: 'CASE-088' },
      { timestamp: '2026-09-20T00:00:00Z', event: 'NLP entity resolution flags alias match with 71% name confidence', caseId: 'CASE-317' },
    ],
    explanation: 'The alias "Meena Devi" appears independently in both CASE-088 (as a narcotics distributor contact) and CASE-317 (as a hawala operator). NLP entity resolution identified the alias as potentially the same individual based on name, location, and financial pattern matching — though identity verification is needed.',
    aiReasoning: 'Named entity "Meena Devi" resolved across both datasets via Jaro-Winkler score 1.0 (exact match). Supporting identifiers (phone, Aadhaar, address) have not been verified. Common alias usage in criminal networks elevates the probability that these represent the same individual. Confidence capped at 0.59 pending identity corroboration.',
    recommendedAction: 'Issue verification request to both investigating units. Cross-check Aadhaar, voter ID, and address records for the alias.',
    nextSteps: [
      'Request Aadhaar biometric lookup for alias "Meena Devi" across both case FIR addresses.',
      'Cross-reference with NCRB criminal history database.',
      'Ask CASE-317 EOW and CASE-088 Narcotics Bureau to share all Meena Devi documents.',
      'Conduct covert identification exercise if alias is believed to be active.',
    ],
    severity: 'LOW',
    accessStatus: 'AUTHORIZED',
    detectedAt: '2026-09-20T00:00:00Z',
    lastUpdated: '2026-09-20T00:00:00Z',
    flaggedBy: 'THRINETRA NLP Engine v1.4',
    jurisdictions: ['Narcotics Bureau', 'Delhi EOW'],
  },
];

// ─── AUDIT LOGS ───────────────────────────────────────────────────────────────

export const mockAuditLogs: AuditLog[] = [
  {
    id: 'AL-001', timestamp: '2026-09-22T06:05:12Z',
    officerId: 'O-112', officerName: 'Inspector Rajesh',
    action: 'Opened Case', caseId: 'CASE-101',
    resource: 'CASE-101/Overview', decision: 'ALLOWED', ipAddress: '10.0.12.45',
  },
  {
    id: 'AL-002', timestamp: '2026-09-22T06:08:44Z',
    officerId: 'O-112', officerName: 'Inspector Rajesh',
    action: 'Requested Case Access', caseId: 'CASE-205',
    resource: 'CASE-205', decision: 'PENDING', ipAddress: '10.0.12.45',
  },
  {
    id: 'AL-003', timestamp: '2026-09-22T06:15:30Z',
    officerId: 'O-045', officerName: 'ACP Singh',
    action: 'Approved Collaboration', caseId: 'CASE-205',
    resource: 'AccessRequest/AR-001', decision: 'ALLOWED', ipAddress: '10.0.8.22',
  },
  {
    id: 'AL-004', timestamp: '2026-09-23T10:00:00Z',
    officerId: 'O-112', officerName: 'Inspector Rajesh',
    action: 'Viewed Nexus Record', caseId: 'CASE-101',
    resource: 'NEX-001', decision: 'ALLOWED', ipAddress: '10.0.12.45',
  },
  {
    id: 'AL-005', timestamp: '2026-09-23T10:05:00Z',
    officerId: 'O-112', officerName: 'Inspector Rajesh',
    action: 'Attempted to view Restricted Nexus', caseId: 'CASE-317',
    resource: 'NEX-002', decision: 'DENIED', ipAddress: '10.0.12.45',
  },
  {
    id: 'AL-006', timestamp: '2026-09-23T19:45:00Z',
    officerId: 'O-112', officerName: 'Inspector Rajesh',
    action: 'Triggered Nexus Detection Scan',
    resource: 'Graph/NexusDetect', decision: 'ALLOWED', ipAddress: '10.0.12.45',
  },
];

// ─── ACCESS REQUESTS ──────────────────────────────────────────────────────────

=======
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

>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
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
<<<<<<< HEAD
    decisionTimestamp: '2026-09-22T06:15:30Z',
=======
    decisionTimestamp: '2026-09-22T06:15:30Z'
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
  },
  {
    id: 'AR-002',
    requestedCaseId: 'CASE-088',
    requestingOfficerId: 'O-215',
    requestingOfficerName: 'Sub-Inspector Anjali',
    reason: 'Investigating similar modus operandi in a recent local narcotics bust.',
    status: 'PENDING',
    timestamp: '2026-09-22T05:30:00Z',
<<<<<<< HEAD
    department: 'Local Police – East Zone',
  },
  {
    id: 'AR-003',
    requestedCaseId: 'CASE-422',
    requestingOfficerId: 'O-112',
    requestingOfficerName: 'Inspector Rajesh',
    reason: 'IMEI device fingerprint from CASE-101 suspect detected at CERT-In ransomware attack window. Requesting CASE-422 CDR access to confirm nexus NEX-003.',
    status: 'PENDING',
    timestamp: '2026-09-23T20:00:00Z',
    department: 'Cyber Crime Cell',
  },
=======
    department: 'Local Police - East Zone'
  }
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
];
