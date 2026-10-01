import { mockCases, mockEntities, mockEvidence, mockNexus, mockAuditLogs, mockAccessRequests, mockRelationships } from './mockData';
import { Case, Entity, Evidence, Nexus, AuditLog, AccessRequest, Relationship } from '../types';

// Simulate network delay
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
    create: async (caseData: {
  case_id: string;
  fir_number: string;
  title: string;
  status: string;
  investigating_unit: string;
  sensitivity: string;
  description?: string;
}) => {
  const response = await fetch('http://127.0.0.1:8000/api/cases', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(caseData)
  });

  if (!response.ok) {
    throw new Error('Failed to create case');
  }

  return response.json();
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
      return mockNexus.filter(n => n.connectedCases.includes(caseId));
    }
  },
  
  entities: {
    getAll: async (): Promise<Entity[]> => {
      await delay(500);
      return mockEntities;
    },
    getRelationships: async (): Promise<Relationship[]> => {
      await delay(500);
      return mockRelationships;
    }
  },

  evidence: {
    getAll: async (): Promise<Evidence[]> => {
      await delay(600);
      return mockEvidence;
    }
  },

  nexus: {
    getAll: async (): Promise<Nexus[]> => {
      await delay(700);
      return mockNexus;
    }
  },

  access: {
    getRequests: async (): Promise<AccessRequest[]> => {
      await delay(400);
      return mockAccessRequests;
    },
    requestAccess: async (caseId: string, reason: string): Promise<AccessRequest> => {
      await delay(800);
      const newRequest: AccessRequest = {
        id: `AR-00${mockAccessRequests.length + 1}`,
        requestedCaseId: caseId,
        requestingOfficerId: 'O-999',
        requestingOfficerName: 'Current Officer',
        reason,
        status: 'PENDING',
        timestamp: new Date().toISOString(),
        department: 'Intelligence Bureau'
      };
      mockAccessRequests.unshift(newRequest);
      return newRequest;
    }
  },
audit: {
  getLogs: async (): Promise<AuditLog[]> => {
    const response = await fetch('http://127.0.0.1:8000/api/audit-logs');

    if (!response.ok) {
      throw new Error('Failed to fetch audit logs');
    }

    return response.json();
  }
}
  
};
