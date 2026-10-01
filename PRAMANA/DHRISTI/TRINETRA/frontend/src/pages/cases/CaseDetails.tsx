import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
<<<<<<< HEAD
import { api } from '../../services/api';
import { Case } from '../../types';
=======
import { abacApi } from '../../services/api';
import { AbacResponse, Officer, RealCasePayload } from '../../types';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { RestrictedState } from '../../components/ui/RestrictedState';
<<<<<<< HEAD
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
=======
import { ShieldAlert, Fingerprint, Database, Users, Network, Link, History, ShieldCheck, AlertCircle, Send, FileText, Phone, Car, MapPin, Banknote, Camera, MessageSquare } from 'lucide-react';

interface CaseDetailsProps {
  officer: Officer;
}

export function CaseDetails({ officer }: CaseDetailsProps) {
  const { id } = useParams<{ id: string }>();
  const [abacResponse, setAbacResponse] = useState<AbacResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Request access state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestReason, setRequestReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestSubmitted, setRequestSubmitted] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchCase() {
      if (!id) return;
      setIsLoading(true);
      setAbacResponse(null);
      setFetchError(null);
      setRequestSubmitted(false);
      setShowRequestForm(false);
      try {
        const response = await abacApi.getCaseAccess(id, officer.officer_id);
        setAbacResponse(response);
      } catch (err: any) {
        setFetchError(err.message || 'Failed to check case access.');
      } finally {
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
        setIsLoading(false);
      }
    }
    fetchCase();
<<<<<<< HEAD
  }, [id]);

  if (isLoading) return <LoadingState message="Decrypting case file..." />;
  
  if (!caseData) {
    return <div className="text-center p-12 text-slate-400">Case not found.</div>;
  }

  // Simulate ABAC logic - say TOP_SECRET cases are restricted for this mock
  const hasAccess = caseData.sensitivity !== 'TOP_SECRET';
