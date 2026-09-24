import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { LoadingState } from '../../components/ui/LoadingState';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Database, Search, FileText, Calendar, Link as LinkIcon, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import { Evidence } from '../../types';

export function EvidenceIntel() {
  const [evidenceList, setEvidenceList] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvidence, setSelectedEvidence] = useState<Evidence | null>(null);

  useEffect(() => {
    const fetchEvidence = async () => {
      try {
        const data = await api.evidence.getAll();
        setEvidenceList(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchEvidence();
  }, []);

  const columns = [
    { accessorKey: 'id' as keyof Evidence, header: 'Evidence ID' },
    { accessorKey: 'type' as keyof Evidence, header: 'Type' },
    { accessorKey: 'source' as keyof Evidence, header: 'Source' },
    { 
      accessorKey: 'integrityStatus' as keyof Evidence, 
      header: 'Integrity',
      cell: (item: Evidence) => <Badge variant={item.integrityStatus === 'VERIFIED' ? 'success' : 'warning'}>{item.integrityStatus}</Badge>
    },
    { 
      accessorKey: 'confidence' as keyof Evidence, 
      header: 'Confidence',
      cell: (item: Evidence) => (
        <span className={item.confidence > 90 ? 'text-success' : 'text-warning'}>{item.confidence}%</span>
      )
    },
    { accessorKey: 'caseId' as keyof Evidence, header: 'Case ID' }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Database className="h-8 w-8 text-intelligence-400" />
            Evidence Intelligence
          </h2>
          <p className="text-slate-400 mt-1">Intelligence derived from PRAMANA authorized evidence.</p>
        </div>
      </div>

      <Card>
        <div className="p-4 border-b border-border flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search evidence records..." 
              className="w-full bg-slate-900 border border-slate-700 rounded-md pl-9 pr-4 py-2 text-sm text-slate-200 focus:outline-none focus:border-intelligence-500"
            />
          </div>
        </div>
        
        {loading ? (
          <div className="p-12"><LoadingState message="Connecting to PRAMANA evidence vault..." /></div>
        ) : (
          <DataTable 
            columns={columns} 
            data={evidenceList} 
            onRowClick={(row) => setSelectedEvidence(row as Evidence)}
          />
        )}
      </Card>

      <Modal
        isOpen={!!selectedEvidence}
        onClose={() => setSelectedEvidence(null)}
        title={
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-intelligence-400" />
            <span>Evidence Record Detail</span>
          </div>
        }
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setSelectedEvidence(null)}>Close</button>
            <button className="btn-primary flex items-center gap-2">
              <LinkIcon className="w-4 h-4" /> Run Network Cross-Match
            </button>
          </>
        }
      >
        {selectedEvidence && (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-2xl font-bold text-white mb-2">Evidence {selectedEvidence.id}</h4>
                <div className="flex gap-2">
                  <Badge variant="default">{selectedEvidence.type}</Badge>
                  <Badge variant={selectedEvidence.integrityStatus === 'VERIFIED' ? 'success' : 'warning'}>{selectedEvidence.integrityStatus}</Badge>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm text-slate-400 font-medium">Related Case</div>
                <div className="text-lg font-bold text-intelligence-400">{selectedEvidence.caseId}</div>
              </div>
            </div>

            <Card>
              <div className="p-4 border-b border-border bg-slate-900/50">
                <h5 className="font-semibold text-slate-200">Analysis Output</h5>
              </div>
              <CardContent className="p-4">
                <p className="text-slate-300 leading-relaxed font-mono text-sm whitespace-pre-wrap">
                  {selectedEvidence.extractedInfo}
                </p>
                <div className="mt-4 flex gap-4">
                  <div>
                    <span className="text-slate-500 text-sm">Source:</span>
                    <span className="text-slate-300 text-sm ml-2 font-mono">{selectedEvidence.source}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-sm">Extracted Entities:</span>
                    <span className="text-slate-300 text-sm ml-2">{selectedEvidence.relatedEntityIds.length} items</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 gap-4">
              <Card>
                <div className="p-4 border-b border-border bg-slate-900/50">
                  <h5 className="font-semibold text-slate-200 flex items-center gap-2">
                    <Calendar className="w-4 h-4" /> Temporal Data
                  </h5>
                </div>
                <CardContent className="p-4">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-400 text-sm">Date Logged</span>
                      <span className="text-white text-sm">{new Date(selectedEvidence.timestamp).toLocaleString()}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <div className="p-4 border-b border-border bg-slate-900/50">
                  <h5 className="font-semibold text-slate-200 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" /> Analysis Status
                  </h5>
                </div>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-warning animate-pulse" />
                      <span className="text-slate-300 text-sm">Pending AI Cross-Match</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 text-xs uppercase block">Confidence</span>
                      <span className={selectedEvidence.confidence > 90 ? 'text-success font-bold' : 'text-warning font-bold'}>
                        {selectedEvidence.confidence}%
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
            
            {selectedEvidence.extractedInfo && (
              <Card>
                <div className="p-4 border-b border-border bg-slate-900/50">
                  <h5 className="font-semibold text-slate-200 flex items-center gap-2">
                    <Database className="w-4 h-4" /> Related Entities
                  </h5>
                </div>
                <CardContent className="p-4">
                  <div className="flex flex-wrap gap-2">
                    {selectedEvidence.relatedEntityIds.map((id: string) => (
                      <Badge key={id} variant="outline">{id}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
