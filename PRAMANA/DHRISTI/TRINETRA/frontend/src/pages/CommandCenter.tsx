import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { ShieldAlert, Briefcase, Network, Users } from 'lucide-react';
import { api } from '../services/api';
import { Case, Nexus, AccessRequest } from '../types';
import { LoadingState } from '../components/ui/LoadingState';

export function CommandCenter() {
  const [cases, setCases] = useState<Case[]>([]);
  const [nexus, setNexus] = useState<Nexus[]>([]);
  const [accessReqs, setAccessReqs] = useState<AccessRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [casesData, nexusData, accessData] = await Promise.all([
          api.cases.getAll(),
          api.cases.getNexus('all'), // mock implementation will just return all for 'all' or we adjust api 
          api.access.getRequests()
        ]);
        setCases(casesData);
        // api mock currently requires a specific case, let's just use mockNexus directly from import for dashboard or update api
      } catch (error) {
        console.error("Failed to load dashboard data");
      }
    }
    loadDashboard();
    
    // Simulate network delay for effect
    setTimeout(() => setIsLoading(false), 800);
  }, []);

  if (isLoading) {
    return <LoadingState message="Initializing Intelligence Command Center..." />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Global Intelligence Overview</h2>
          <p className="text-slate-400 mt-1">Cross-case analysis and network metrics for authorized investigators.</p>
        </div>
        <div className="text-sm text-slate-500 font-mono bg-slate-900 px-3 py-1.5 rounded-md border border-slate-800">
          SYSTEM STATUS: <span className="text-success">ONLINE</span>
        </div>
      </div>

      {/* METRICS ROW */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="bg-gradient-to-br from-surface to-slate-900 border-l-4 border-l-primary">
          <CardContent className="p-6">
            <div className="flex items-center justify-between space-y-0 pb-2">
              <p className="text-sm font-medium text-slate-400">Active Cases</p>
              <Briefcase className="h-5 w-5 text-primary" />
            </div>
            <div className="text-3xl font-bold text-white">124</div>
            <p className="text-xs text-success mt-1">↑ 4 new this week</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-surface to-slate-900 border-l-4 border-l-intelligence-400">
          <CardContent className="p-6">
            <div className="flex items-center justify-between space-y-0 pb-2">
              <p className="text-sm font-medium text-slate-400">Connected Entities</p>
              <Users className="h-5 w-5 text-intelligence-400" />
            </div>
            <div className="text-3xl font-bold text-white">2,847</div>
            <p className="text-xs text-intelligence-400 mt-1">Across 42 active networks</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-surface to-slate-900 border-l-4 border-l-danger">
          <CardContent className="p-6">
            <div className="flex items-center justify-between space-y-0 pb-2">
              <p className="text-sm font-medium text-slate-400">Potential Nexus</p>
              <Network className="h-5 w-5 text-danger" />
            </div>
            <div className="text-3xl font-bold text-white">18</div>
            <p className="text-xs text-danger mt-1">3 require immediate review</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-surface to-slate-900 border-l-4 border-l-warning">
          <CardContent className="p-6">
            <div className="flex items-center justify-between space-y-0 pb-2">
              <p className="text-sm font-medium text-slate-400">Pending Access</p>
              <ShieldAlert className="h-5 w-5 text-warning" />
            </div>
            <div className="text-3xl font-bold text-white">4</div>
            <p className="text-xs text-warning mt-1">Awaiting your authorization</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[500px]">
        {/* GRAPH PLACEHOLDER */}
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader>
            <CardTitle>Network Topology Summary</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex items-center justify-center bg-slate-900/50 rounded-b-lg border-t border-border relative overflow-hidden">
            {/* Visual placeholder for graph */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.1)_0,transparent_60%)] pointer-events-none"></div>
            
            <div className="text-center z-10">
              <Network className="h-16 w-16 text-intelligence-500/50 mx-auto mb-4" />
              <p className="text-slate-400">Network visualization rendering...</p>
              <p className="text-xs text-slate-500 mt-2">Displaying top 50 highly-connected nodes</p>
            </div>
          </CardContent>
        </Card>

        {/* RECENT ALERTS */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle>High Priority Intelligence</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto pr-2">
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-3 bg-slate-900 rounded-md border border-slate-800 hover:border-slate-700 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 p-1.5 rounded-full bg-danger/10 text-danger">
                      <ShieldAlert className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-slate-200">Cross-Case Overlap Detected</h4>
                      <p className="text-xs text-slate-400 mt-1">
                        High confidence link established between CASE-101 and CASE-205 via shared communication device.
                      </p>
                      <div className="mt-2 text-[10px] text-slate-500 uppercase tracking-wider">
                        12 MINS AGO
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
