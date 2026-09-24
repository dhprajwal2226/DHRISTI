import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { LoadingState } from '../../components/ui/LoadingState';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Users, Search, Filter, Shield, Activity, Share2 } from 'lucide-react';
import { api } from '../../services/api';
import { Entity } from '../../types';

export function EntitiesExplorer() {
  const [entities, setEntities] = useState<Entity[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);

  useEffect(() => {
    const fetchEntities = async () => {
      try {
        const data = await api.entities.getAll();
        setEntities(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchEntities();
  }, []);

  const columns = [
    { accessorKey: 'id' as keyof Entity, header: 'Entity ID' },
    { accessorKey: 'label' as keyof Entity, header: 'Identifier / Name' },
    { 
      accessorKey: 'type' as keyof Entity, 
      header: 'Type',
      cell: (item: Entity) => <Badge variant="default">{item.type}</Badge>
    },
    { 
      accessorKey: 'confidence' as keyof Entity, 
      header: 'Confidence',
      cell: (item: Entity) => (
        <div className="flex items-center gap-2">
          <div className="w-16 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div 
              className={`h-full ${item.confidence > 90 ? 'bg-success' : item.confidence > 70 ? 'bg-warning' : 'bg-danger'}`} 
              style={{ width: `${item.confidence}%` }}
            />
          </div>
          <span className="text-xs text-slate-400">{item.confidence}%</span>
        </div>
      )
    },
    { 
      accessorKey: 'relatedCases' as keyof Entity, 
      header: 'Related Cases',
      cell: (item: Entity) => (
        <div className="flex gap-1 flex-wrap">
          {item.relatedCases.map((c: string) => <Badge key={c} variant="outline">{c}</Badge>)}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Users className="h-8 w-8 text-intelligence-400" />
            Entities Explorer
          </h2>
          <p className="text-slate-400 mt-1">Search and analyze individual entities across the intelligence network.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="md:col-span-3">
          <div className="p-4 border-b border-border flex gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search entities by name, ID, or attributes..." 
                className="w-full bg-slate-900 border border-slate-700 rounded-md pl-9 pr-4 py-2 text-sm text-slate-200 focus:outline-none focus:border-intelligence-500"
              />
            </div>
            <button className="btn-secondary flex items-center gap-2">
              <Filter className="h-4 w-4" /> Filter
            </button>
          </div>
          {loading ? (
            <div className="p-12"><LoadingState message="Scanning entity registry..." /></div>
          ) : (
            <DataTable 
              columns={columns} 
              data={entities} 
              onRowClick={(row) => setSelectedEntity(row as Entity)}
            />
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="p-4 border-b border-border">
              <h3 className="font-semibold text-white">Entity Distribution</h3>
            </div>
            <CardContent className="p-4">
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Persons</span>
                  <span className="text-white font-medium">{entities.filter(e => e.type === 'PERSON').length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Phones</span>
                  <span className="text-white font-medium">{entities.filter(e => e.type === 'PHONE').length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Organizations</span>
                  <span className="text-white font-medium">{entities.filter(e => e.type === 'ORGANIZATION').length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Locations</span>
                  <span className="text-white font-medium">{entities.filter(e => e.type === 'LOCATION').length}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal 
        isOpen={!!selectedEntity} 
        onClose={() => setSelectedEntity(null)}
        title={
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-intelligence-400" />
            <span>Entity Intelligence Dossier</span>
          </div>
        }
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setSelectedEntity(null)}>Close</button>
            <button className="btn-primary flex items-center gap-2">
              <Share2 className="w-4 h-4" /> Share Intel
            </button>
          </>
        }
      >
        {selectedEntity && (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-2xl font-bold text-white">{selectedEntity.label}</h4>
                <div className="flex items-center gap-3 mt-2">
                  <Badge variant="default">{selectedEntity.type}</Badge>
                  <span className="text-sm text-slate-400">ID: {selectedEntity.id}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm text-slate-400 uppercase tracking-wider font-medium">Confidence Score</div>
                <div className={`text-2xl font-bold mt-1 ${selectedEntity.confidence > 90 ? 'text-success' : selectedEntity.confidence > 70 ? 'text-warning' : 'text-danger'}`}>
                  {selectedEntity.confidence}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Card>
                <div className="p-4 border-b border-border bg-slate-900/50">
                  <h5 className="font-semibold text-slate-200 flex items-center gap-2">
                    <Activity className="w-4 h-4" /> Related Cases
                  </h5>
                </div>
                <CardContent className="p-4">
                  <div className="flex flex-wrap gap-2">
                    {selectedEntity.relatedCases.map(c => (
                      <Badge key={c} variant="outline">{c}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <div className="p-4 border-b border-border bg-slate-900/50">
                  <h5 className="font-semibold text-slate-200 flex items-center gap-2">
                    <Share2 className="w-4 h-4" /> Network Connections
                  </h5>
                </div>
                <CardContent className="p-4">
                  <p className="text-sm text-slate-400">
                    Querying real-time network database...
                  </p>
                </CardContent>
              </Card>
            </div>
            
            <Card>
              <div className="p-4 border-b border-border bg-slate-900/50">
                <h5 className="font-semibold text-slate-200">Recent Activity Context</h5>
              </div>
              <CardContent className="p-4">
                <p className="text-sm text-slate-300 leading-relaxed">
                  This entity has been cross-referenced against {selectedEntity.relatedCases.length} active investigations. 
                  Behavioral analysis indicates a {selectedEntity.confidence}% match with historical patterns associated with this identifier.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
