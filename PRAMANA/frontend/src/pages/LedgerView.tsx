import { useState, useEffect } from 'react';
import { Shield, ArrowLeft, Activity, Link as LinkIcon, Clock, User, CheckCircle, AlertTriangle, Filter, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatApiDateTime } from '../lib/utils';
import { API_BASE, authHeaders, readApiError, NETWORK_ERROR_MESSAGE, getCurrentRole, canViewAuditLogs } from '../lib/auth';

const LedgerView = () => {
  const navigate = useNavigate();
  const [logs, setLogs] = useState<any[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<any>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [verifyError, setVerifyError] = useState('');

  // UI visibility only; /audit/logs and /audit/verify are Supervisor/Admin on the backend.
  const allowed = canViewAuditLogs(getCurrentRole());
  
  // Filter States
  const [filterAction, setFilterAction] = useState('');
  const [filterOfficer, setFilterOfficer] = useState('');
  const [filterCase, setFilterCase] = useState('');
  const [filterResult, setFilterResult] = useState('');

  const fetchLedger = async () => {
    try {
      const queryParams = new URLSearchParams();
      if (filterAction) queryParams.append('action', filterAction);
      if (filterOfficer) queryParams.append('officer_id', filterOfficer);
      if (filterCase) queryParams.append('case_id', filterCase);
      if (filterResult) queryParams.append('result', filterResult);

      const res = await fetch(`${API_BASE}/audit/logs?${queryParams.toString()}`, { headers: authHeaders() });
      if (res.ok) {
        setLogs(await res.json());
        setLogsError('');
      } else {
        setLogs([]);
        setLogsError(await readApiError(res, 'Could not load audit logs'));
      }
    } catch (e) {
      console.error("Failed to fetch ledger logs", e);
      setLogs([]);
      setLogsError(NETWORK_ERROR_MESSAGE);
    }
  };

  const handleVerifyChain = async () => {
    setIsVerifying(true);
    try {
      const res = await fetch(`${API_BASE}/audit/verify`, { headers: authHeaders() });
      if (res.ok) {
        setVerificationStatus(await res.json());
        setVerifyError('');
      } else {
        setVerificationStatus(null);
        setVerifyError(await readApiError(res, 'Could not verify the audit chain'));
      }
    } catch (e) {
      console.error("Failed to verify audit chain", e);
      setVerificationStatus(null);
      setVerifyError(NETWORK_ERROR_MESSAGE);
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (!allowed) return;
    fetchLedger();
    handleVerifyChain();
  }, [filterAction, filterOfficer, filterCase, filterResult]);

  if (!allowed) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div role="alert" className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-6 text-center space-y-4">
          <Shield className="w-10 h-10 text-slate-500 mx-auto" />
          <h2 className="text-white font-bold text-lg">Audit ledger unavailable</h2>
          <p className="text-sm text-slate-400">The audit ledger is available to Department Supervisors and System Administrators only.</p>
          <button onClick={() => navigate(-1)} className="px-4 py-2 text-sm text-slate-300 hover:text-white border border-slate-700 rounded-lg transition-colors">Go Back</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <header className="bg-slate-900 border-b border-slate-800 p-4 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button onClick={() => navigate(-1)} className="text-slate-400 hover:text-white transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-bold text-white tracking-tight flex items-center">
              <Shield className="w-6 h-6 text-blue-500 mr-2" />
              Tamper-Evident Audit Ledger
            </h1>
          </div>
          <div className="flex items-center space-x-3">
            <button 
              onClick={handleVerifyChain}
              disabled={isVerifying}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isVerifying ? 'animate-spin' : ''}`} />
              Verify Chain Integrity
            </button>
            <div className="text-sm font-medium px-3 py-1 bg-blue-900/30 text-blue-400 border border-blue-800/50 rounded-full flex items-center">
              <CheckCircle className="w-4 h-4 mr-1.5 text-blue-400" />
              SHA-256 Hash Chain
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-4 lg:p-8 space-y-6">
        
        {(logsError || verifyError) && (
          <div role="alert" className="bg-red-950/40 border border-red-800/60 text-red-300 rounded-xl px-4 py-3 text-sm space-y-1">
            {logsError && <p className="whitespace-pre-line">Audit logs: {logsError}</p>}
            {verifyError && <p className="whitespace-pre-line">Chain verification: {verifyError}</p>}
          </div>
        )}

        {/* Verification Banner */}
        {verificationStatus && (
          <div className={`p-4 rounded-xl border flex items-center justify-between ${
            verificationStatus.valid 
              ? 'bg-green-950/40 border-green-800/60 text-green-300' 
              : 'bg-red-950/40 border-red-800/60 text-red-300'
          }`}>
            <div className="flex items-center space-x-3">
              {verificationStatus.valid ? (
                <CheckCircle className="w-6 h-6 text-green-400 flex-shrink-0" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-red-400 flex-shrink-0" />
              )}
              <div>
                <h3 className="font-bold text-sm text-white">
                  {verificationStatus.valid ? "✓ AUDIT CHAIN INTEGRITY VERIFIED" : "⚠️ AUDIT CHAIN INTEGRITY VIOLATION DETECTED"}
                </h3>
                <p className="text-xs opacity-90 mt-0.5">
                  {verificationStatus.message} ({verificationStatus.verified_events} / {verificationStatus.total_events} events verified)
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex flex-wrap gap-4 items-center">
          <div className="flex items-center text-xs text-slate-400 font-semibold mr-2 uppercase tracking-wider">
            <Filter className="w-3.5 h-3.5 mr-1.5" /> Filter Audit History:
          </div>
          <input
            type="text"
            placeholder="Case ID (e.g. PRM-2026)..."
            value={filterCase}
            onChange={(e) => setFilterCase(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <input
            type="text"
            placeholder="Officer ID..."
            value={filterOfficer}
            onChange={(e) => setFilterOfficer(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            <option value="">All Actions</option>
            <option value="LOGIN">LOGIN</option>
            <option value="OTP_VERIFIED">OTP_VERIFIED</option>
            <option value="CASE_CREATED">CASE_CREATED</option>
            <option value="CASE_VIEWED">CASE_VIEWED</option>
            <option value="CASE_UPDATED">CASE_UPDATED</option>
            <option value="DATA_CREATED">DATA_CREATED</option>
            <option value="EVIDENCE_UPLOADED">EVIDENCE_UPLOADED</option>
            <option value="EVIDENCE_VIEWED">EVIDENCE_VIEWED</option>
            <option value="EVIDENCE_VERIFIED">EVIDENCE_VERIFIED</option>
            <option value="EVIDENCE_ARCHIVED">EVIDENCE_ARCHIVED</option>
            <option value="INTEGRITY_CHECK">INTEGRITY_CHECK</option>
            <option value="INTEGRITY_VIOLATION">INTEGRITY_VIOLATION</option>
            <option value="ACCESS_GRANTED">ACCESS_GRANTED</option>
            <option value="ACCESS_DENIED">ACCESS_DENIED</option>
          </select>
          <select
            value={filterResult}
            onChange={(e) => setFilterResult(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            <option value="">All Results</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILED">FAILED</option>
          </select>
          {(filterCase || filterOfficer || filterAction || filterResult) && (
            <button
              onClick={() => { setFilterCase(''); setFilterOfficer(''); setFilterAction(''); setFilterResult(''); }}
              className="text-xs text-slate-400 hover:text-white underline ml-auto"
            >
              Clear Filters
            </button>
          )}
        </div>

        {/* Audit Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 bg-slate-800/30 flex justify-between items-center">
            <p className="text-xs text-slate-400">
              PRAMANA uses a cryptographic SHA-256 hash chain where each event includes the previous event's hash, making past log modification immediately detectable.
            </p>
            <span className="text-xs font-semibold text-slate-400">{logs.length} Audit Events</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/50 text-slate-400 uppercase text-xs">
                <tr>
                  <th className="px-6 py-4 font-medium">Timestamp</th>
                  <th className="px-6 py-4 font-medium">Action</th>
                  <th className="px-6 py-4 font-medium">Result</th>
                  <th className="px-6 py-4 font-medium">Case / Evidence</th>
                  <th className="px-6 py-4 font-medium">Officer ID</th>
                  <th className="px-6 py-4 font-medium">Current Hash</th>
                  <th className="px-6 py-4 font-medium">Previous Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {logs.length > 0 ? logs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-slate-400 flex items-center">
                      <Clock className="w-3.5 h-3.5 mr-2 text-slate-500" />
                      {formatApiDateTime(log.timestamp)}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        log.action.includes('VIOLATION') || log.action === 'ACCESS_DENIED'
                          ? 'bg-red-900/30 text-red-400 border border-red-800/50'
                          : log.action.includes('VERIFIED')
                          ? 'bg-green-900/30 text-green-400 border border-green-800/50'
                          : 'bg-blue-900/30 text-blue-400 border border-blue-800/50'
                      }`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        log.result === 'FAILED' ? 'bg-red-900/40 text-red-400' : 'bg-green-900/40 text-green-400'
                      }`}>
                        {log.result || 'SUCCESS'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-white font-medium">{log.evidence_id || log.case_id || log.record_id || '-'}</td>
                    <td className="px-6 py-4 text-slate-400 flex items-center">
                      <User className="w-3.5 h-3.5 mr-2 text-slate-500" />
                      {log.officer_id || 'SYSTEM'}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-green-400 truncate max-w-[150px]" title={log.current_hash}>
                      {log.current_hash ? `${log.current_hash.substring(0, 16)}...` : '-'}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-500 truncate max-w-[150px]" title={log.previous_hash}>
                      <LinkIcon className="w-3 h-3 inline mr-1 text-slate-600" />
                      {log.previous_hash ? `${log.previous_hash.substring(0, 16)}...` : '-'}
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                      <Activity className="w-8 h-8 mx-auto mb-3 opacity-20" />
                      No audit log events match the filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LedgerView;
