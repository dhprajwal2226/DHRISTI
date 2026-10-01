import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { AuditLog } from '../../types';
import { DataTable } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { History, ShieldCheck } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';

export function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadLogs() {
      const data = await api.audit.getLogs();
      setLogs(data);
      setIsLoading(false);
    }
    loadLogs();
  }, []);

  const columns = [
    {
      header: 'Timestamp',
      cell: (item: AuditLog) => (
        <span className="font-mono text-xs text-slate-400">
          {new Date(item.timestamp).toLocaleString()}
        </span>
      )
    },
    {
      header: 'Officer',
      cell: (item: AuditLog) => (
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-intelligence-500" />
          <span className="text-slate-200">{item.officerName}</span>
          <span className="text-xs text-slate-500 font-mono">({item.officerId})</span>
        </div>
      )
    },
    {
      header: 'Action',
      accessorKey: 'action' as keyof AuditLog
    },
    {
      header: 'Resource',
      cell: (item: AuditLog) => <span className="text-slate-300 font-mono text-sm">{item.resource}</span>
    },
    {
      header: 'Result',
      cell: (item: AuditLog) => {
        const variants: Record<string, 'default' | 'success' | 'warning' | 'danger'> = {
          ALLOWED: 'success',
          DENIED: 'danger',
          PENDING: 'warning'
        };
        return <Badge variant={variants[item.decision]}>{item.decision}</Badge>;
      }
    },
    {
      header: 'IP Context',
      cell: (item: AuditLog) => <span className="font-mono text-xs text-slate-500">{item.ipAddress}</span>
    }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-7xl mx-auto">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <History className="h-8 w-8 text-slate-400" />
          Forensic Audit Logs
        </h2>
        <p className="text-slate-400 mt-1">Immutable record of all system access and intelligence queries.</p>
      </div>

      {isLoading ? (
        <LoadingState message="Retrieving audit records..." />
      ) : (
        <DataTable data={logs} columns={columns} />
      )}
    </div>
  );
}
