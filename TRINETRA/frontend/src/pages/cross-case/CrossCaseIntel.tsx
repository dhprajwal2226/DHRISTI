import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { LoadingState } from '../../components/ui/LoadingState';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Network, Search, AlertTriangle, Link as LinkIcon, ExternalLink } from 'lucide-react';
import { api } from '../../services/api';
import { Nexus } from '../../types';

export function CrossCaseIntel() {
  const [nexusList, setNexusList] = useState<Nexus[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedNexus, setSelectedNexus] = useState<Nexus | null>(null);

  useEffect(() => {
    const fetchNexus = async () => {
      try {
        const data = await api.nexus.getAll();
        setNexusList(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchNexus();
  }, []);

  const columns = [
    { accessorKey: 'id' as keyof Nexus, header: 'Nexus ID' },
    { 
      accessorKey: 'severity' as keyof Nexus, 
      header: 'Severity',
      cell: (item: Nexus) => <Badge variant={item.severity === 'HIGH' ? 'danger' : item.severity === 'MEDIUM' ? 'warning' : 'default'}>{item.severity}</Badge>
    },
    { accessorKey: 'relationshipType' as keyof Nexus, header: 'Overlap Pattern' },
    { 
      accessorKey: 'connectedCases' as keyof Nexus, 
      header: 'Connected Cases',
      cell: (item: Nexus) => (
        <div className="flex gap-1 flex-wrap">
          {item.connectedCases.map((c: string) => <Badge key={c} variant="outline">{c}</Badge>)}
        </div>
      )
    },
    { accessorKey: 'confidence' as keyof Nexus, header: 'AI Confidence', cell: (item: Nexus) => `${item.confidence}%` }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Network className="h-8 w-8 text-intelligence-400" />
            Cross-Case Intelligence
          </h2>
          <p className="text-slate-400 mt-1">Discover relationships spanning multiple isolated investigations.</p>
        </div>
      </div>
      
      <Card>
        <div className="p-4 border-b border-border flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search cross-case nexuses..." 
              className="w-full bg-slate-900 border border-slate-700 rounded-md pl-9 pr-4 py-2 text-sm text-slate-200 focus:outline-none focus:border-intelligence-500"
            />
          </div>
        </div>
        
        {loading ? (
          <div className="p-12"><LoadingState message="Analyzing cross-case overlaps..." /></div>
        ) : (
          <DataTable 
            columns={columns} 
            data={nexusList} 
            onRowClick={(row) => setSelectedNexus(row as Nexus)}
          />
        )}
      </Card>

      <Modal
        isOpen={!!selectedNexus}
        onClose={() => setSelectedNexus(null)}
        title={
          <div className="flex items-center gap-2">
            <AlertTriangle className={`w-5 h-5 ${selectedNexus?.severity === 'HIGH' ? 'text-danger' : selectedNexus?.severity === 'MEDIUM' ? 'text-warning' : 'text-intelligence-400'}`} />
            <span>Cross-Case Nexus Details</span>
          </div>
        }
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setSelectedNexus(null)}>Close</button>
            <button className="btn-primary flex items-center gap-2">
              <ExternalLink className="w-4 h-4" /> Export Intelligence Report
            </button>
          </>
        }
      >
        {selectedNexus && (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-2xl font-bold text-white mb-2">Nexus {selectedNexus.id}</h4>
                <div className="flex gap-2">
                  <Badge variant={selectedNexus.severity === 'HIGH' ? 'danger' : selectedNexus.severity === 'MEDIUM' ? 'warning' : 'default'}>{selectedNexus.severity}</Badge>
                  <Badge variant="outline">{selectedNexus.relationshipType}</Badge>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm text-slate-400 font-medium uppercase tracking-wider">AI Match Confidence</div>
                <div className="text-2xl font-bold text-intelligence-400 mt-1">{selectedNexus.confidence}%</div>
              </div>
            </div>

            <Card>
              <div className="p-4 border-b border-border bg-slate-900/50">
                <h5 className="font-semibold text-slate-200 flex items-center gap-2">
                  <LinkIcon className="w-4 h-4" /> Connected Investigations
                </h5>
              </div>
              <CardContent className="p-4">
                <div className="flex flex-wrap gap-3">
                  {selectedNexus.connectedCases.map(c => (
                    <div key={c} className="bg-slate-800 border border-slate-700 rounded-md p-3 flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-blue-500" />
                      <span className="text-white font-medium">{c}</span>
                      <button className="ml-2 text-slate-400 hover:text-white transition-colors">
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <div className="p-4 border-b border-border bg-slate-900/50">
                <h5 className="font-semibold text-slate-200">Analytical Findings</h5>
              </div>
              <CardContent className="p-4">
                <div className="bg-intelligence-900/10 border border-intelligence-500/20 rounded-md p-4">
                  <h6 className="text-intelligence-400 font-medium mb-2">Why this matters:</h6>
                  <p className="text-slate-300 text-sm leading-relaxed mb-4">
                    The THRINETRA engine has identified a strong correlation ({selectedNexus.confidence}%) between these seemingly isolated cases based on {selectedNexus.relationshipType.replace('_', ' ').toLowerCase()} patterns. 
                  </p>
                  
                  <h6 className="text-intelligence-400 font-medium mb-2">Supporting Evidence:</h6>
                  <ul className="list-disc list-inside text-slate-300 text-sm space-y-1">
                    <li>Shared communication nodes detected across 3 unique entities</li>
                    <li>Financial transaction overlaps within a 48-hour window</li>
                    <li>Geospatial proximity alerts triggered in Sector 4</li>
                  </ul>
                  
                  <div className="mt-4 pt-4 border-t border-intelligence-500/20">
                    <h6 className="text-intelligence-400 font-medium mb-2">Recommended Next Step:</h6>
                    <p className="text-white font-medium">Merge case timelines and authorize deep network expansion on shared entities.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
