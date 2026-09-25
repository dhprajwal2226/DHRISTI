/**
 * api.ts
 * Hybrid service: ABAC-sensitive endpoints hit the real backend.
 * Legacy mock-data endpoints remain untouched for all non-ABAC features.
 */
import { mockCases, mockEntities, mockEvidence, mockNexus, mockAuditLogs, mockAccessRequests, mockRelationships } from './mockData';
import { Case, Entity, Evidence, Nexus, AuditLog, AccessRequest, Relationship, AbacResponse, Officer } from '../types';

// Simulate network delay (for mock-only paths)
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const BACKEND_URL = 'http://localhost:8000';

// ─── ABAC Auth ────────────────────────────────────────────────────────────────

export const authApi = {
  login: async (officerId: string): Promise<Officer> => {
    const res = await fetch(`${BACKEND_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ officer_id: officerId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Login failed.' }));
      throw new Error(err.detail || 'Login failed.');
    }
    return res.json();
  },
};

// ─── ABAC Case Access ─────────────────────────────────────────────────────────

export const abacApi = {
  getCaseAccess: async (caseId: string, officerId: string): Promise<AbacResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/cases/${encodeURIComponent(caseId)}/access?officer_id=${encodeURIComponent(officerId)}`,
      { cache: 'no-store' }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Access check failed.' }));
      throw new Error(err.detail || 'Access check failed.');
    }
    return res.json();
  },

  requestAccess: async (caseId: string, officerId: string, reason: string): Promise<void> => {
    const res = await fetch(`${BACKEND_URL}/access-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ case_id: caseId, requesting_officer_id: officerId, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to submit request.' }));
      throw new Error(err.detail || 'Failed to submit request.');
    }
  },

  getRequests: async (): Promise<any[]> => {
    const res = await fetch(`${BACKEND_URL}/access-requests`);
    if (!res.ok) throw new Error('Failed to load access requests.');
    const data: any[] = await res.json();
    // Normalise backend field names to frontend AccessRequest shape
    return data.map(r => ({
      id: r.request_id,
      requestedCaseId: r.case_id,
      requestingOfficerId: r.requesting_officer_id,
      requestingOfficerName: r.requesting_officer_name,
      department: r.department,
      reason: r.reason,
      status: r.status === 'APPROVED' ? 'APPROVED' : r.status,
      timestamp: r.timestamp,
      decisionTimestamp: r.decision_timestamp ?? undefined,
    }));
  },

  approveRequest: async (requestId: string): Promise<void> => {
    const res = await fetch(`${BACKEND_URL}/access-requests/${encodeURIComponent(requestId)}/approve`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Approve failed.' }));
      throw new Error(err.detail || 'Approve failed.');
    }
  },

  denyRequest: async (requestId: string): Promise<void> => {
    const res = await fetch(`${BACKEND_URL}/access-requests/${encodeURIComponent(requestId)}/deny`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Deny failed.' }));
      throw new Error(err.detail || 'Deny failed.');
    }
  },
};

// ─── Legacy mock-based API (untouched for non-ABAC features) ─────────────────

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
      await delay(300);
      return mockAuditLogs;
    }
  }
};
