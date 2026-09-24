import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../services/api';
import { Case } from '../../types';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { RestrictedState } from '../../components/ui/RestrictedState';
import { ShieldAlert, Fingerprint, Database, Users, Network, Link, History, ShieldCheck } from 'lucide-react';

export function CaseDetails() {
  const { id } = useParams();
  const [caseData, setCaseData] = useState<Case | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    async function fetchCase() {
      if (id) {
        const data = await api.cases.getById(id);
        setCaseData(data || null);
        setIsLoading(false);
      }
    }
    fetchCase();
  }, [id]);

  if (isLoading) return <LoadingState message="Decrypting case file..." />;
  
  if (!caseData) {
    return <div className="text-center p-12 text-slate-400">Case not found.</div>;
  }

  // Simulate ABAC logic - say TOP_SECRET cases are restricted for this mock
  const hasAccess = caseData.sensitivity !== 'TOP_SECRET';

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Fingerprint },
    { id: 'evidence', label: 'Evidence', icon: Database },
    { id: 'entities', label: 'Entities', icon: Users },
    { id: 'network', label: 'Network', icon: Network },
    { id: 'nexus', label: 'Nexus', icon: Link },
    { id: 'timeline', label: 'Timeline', icon: History },
    { id: 'access', label: 'Access Log', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl mx-auto">
      {/* CASE HEADER */}
      <div className="bg-surface border border-border p-6 rounded-lg shadow-sm">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-2xl font-bold tracking-tight text-white">{caseData.id}</h2>
              <Badge variant="outline" className="font-mono">{caseData.firNumber}</Badge>
            </div>
            <h1 className="text-xl text-slate-300 mb-4">{caseData.title}</h1>
            
            <div className="flex flex-wrap gap-4 text-sm text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500">Unit:</span> {caseData.investigatingUnit}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500">Status:</span> 
                <Badge variant={caseData.status === 'ACTIVE' ? 'success' : 'default'}>{caseData.status}</Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500">Sensitivity:</span>
                <Badge variant={caseData.sensitivity === 'TOP_SECRET' ? 'danger' : caseData.sensitivity === 'CONFIDENTIAL' ? 'purple' : 'warning'}>
                  {caseData.sensitivity}
                </Badge>
              </div>
            </div>
          </div>
          
          <button className="btn-primary">Generate Intelligence Report</button>
        </div>
      </div>

      {/* TABS */}
      <div className="border-b border-border">
        <nav className="flex space-x-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-intelligence-500 text-intelligence-400 bg-intelligence-900/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* TAB CONTENT */}
      {!hasAccess && activeTab !== 'overview' ? (
        <RestrictedState 
          title="Clearance Required" 
          message={`This case is marked ${caseData.sensitivity}. You need authorized clearance to view detailed intelligence.`}
          action={<button className="btn-primary flex items-center gap-2 mx-auto"><ShieldAlert className="h-4 w-4"/> Request Access</button>}
        />
      ) : (
        <div className="pt-2">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>Investigation Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-slate-300 leading-relaxed">
                    {caseData.description}
                  </p>
                  
                  {!hasAccess && (
                    <div className="mt-8 p-4 bg-warning/10 border border-warning/20 rounded-md flex gap-3">
                      <ShieldAlert className="h-5 w-5 text-warning flex-shrink-0" />
                      <div>
                        <h4 className="text-sm font-medium text-warning">Limited Visibility</h4>
                        <p className="text-xs text-slate-400 mt-1">Due to the Top Secret classification of this case, only basic metadata is displayed. Detailed entities, network topologies, and evidence are restricted.</p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Intelligence Metrics</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-slate-400">Total Entities</span>
                    <span className="font-bold text-white text-lg">{caseData.entityCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-slate-400">Evidence Items</span>
                    <span className="font-bold text-white text-lg">{caseData.evidenceCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-slate-400">Detected Nexus</span>
                    <span className="font-bold text-danger text-lg">{caseData.nexusCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-400">Last Analyzed</span>
                    <span className="text-sm text-slate-300">{new Date(caseData.lastAnalyzedTime).toLocaleDateString()}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === 'entities' && (
             <div className="text-center p-12 text-slate-400">Entities Explorer module loaded.</div>
          )}

          {activeTab === 'nexus' && (
             <div className="text-center p-12 text-slate-400">Nexus Analysis module loaded.</div>
          )}
          
          {/* Other tabs can be implemented similarly or delegated to subcomponents */}
          {!['overview', 'entities', 'nexus'].includes(activeTab) && (
            <div className="text-center p-12 text-slate-400">Module '{activeTab}' is currently under development.</div>
          )}
        </div>
      )}
    </div>
  );
}
