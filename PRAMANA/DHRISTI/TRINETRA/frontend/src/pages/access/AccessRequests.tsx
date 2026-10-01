<<<<<<< HEAD
import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { AccessRequest } from '../../types';
import { DataTable } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { ShieldAlert } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';

export function AccessRequests() {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadRequests() {
      const data = await api.access.getRequests();
      setRequests(data);
      setIsLoading(false);
    }
    loadRequests();
  }, []);

  const columns = [
    {
      header: 'Request ID',
      accessorKey: 'id' as keyof AccessRequest
    },
    {
      header: 'Target Case',
      cell: (item: AccessRequest) => <span className="font-mono text-slate-200">{item.requestedCaseId}</span>
    },
    {
      header: 'Requesting Officer',
      cell: (item: AccessRequest) => (
        <div>
          <div className="font-medium text-slate-200">{item.requestingOfficerName}</div>
          <div className="text-xs text-slate-500">{item.department}</div>
        </div>
      )
    },
    {
      header: 'Reason',
      cell: (item: AccessRequest) => (
        <div className="max-w-xs truncate text-slate-400 text-sm" title={item.reason}>
          {item.reason}
        </div>
      )
    },
    {
      header: 'Status',
      cell: (item: AccessRequest) => {
        const variants: Record<string, 'default' | 'success' | 'warning' | 'danger'> = {
          PENDING: 'warning',
          GRANTED: 'success',
          DENIED: 'danger',
          LIMITED: 'default'
        };
        return <Badge variant={variants[item.status]}>{item.status}</Badge>;
      }
    },
    {
      header: 'Action',
      cell: (item: AccessRequest) => (
        item.status === 'PENDING' ? (
          <div className="flex gap-2">
            <button className="text-xs btn-success px-2 py-1">Approve</button>
            <button className="text-xs btn-danger px-2 py-1">Deny</button>
          </div>
        ) : (
          <span className="text-xs text-slate-500">Resolved</span>
        )
      )
    }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl mx-auto">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <ShieldAlert className="h-8 w-8 text-warning" />
          Access Control (ABAC)
        </h2>
        <p className="text-slate-400 mt-1">Manage cross-departmental intelligence requests.</p>
      </div>

      {isLoading ? (
        <LoadingState message="Loading access requests..." />
      ) : (
        <DataTable data={requests} columns={columns} />
=======
import React, { useEffect, useState, useCallback } from 'react';
import { abacApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';

interface RequestRow {
  id: string;
  requestedCaseId: string;
  requestingOfficerId: string;
  requestingOfficerName: string;
  department: string;
  reason: string;
  status: string;
  timestamp: string;
  decisionTimestamp?: string;
}

export function AccessRequests() {
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await abacApi.getRequests();
      setRequests(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load access requests.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleApprove = async (requestId: string) => {
    setActionLoading(requestId + '-approve');
    try {
      await abacApi.approveRequest(requestId);
      await loadRequests();
    } catch (err: any) {
      setError(err.message || 'Approve failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeny = async (requestId: string) => {
    setActionLoading(requestId + '-deny');
    try {
      await abacApi.denyRequest(requestId);
      await loadRequests();
    } catch (err: any) {
      setError(err.message || 'Deny failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const statusVariant = (status: string): 'default' | 'success' | 'warning' | 'danger' => {
    const map: Record<string, 'default' | 'success' | 'warning' | 'danger'> = {
      PENDING: 'warning',
      APPROVED: 'success',
      GRANTED: 'success',
      DENIED: 'danger',
      LIMITED: 'default',
    };
    return map[status] ?? 'default';
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <ShieldAlert className="h-8 w-8 text-warning" />
            Access Control (ABAC)
          </h2>
          <p className="text-slate-400 mt-1">Manage cross-departmental intelligence access requests.</p>
        </div>
        <button
          id="refreshAccessRequestsBtn"
          onClick={loadRequests}
          disabled={isLoading}
          className="btn-secondary flex items-center gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 bg-danger/10 border border-danger/20 rounded-lg text-sm text-danger">
          {error}
        </div>
      )}

      {isLoading ? (
        <LoadingState message="Loading access requests..." />
      ) : requests.length === 0 ? (
        <div className="text-center p-12 text-slate-400">
          No access requests yet. When officers request case access, they will appear here.
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-slate-900/30">
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Request ID</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Target Case</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Requesting Officer</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Reason</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((req, idx) => (
                <tr
                  key={req.id}
                  className={`border-b border-border/50 transition-colors ${idx % 2 === 0 ? '' : 'bg-slate-900/10'}`}
                >
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">{req.id}</td>
                  <td className="px-4 py-3 font-mono text-slate-200 font-medium">{req.requestedCaseId}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-200">{req.requestingOfficerName}</div>
                    <div className="text-xs text-slate-500">{req.requestingOfficerId} • {req.department}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="max-w-xs truncate text-slate-400 text-xs" title={req.reason}>
                      {req.reason}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={statusVariant(req.status)}>{req.status}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {req.status === 'PENDING' ? (
                      <div className="flex gap-2">
                        <button
                          id={`approveBtn-${req.id}`}
                          onClick={() => handleApprove(req.id)}
                          disabled={actionLoading !== null}
                          className="text-xs btn-success px-2 py-1 disabled:opacity-50"
                        >
                          {actionLoading === req.id + '-approve' ? '...' : 'Approve'}
                        </button>
                        <button
                          id={`denyBtn-${req.id}`}
                          onClick={() => handleDeny(req.id)}
                          disabled={actionLoading !== null}
                          className="text-xs btn-danger px-2 py-1 disabled:opacity-50"
                        >
                          {actionLoading === req.id + '-deny' ? '...' : 'Deny'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Resolved {req.decisionTimestamp ? new Date(req.decisionTimestamp).toLocaleDateString() : ''}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
      )}
    </div>
  );
}