=======
  }, [id, officer.officer_id]);

  const handleRequestAccess = async () => {
    if (!id || !requestReason.trim()) return;
    setIsSubmitting(true);
    setRequestError(null);
    try {
      await abacApi.requestAccess(id, officer.officer_id, requestReason.trim());
      setRequestSubmitted(true);
      setShowRequestForm(false);
    } catch (err: any) {
      setRequestError(err.message || 'Failed to submit access request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) return <LoadingState message="Checking case access..." />;

  if (fetchError) {
    return (
      <div className="flex items-start gap-3 p-6 bg-danger/10 border border-danger/20 rounded-lg max-w-2xl mx-auto mt-8">
        <AlertCircle className="h-5 w-5 text-danger flex-shrink-0 mt-0.5" />
        <div>
          <h4 className="font-medium text-danger">Access Error</h4>
          <p className="text-sm text-slate-400 mt-1">{fetchError}</p>
        </div>
      </div>
    );
  }

  if (!abacResponse) return null;

  // ── REQUEST_ACCESS decision ──────────────────────────────────────────────────
  if (abacResponse.decision === 'REQUEST_ACCESS') {
    return (
      <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl mx-auto">
        <RestrictedState
          title="Access Restricted"
          message={`Your officer ID (${officer.officer_id}) is not authorised to view this sensitive case (${abacResponse.case_id}).`}
          action={
            requestSubmitted ? (
              <div className="flex items-center gap-2 text-success text-sm font-medium bg-success/10 border border-success/20 px-4 py-2 rounded-lg">
                <ShieldCheck className="h-4 w-4" />
                Access request submitted. Awaiting approval.
              </div>
            ) : showRequestForm ? (
              <div className="w-full max-w-md space-y-3">
                <textarea
                  id="accessRequestReason"
                  placeholder="State your reason for requesting access to this case..."
                  value={requestReason}
                  onChange={e => setRequestReason(e.target.value)}
                  rows={3}
                  className="w-full bg-slate-900/60 border border-slate-700 rounded-lg px-4 py-3 text-slate-100 text-sm placeholder:text-slate-600 focus:outline-none focus:border-intelligence-500 resize-none"
                />
                {requestError && (
                  <p className="text-xs text-danger">{requestError}</p>
                )}
                <div className="flex gap-2 justify-center">
                  <button
                    id="submitAccessRequestBtn"
                    onClick={handleRequestAccess}
                    disabled={isSubmitting || !requestReason.trim()}
                    className="btn-primary flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Submit Request
                  </button>
                  <button
                    onClick={() => setShowRequestForm(false)}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                id="requestAccessBtn"
                onClick={() => setShowRequestForm(true)}
                className="btn-primary flex items-center gap-2 mx-auto"
              >
                <ShieldAlert className="h-4 w-4" />
                Request Access
              </button>
            )
          }
        />
      </div>
    );
  }

  // ── FULL_ACCESS or METADATA_ONLY ────────────────────────────────────────────
  const casePayload = abacResponse.case as RealCasePayload;
  const isMetadataOnly = abacResponse.decision === 'METADATA_ONLY';
  const caseDetails = casePayload?.case_details;

  const caseId = caseDetails?.case_id || abacResponse.case_id;
  const sensitivity = casePayload?.sensitivity || '—';
  const status = casePayload?.abac_status || '—';
  const incidentType = caseDetails?.incident_type || '—';
  const incidentTime = caseDetails?.incident_time || '';
  const description = caseDetails?.description || '';
  const locationId = caseDetails?.location_id || '—';

  // Counts for Intelligence Metrics (derived from real data)
  const personCount = casePayload?.persons?.length ?? 0;
  const phoneCount = casePayload?.phones?.length ?? 0;
  const vehicleCount = casePayload?.vehicles?.length ?? 0;
  const entityCount = personCount + phoneCount + vehicleCount;
  const firCount = casePayload?.fir_reports?.length ?? 0;
  const cdrCount = casePayload?.cdr?.length ?? 0;
  const cctvCount = casePayload?.cctv_events?.length ?? 0;
  const txnCount = casePayload?.financial_transactions?.length ?? 0;
  const stmtCount = casePayload?.statements?.length ?? 0;
  const evidenceCount = firCount + cdrCount + cctvCount + txnCount + stmtCount;
  const locationCount = casePayload?.locations?.length ?? 0;
  const accountCount = casePayload?.accounts?.length ?? 0;

  const sensitivityVariant = (s: string) => {
    if (s === 'SENSITIVE' || s === 'TOP_SECRET') return 'danger';
    if (s === 'CONFIDENTIAL') return 'purple';
    return 'warning';
  };
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Fingerprint },
    { id: 'evidence', label: 'Evidence', icon: Database },
    { id: 'entities', label: 'Entities', icon: Users },
    { id: 'network', label: 'Network', icon: Network },
    { id: 'nexus', label: 'Nexus', icon: Link },
    { id: 'timeline', label: 'Timeline', icon: History },
    { id: 'access', label: 'Access Log', icon: ShieldCheck },
  ];

<<<<<<< HEAD
=======
  const formatDate = (ts: string) => {
    if (!ts) return '—';
    try {
      return new Date(ts).toLocaleString();
    } catch {
      return ts;
    }
  };

  // ── Build timeline events from all timestamped data ──────────────────────────
  const buildTimeline = () => {
    const events: { time: string; type: string; description: string }[] = [];
    if (caseDetails?.incident_time) {
      events.push({ time: caseDetails.incident_time, type: 'Incident', description: description || 'Case incident reported' });
    }
    casePayload?.fir_reports?.forEach(f => {
      events.push({ time: f.report_time, type: 'FIR Filed', description: `${f.fir_id} — Report filed (${f.text_file})` });
    });
    casePayload?.cctv_events?.forEach(c => {
      events.push({ time: c.timestamp, type: 'CCTV', description: `${c.cctv_event_id} — ${c.event_type} at ${c.location_id || '?'}${c.vehicle_id ? ` [${c.vehicle_id}]` : ''}${c.person_id ? ` [${c.person_id}]` : ''}` });
    });
    casePayload?.cdr?.forEach(c => {
      events.push({ time: c.timestamp, type: 'CDR', description: `${c.cdr_id} — ${c.caller_phone_id} → ${c.receiver_phone_id} (${c.duration_seconds}s)` });
    });
    casePayload?.financial_transactions?.forEach(t => {
      events.push({ time: t.timestamp, type: 'Transaction', description: `${t.transaction_id} — ${t.from_account} → ${t.to_account} (₹${parseFloat(t.amount).toLocaleString()})` });
    });
    casePayload?.statements?.forEach(s => {
      events.push({ time: s.timestamp, type: 'Statement', description: `${s.statement_id} by ${s.person_id}` });
    });
    events.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    return events;
  };

  const typeColors: Record<string, string> = {
    'Incident': 'text-danger',
    'FIR Filed': 'text-orange-400',
    'CCTV': 'text-blue-400',
    'CDR': 'text-cyan-400',
    'Transaction': 'text-emerald-400',
    'Statement': 'text-purple-400',
  };

>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl mx-auto">
      {/* CASE HEADER */}
      <div className="bg-surface border border-border p-6 rounded-lg shadow-sm">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3 mb-2">
<<<<<<< HEAD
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

=======
              <h2 className="text-2xl font-bold tracking-tight text-white">{caseId}</h2>
              {/* ABAC access level badge */}
              <Badge variant={isMetadataOnly ? 'warning' : 'success'}>
                {isMetadataOnly ? 'METADATA ONLY' : 'FULL ACCESS'}
              </Badge>
            </div>
            <h1 className="text-xl text-slate-300 mb-4 capitalize">
              {incidentType.replace(/_/g, ' ')}
            </h1>
            
            <div className="flex flex-wrap gap-4 text-sm text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500">Location:</span> {locationId}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500">Status:</span> 
                <Badge variant={status === 'ACTIVE' ? 'success' : 'default'}>{status}</Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500">Sensitivity:</span>
                <Badge variant={sensitivityVariant(sensitivity)}>
                  {sensitivity}
                </Badge>
              </div>
              {incidentTime && (
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-500">Incident Time:</span> {formatDate(incidentTime)}
                </div>
              )}
              {casePayload?.assigned_officer_id && (
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-500">Assigned Officer:</span> {casePayload.assigned_officer_id}
                </div>
              )}
            </div>
          </div>
          
          {!isMetadataOnly && (
            <button className="btn-primary">Generate Intelligence Report</button>
          )}
        </div>
      </div>

      {/* METADATA_ONLY notice banner */}
      {isMetadataOnly && (
        <div className="flex items-start gap-3 p-4 bg-warning/10 border border-warning/20 rounded-lg">
          <ShieldAlert className="h-5 w-5 text-warning flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-medium text-warning">Limited Visibility — Metadata Only</h4>
            <p className="text-xs text-slate-400 mt-1">
              {abacResponse.message}
            </p>
          </div>
        </div>
      )}

>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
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
<<<<<<< HEAD
      {!hasAccess && activeTab !== 'overview' ? (
        <RestrictedState 
          title="Clearance Required" 
          message={`This case is marked ${caseData.sensitivity}. You need authorized clearance to view detailed intelligence.`}
          action={<button className="btn-primary flex items-center gap-2 mx-auto"><ShieldAlert className="h-4 w-4"/> Request Access</button>}
        />
      ) : (
        <div className="pt-2">
=======
      {isMetadataOnly && activeTab !== 'overview' ? (
        <RestrictedState 
          title="Clearance Required" 
          message={`This case is ${sensitivity}. Only metadata is permitted for your officer level. Request full access from the assigned officer.`}
          action={null}
        />
      ) : (
        <div className="pt-2">
          {/* ═══════════════════ OVERVIEW TAB ═══════════════════ */}
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>Investigation Summary</CardTitle>
                </CardHeader>
                <CardContent>
<<<<<<< HEAD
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
=======
                  {isMetadataOnly ? (
                    <div className="space-y-4 bg-slate-900/50 p-4 rounded-lg border border-slate-800">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-300">
                        <div><span className="font-medium text-slate-500">Case ID:</span> {caseId}</div>
                        <div><span className="font-medium text-slate-500">Incident Type:</span> <span className="capitalize">{incidentType.replace(/_/g, ' ')}</span></div>
                        <div><span className="font-medium text-slate-500">Location:</span> {locationId}</div>
                        <div><span className="font-medium text-slate-500">Status:</span> {status}</div>
                        <div><span className="font-medium text-slate-500">Sensitivity:</span> {sensitivity}</div>
                        <div><span className="font-medium text-slate-500">Incident Time:</span> {formatDate(incidentTime)}</div>
                      </div>
                      <div className="pt-4 border-t border-slate-800">
                        <h4 className="font-medium text-slate-400 mb-2">Case Overview</h4>
                        <p className="text-slate-300 leading-relaxed text-sm">
                          {description || 'No description available.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-slate-300 leading-relaxed">
                        {description || 'No description available.'}
                      </p>
                      {casePayload?.statements && casePayload.statements.length > 0 && (
                        <div className="mt-4">
                          <h4 className="text-sm font-medium text-slate-400 mb-2 flex items-center gap-2">
                            <MessageSquare className="h-4 w-4" /> Witness Statements ({stmtCount})
                          </h4>
                          <div className="space-y-2">
                            {casePayload.statements.map(stmt => (
                              <div key={stmt.statement_id} className="bg-slate-900/50 border border-slate-800 rounded-lg p-3">
                                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                                  <Badge variant="outline" className="font-mono text-xs">{stmt.statement_id}</Badge>
                                  <span>{stmt.person_id}</span>
                                  <span>•</span>
                                  <span>{formatDate(stmt.timestamp)}</span>
                                </div>
                                <p className="text-sm text-slate-300 italic">"{stmt.text}"</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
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
<<<<<<< HEAD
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
=======
                    <span className="font-bold text-white text-lg">{isMetadataOnly ? '—' : entityCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-slate-400">Evidence Items</span>
                    <span className="font-bold text-white text-lg">{isMetadataOnly ? '—' : evidenceCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-slate-400">Locations</span>
                    <span className="font-bold text-white text-lg">{isMetadataOnly ? '—' : locationCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-slate-400">Accounts</span>
                    <span className="font-bold text-white text-lg">{isMetadataOnly ? '—' : accountCount}</span>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-400">Incident Time</span>
                    <span className="text-sm text-slate-300">
                      {incidentTime ? formatDate(incidentTime) : '—'}
                    </span>
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

<<<<<<< HEAD
          {activeTab === 'entities' && (
             <div className="text-center p-12 text-slate-400">Entities Explorer module loaded.</div>
          )}

          {activeTab === 'nexus' && (
             <div className="text-center p-12 text-slate-400">Nexus Analysis module loaded.</div>
          )}
          
          {/* Other tabs can be implemented similarly or delegated to subcomponents */}
          {!['overview', 'entities', 'nexus'].includes(activeTab) && (
            <div className="text-center p-12 text-slate-400">Module '{activeTab}' is currently under development.</div>
=======
          {/* ═══════════════════ EVIDENCE TAB ═══════════════════ */}
          {activeTab === 'evidence' && (
            <div className="space-y-6">
              {/* FIR Reports */}
              {casePayload?.fir_reports && casePayload.fir_reports.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-orange-400" />
                      FIR Reports ({firCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">FIR ID</th>
                            <th className="text-left py-2 px-3">Report Time</th>
                            <th className="text-left py-2 px-3">Capture Time</th>
                            <th className="text-left py-2 px-3">File</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.fir_reports.map(f => (
                            <tr key={f.fir_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{f.fir_id}</td>
                              <td className="py-2 px-3 text-slate-300">{formatDate(f.report_time)}</td>
                              <td className="py-2 px-3 text-slate-300">{formatDate(f.capture_time)}</td>
                              <td className="py-2 px-3 text-slate-400">{f.text_file}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* CDR Records */}
              {casePayload?.cdr && casePayload.cdr.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Phone className="h-5 w-5 text-cyan-400" />
                      Call Detail Records ({cdrCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">CDR ID</th>
                            <th className="text-left py-2 px-3">Caller</th>
                            <th className="text-left py-2 px-3">Receiver</th>
                            <th className="text-left py-2 px-3">Timestamp</th>
                            <th className="text-left py-2 px-3">Duration (s)</th>
                            <th className="text-left py-2 px-3">Location</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.cdr.map(c => (
                            <tr key={c.cdr_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{c.cdr_id}</td>
                              <td className="py-2 px-3 text-slate-300">{c.caller_phone_id}</td>
                              <td className="py-2 px-3 text-slate-300">{c.receiver_phone_id}</td>
                              <td className="py-2 px-3 text-slate-300">{formatDate(c.timestamp)}</td>
                              <td className="py-2 px-3 text-slate-300">{c.duration_seconds}</td>
                              <td className="py-2 px-3 text-slate-400">{c.location_id || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* CCTV Events */}
              {casePayload?.cctv_events && casePayload.cctv_events.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Camera className="h-5 w-5 text-blue-400" />
                      CCTV Events ({cctvCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">Event ID</th>
                            <th className="text-left py-2 px-3">Timestamp</th>
                            <th className="text-left py-2 px-3">Location</th>
                            <th className="text-left py-2 px-3">Event Type</th>
                            <th className="text-left py-2 px-3">Vehicle</th>
                            <th className="text-left py-2 px-3">Person</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.cctv_events.map(c => (
                            <tr key={c.cctv_event_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{c.cctv_event_id}</td>
                              <td className="py-2 px-3 text-slate-300">{formatDate(c.timestamp)}</td>
                              <td className="py-2 px-3 text-slate-300">{c.location_id || '—'}</td>
                              <td className="py-2 px-3">
                                <Badge variant="outline">{c.event_type}</Badge>
                              </td>
                              <td className="py-2 px-3 text-slate-400">{c.vehicle_id || '—'}</td>
                              <td className="py-2 px-3 text-slate-400">{c.person_id || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Financial Transactions */}
              {casePayload?.financial_transactions && casePayload.financial_transactions.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Banknote className="h-5 w-5 text-emerald-400" />
                      Financial Transactions ({txnCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">TXN ID</th>
                            <th className="text-left py-2 px-3">Timestamp</th>
                            <th className="text-left py-2 px-3">From</th>
                            <th className="text-left py-2 px-3">To</th>
                            <th className="text-right py-2 px-3">Amount (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.financial_transactions.map(t => (
                            <tr key={t.transaction_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{t.transaction_id}</td>
                              <td className="py-2 px-3 text-slate-300">{formatDate(t.timestamp)}</td>
                              <td className="py-2 px-3 text-slate-300">{t.from_account}</td>
                              <td className="py-2 px-3 text-slate-300">{t.to_account}</td>
                              <td className="py-2 px-3 text-right text-emerald-400 font-medium">₹{parseFloat(t.amount).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Statements */}
              {casePayload?.statements && casePayload.statements.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageSquare className="h-5 w-5 text-purple-400" />
                      Witness Statements ({stmtCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {casePayload.statements.map(s => (
                      <div key={s.statement_id} className="bg-slate-900/50 border border-slate-800 rounded-lg p-4">
                        <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                          <Badge variant="outline" className="font-mono text-xs">{s.statement_id}</Badge>
                          <span>by {s.person_id}</span>
                          <span>•</span>
                          <span>{formatDate(s.timestamp)}</span>
                        </div>
                        <p className="text-sm text-slate-300 italic">"{s.text}"</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* No evidence */}
              {evidenceCount === 0 && (
                <div className="text-center p-12 text-slate-400">No evidence records found for this case.</div>
              )}
            </div>
          )}

          {/* ═══════════════════ ENTITIES TAB ═══════════════════ */}
          {activeTab === 'entities' && (
            <div className="space-y-6">
              {/* Persons */}
              {casePayload?.persons && casePayload.persons.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-blue-400" />
                      Persons ({personCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">Person ID</th>
                            <th className="text-left py-2 px-3">Name</th>
                            <th className="text-left py-2 px-3">Aliases</th>
                            <th className="text-left py-2 px-3">DOB</th>
                            <th className="text-left py-2 px-3">Gender</th>
                            <th className="text-left py-2 px-3">Location</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.persons.map(p => (
                            <tr key={p.person_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{p.person_id}</td>
                              <td className="py-2 px-3 text-white font-medium">{p.name}</td>
                              <td className="py-2 px-3 text-slate-400">{p.alt_names || '—'}</td>
                              <td className="py-2 px-3 text-slate-300">{p.dob || '—'}</td>
                              <td className="py-2 px-3 text-slate-300">{p.gender || '—'}</td>
                              <td className="py-2 px-3 text-slate-400">{p.location_id || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Phones */}
              {casePayload?.phones && casePayload.phones.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Phone className="h-5 w-5 text-cyan-400" />
                      Phones ({phoneCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">Phone ID</th>
                            <th className="text-left py-2 px-3">Number</th>
                            <th className="text-left py-2 px-3">Owner</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.phones.map(ph => (
                            <tr key={ph.phone_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{ph.phone_id}</td>
                              <td className="py-2 px-3 text-white font-medium">{ph.phone_number}</td>
                              <td className="py-2 px-3 text-slate-400">{ph.owner_person_id}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Vehicles */}
              {casePayload?.vehicles && casePayload.vehicles.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Car className="h-5 w-5 text-amber-400" />
                      Vehicles ({vehicleCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">Vehicle ID</th>
                            <th className="text-left py-2 px-3">Plate</th>
                            <th className="text-left py-2 px-3">Make/Model</th>
                            <th className="text-left py-2 px-3">Owner</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.vehicles.map(v => (
                            <tr key={v.vehicle_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{v.vehicle_id}</td>
                              <td className="py-2 px-3 text-white font-medium">{v.plate}</td>
                              <td className="py-2 px-3 text-slate-300">{v.make_model}</td>
                              <td className="py-2 px-3 text-slate-400">{v.owner_person_id}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Locations */}
              {casePayload?.locations && casePayload.locations.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MapPin className="h-5 w-5 text-red-400" />
                      Locations ({locationCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">Location ID</th>
                            <th className="text-left py-2 px-3">Name</th>
                            <th className="text-left py-2 px-3">Type</th>
                            <th className="text-left py-2 px-3">Coordinates</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.locations.map(l => (
                            <tr key={l.location_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{l.location_id}</td>
                              <td className="py-2 px-3 text-white font-medium">{l.name}</td>
                              <td className="py-2 px-3 text-slate-300 capitalize">{l.location_type?.replace(/_/g, ' ') || '—'}</td>
                              <td className="py-2 px-3 text-slate-400 font-mono text-xs">
                                {l.latitude && l.longitude ? `${l.latitude}, ${l.longitude}` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Accounts */}
              {casePayload?.accounts && casePayload.accounts.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Banknote className="h-5 w-5 text-emerald-400" />
                      Bank Accounts ({accountCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-slate-500">
                            <th className="text-left py-2 px-3">Account ID</th>
                            <th className="text-left py-2 px-3">Holder</th>
                            <th className="text-left py-2 px-3">Institution</th>
                          </tr>
                        </thead>
                        <tbody>
                          {casePayload.accounts.map(a => (
                            <tr key={a.account_id} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                              <td className="py-2 px-3 font-mono text-intelligence-400">{a.account_id}</td>
                              <td className="py-2 px-3 text-slate-300">{a.holder_person_id}</td>
                              <td className="py-2 px-3 text-slate-400">{a.institution_label}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {entityCount === 0 && locationCount === 0 && accountCount === 0 && (
                <div className="text-center p-12 text-slate-400">No entities found for this case.</div>
              )}
            </div>
          )}

          {/* ═══════════════════ TIMELINE TAB ═══════════════════ */}
          {activeTab === 'timeline' && (() => {
            const events = buildTimeline();
            if (events.length === 0) {
              return <div className="text-center p-12 text-slate-400">No timeline events available for this case.</div>;
            }
            return (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-5 w-5" />
                    Case Timeline ({events.length} events)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="relative">
                    <div className="absolute left-4 top-0 bottom-0 w-px bg-slate-700" />
                    <div className="space-y-4">
                      {events.map((ev, idx) => (
                        <div key={idx} className="relative pl-10">
                          <div className="absolute left-2.5 top-1.5 w-3 h-3 rounded-full bg-slate-800 border-2 border-intelligence-500" />
                          <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-3">
                            <div className="flex items-center gap-2 text-xs mb-1">
                              <span className={`font-semibold ${typeColors[ev.type] || 'text-slate-400'}`}>{ev.type}</span>
                              <span className="text-slate-600">•</span>
                              <span className="text-slate-500">{formatDate(ev.time)}</span>
                            </div>
                            <p className="text-sm text-slate-300">{ev.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* ═══════════════════ NETWORK TAB ═══════════════════ */}
          {activeTab === 'network' && (
            <div className="text-center p-12 text-slate-400">
              Network analysis module — requires graph computation on the linked entities.
              <br />
              <span className="text-xs text-slate-600 mt-2 inline-block">
                {entityCount} entities and {cdrCount + cctvCount} interaction records available for graph construction.
              </span>
            </div>
          )}

          {/* ═══════════════════ NEXUS TAB ═══════════════════ */}
          {activeTab === 'nexus' && (
            <div className="text-center p-12 text-slate-400">
              Nexus cross-case analysis module — identifies shared entities across investigations.
              <br />
              <span className="text-xs text-slate-600 mt-2 inline-block">
                Pending integration with the cross-case analysis engine.
              </span>
            </div>
          )}

          {/* ═══════════════════ ACCESS LOG TAB ═══════════════════ */}
          {activeTab === 'access' && (
            <div className="text-center p-12 text-slate-400">
              Access log for this case. Audit trail is managed by the audit subsystem.
            </div>
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
          )}
        </div>
      )}
    </div>
  );
}
