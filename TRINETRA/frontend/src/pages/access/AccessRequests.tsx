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
      )}
    </div>
  );
}
