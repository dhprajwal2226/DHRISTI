import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { Case } from '../../types';
import { DataTable } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { LoadingState } from '../../components/ui/LoadingState';
import { Search, Filter } from 'lucide-react';

export function CasesList() {
  const [cases, setCases] = useState<Case[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    async function fetchCases() {
      const data = await api.cases.getAll();
      setCases(data);
      setIsLoading(false);
    }
    fetchCases();
  }, []);

  const columns = [
    {
      header: 'Case ID',
      cell: (item: Case) => (
        <div>
          <div className="font-semibold text-slate-200">{item.id}</div>
          <div className="text-xs text-slate-500">{item.firNumber}</div>
        </div>
      )
    },
    {
      header: 'Investigation',
      cell: (item: Case) => (
        <div>
          <div className="text-sm font-medium text-slate-200">{item.title}</div>
          <div className="text-xs text-slate-400">{item.investigatingUnit}</div>
        </div>
      )
    },
    {
      header: 'Status',
      cell: (item: Case) => (
        <Badge 
          variant={item.status === 'ACTIVE' ? 'success' : item.status === 'CLOSED' ? 'default' : 'warning'}
        >
          {item.status}
        </Badge>
      )
    },
    {
      header: 'Sensitivity',
      cell: (item: Case) => {
        const variants: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'purple'> = {
          PUBLIC: 'success',
          RESTRICTED: 'warning',
          CONFIDENTIAL: 'purple',
          TOP_SECRET: 'danger'
        };
        return <Badge variant={variants[item.sensitivity]}>{item.sensitivity}</Badge>;
      }
    },
    {
      header: 'Network Intelligence',
      cell: (item: Case) => (
        <div className="flex gap-4 text-xs text-slate-400">
          <div><span className="text-slate-200 font-medium">{item.entityCount}</span> Entities</div>
          {item.nexusCount > 0 && (
            <div className="text-danger font-medium flex items-center gap-1">
              <span>{item.nexusCount}</span> Nexus
            </div>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Investigation Cases</h2>
          <p className="text-slate-400 mt-1">Manage and access authorized case files and associated intelligence.</p>
        </div>
        
        <div className="flex gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Filter cases..." 
              className="pl-9 pr-4 py-2 bg-surface border border-border rounded-md text-sm text-slate-200 focus:outline-none focus:border-intelligence-500 w-64"
            />
          </div>
          <button className="btn-secondary flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Advanced
          </button>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Retrieving case files..." />
      ) : (
        <DataTable 
          data={cases} 
          columns={columns} 
          onRowClick={(c) => navigate(`/cases/${c.id}`)} 
        />
      )}
    </div>
  );
}
