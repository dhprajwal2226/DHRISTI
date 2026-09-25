import { mockCases, mockEntities, mockEvidence, mockNexus, mockAuditLogs, mockAccessRequests, mockRelationships } from './mockData';
import { Case, Entity, Evidence, Nexus, AuditLog, AccessRequest, Relationship } from '../types';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const api = {
  cases: {
    getAll: async (): Promise<Case[]> => {
      await delay(500);
      return mockCases;
    },
    getById: async (id: string): Promise<Case | undefined> => {
      await delay(300);
      return mockCases.find(c => c.id === id);
    },
    getRelatedEntities: async (caseId: string): Promise<Entity[]> => {
      await delay(400);
      return mockEntities.filter(e => e.relatedCases.includes(caseId));
    },
    getEvidence: async (caseId: string): Promise<Evidence[]> => {
      await delay(400);
      return mockEvidence.filter(e => e.caseId === caseId);
    },
    getNexus: async (caseId: string): Promise<Nexus[]> => {
      await delay(600);
      if (caseId === 'all' || !caseId) return mockNexus;
      return mockNexus.filter(n => n.connectedCases.includes(caseId));
    },
  },

  entities: {
    getAll: async (): Promise<Entity[]> => {
      await delay(500);
      return mockEntities;
    },
    getRelationships: async (): Promise<Relationship[]> => {
      await delay(500);
      return mockRelationships;
    },
  },

  evidence: {
    getAll: async (): Promise<Evidence[]> => {
      await delay(600);
      return mockEvidence;
    },
  },

  nexus: {
    getAll: async (): Promise<Nexus[]> => {
      await delay(700);
      return mockNexus;
    },
    getById: async (id: string): Promise<Nexus | undefined> => {
      await delay(300);
      return mockNexus.find(n => n.id === id);
    },
    getStats: async () => {
      await delay(300);
      const total = mockNexus.length;
      const high   = mockNexus.filter(n => n.severity === 'HIGH').length;
      const medium = mockNexus.filter(n => n.severity === 'MEDIUM').length;
      const low    = mockNexus.filter(n => n.severity === 'LOW').length;
      const avgConf = Math.round(mockNexus.reduce((s, n) => s + n.confidence, 0) / total);
      const casesInvolved = new Set(mockNexus.flatMap(n => n.connectedCases)).size;
      return { total, high, medium, low, avgConf, casesInvolved };
    },
    triggerDetection: async (): Promise<{ message: string }> => {
      await delay(1200);
      return { message: 'Detection scan completed — 5 nexus records confirmed.' };
    },
  },

  access: {
    getRequests: async (): Promise<AccessRequest[]> => {
      await delay(400);
      return mockAccessRequests;
    },
    requestAccess: async (caseId: string, reason: string): Promise<AccessRequest> => {
      await delay(800);
      const newReq: AccessRequest = {
        id: `AR-00${mockAccessRequests.length + 1}`,
        requestedCaseId: caseId,
        requestingOfficerId: 'O-112',
        requestingOfficerName: 'Inspector Rajesh',
        reason,
        status: 'PENDING',
        timestamp: new Date().toISOString(),
        department: 'Cyber Crime Cell',
      };
      mockAccessRequests.unshift(newReq);
      return newReq;
    },
    approveRequest: async (requestId: string, decision: 'GRANTED' | 'DENIED'): Promise<void> => {
      await delay(500);
      const req = mockAccessRequests.find(r => r.id === requestId);
      if (req) {
        req.status = decision;
        req.decisionTimestamp = new Date().toISOString();
      }
    },
  },

  audit: {
    getLogs: async (): Promise<AuditLog[]> => {
      await delay(300);
      return mockAuditLogs;
    },
    verifyChain: async () => {
      await delay(400);
      return { valid: true, broken_at: null, total_entries: mockAuditLogs.length };
    },
  },
};
