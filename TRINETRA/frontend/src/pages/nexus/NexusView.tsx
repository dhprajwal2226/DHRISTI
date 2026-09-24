import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { api } from '../../services/api';
import { Nexus } from '../../types';
import { Network, ArrowRight, ShieldAlert, FileText, Smartphone } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';

export function NexusView() {
  const [nexusList, setNexusList] = useState<Nexus[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchNexus() {
      const data = await api.cases.getNexus('all');
      setNexusList(data);
      setIsLoading(false);
    }
    fetchNexus();
  }, []);

  if (isLoading) return <LoadingState message="Analyzing cross-case relationships..." />;

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl mx-auto">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <Network className="h-8 w-8 text-intelligence-400" />
          Nexus Intelligence
        </h2>
        <p className="text-slate-400 mt-1">AI-detected overlaps and connections across multiple investigations.</p>
      </div>

      <div className="space-y-6 mt-8">
        {nexusList.map(nexus => (
          <Card key={nexus.id} className="border-l-4 border-l-danger overflow-hidden bg-gradient-to-r from-surface to-slate-900/50">
            <div className="bg-danger/10 px-6 py-3 border-b border-danger/20 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-danger" />
                <h3 className="font-bold text-danger tracking-wide">POTENTIAL NEXUS DETECTED</h3>
              </div>
              <Badge variant="danger" className="text-sm px-3 py-1 bg-danger text-white border-none">
                {nexus.confidence}% CONFIDENCE
              </Badge>
            </div>
            
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Connection Visual */}
                <div className="col-span-1 flex flex-col items-center justify-center bg-slate-950 rounded-lg p-6 border border-slate-800">
                  <Badge variant="outline" className="mb-4">{nexus.connectedCases[0]}</Badge>
                  <div className="flex flex-col items-center gap-2 text-intelligence-400 my-2">
                    <ArrowRight className="h-4 w-4 rotate-90" />
                    <div className="flex items-center gap-2 bg-intelligence-900/30 px-4 py-2 rounded-md border border-intelligence-500/30">
                      <Smartphone className="h-4 w-4" />
                      <span className="font-mono text-sm">{nexus.commonEntityId}</span>
                    </div>
                    <ArrowRight className="h-4 w-4 rotate-90" />
                  </div>
                  <Badge variant="outline" className="mt-4">{nexus.connectedCases[1]}</Badge>
                </div>

                {/* Explanation */}
                <div className="col-span-1 md:col-span-2 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">AI Reasoning</h4>
                    <p className="text-slate-200 text-lg leading-relaxed">
                      {nexus.explanation}
                    </p>
                    
                    <div className="mt-6">
                      <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Supporting Evidence</h4>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded text-sm text-slate-300">
                          <FileText className="h-4 w-4 text-primary" />
                          4 CDR Records
                        </div>
                        <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded text-sm text-slate-300">
                          <FileText className="h-4 w-4 text-success" />
                          2 Financial Records
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-8 p-4 bg-intelligence-900/20 border border-intelligence-500/30 rounded-lg flex justify-between items-center">
                    <div>
                      <span className="text-xs text-intelligence-400 font-semibold uppercase block mb-1">Recommended Action</span>
                      <span className="text-slate-200">{nexus.recommendedAction}</span>
                    </div>
                    <button className="btn-primary whitespace-nowrap">Take Action</button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {nexusList.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center text-slate-400">
              No potential nexus detected in the current data scope.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
