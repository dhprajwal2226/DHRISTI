import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { Case } from '../../types';
import { DataTable } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { LoadingState } from '../../components/ui/LoadingState';
import { Search, Filter, Plus } from 'lucide-react';
export function CasesList() {
  const [cases, setCases] = useState<Case[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddCase, setShowAddCase] = useState(false);
  const [newCase, setNewCase] = useState({
  officer_id: 'OFF-001',
  officer_name: 'Arjun Kumar',
  case_id: '',
  fir_number: '',
  title: '',
  status: 'ACTIVE',
  investigating_unit: '',
  sensitivity: 'CONFIDENTIAL',
  description: ''
});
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

<button
  onClick={() => setShowAddCase(true)}
  className="btn-primary flex items-center gap-2"
>
  <Plus className="h-4 w-4" />
  Add Case
</button>
        </div>
      </div>
      {showAddCase && (
  <div className="bg-surface border border-border rounded-lg p-6">
    <h3 className="text-xl font-semibold text-white mb-4">
      Create New Case
    </h3>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <select
  value={newCase.officer_id}
  onChange={(e) => {
    const officers: Record<string, string> = {
      'OFF-001': 'Arjun Kumar',
      'OFF-002': 'Priya Sharma',
      'OFF-003': 'Rahul Verma'
    };

    setNewCase({
      ...newCase,
      officer_id: e.target.value,
      officer_name: officers[e.target.value]
    });
  }}
  className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200"
>
  <option value="OFF-001">Arjun Kumar</option>
  <option value="OFF-002">Priya Sharma</option>
  <option value="OFF-003">Rahul Verma</option>
</select>

      <input
        type="text"
        placeholder="Case ID"
        value={newCase.case_id}
        onChange={(e) =>
          setNewCase({ ...newCase, case_id: e.target.value })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
      />

      <input
        type="text"
        placeholder="FIR Number"
        value={newCase.fir_number}
        onChange={(e) =>
          setNewCase({ ...newCase, fir_number: e.target.value })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
      />

      <input
        type="text"
        placeholder="Case Title"
        value={newCase.title}
        onChange={(e) =>
          setNewCase({ ...newCase, title: e.target.value })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
      />

      <input
        type="text"
        placeholder="Investigating Unit"
        value={newCase.investigating_unit}
        onChange={(e) =>
          setNewCase({
            ...newCase,
            investigating_unit: e.target.value
          })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
      />

      <select
        value={newCase.status}
        onChange={(e) =>
          setNewCase({ ...newCase, status: e.target.value })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
      >
        <option value="ACTIVE">ACTIVE</option>
        <option value="CLOSED">CLOSED</option>
      </select>

      <select
        value={newCase.sensitivity}
        onChange={(e) =>
          setNewCase({ ...newCase, sensitivity: e.target.value })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
      >
        <option value="PUBLIC">PUBLIC</option>
        <option value="RESTRICTED">RESTRICTED</option>
        <option value="CONFIDENTIAL">CONFIDENTIAL</option>
        <option value="TOP_SECRET">TOP_SECRET</option>
      </select>

      <textarea
        placeholder="Case Description"
        value={newCase.description}
        onChange={(e) =>
          setNewCase({ ...newCase, description: e.target.value })
        }
        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-slate-200 placeholder:text-slate-500"
        rows={4}
      />
      <div className="flex gap-3 mt-4">
  <button
  type="button"
  onClick={async () => {
    try {
      await api.cases.create(newCase);

      alert('Case created successfully');

      setShowAddCase(false);

      setNewCase({
        officer_id: 'OFF-001',
        officer_name: 'Arjun Kumar',
        case_id: '',
        fir_number: '',
        title: '',
        status: 'ACTIVE',
        investigating_unit: '',
        sensitivity: 'CONFIDENTIAL',
        description: ''
      });

      const data = await api.cases.getAll();
      setCases(data);

    } catch (error) {
      console.error(error);
      alert('Failed to create case');
    }
  }}
  className="btn-primary"
>
  Create Case
</button>
</div>

    </div>
  </div>
)}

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
