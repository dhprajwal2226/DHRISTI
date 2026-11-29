import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, LogOut, FileText, Database, ShieldAlert, Users, PlusCircle, Search, Clock, CheckCircle2, XCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { formatApiDate, formatApiDateTime, formatLocalInput } from '../lib/utils';
import { getCurrentRole, canApproveOrReject, canViewAuditLogs, readApiError } from '../lib/auth';

const Dashboard = ({ setAuth }: { setAuth: (val: boolean) => void }) => {
  const [cases, setCases] = useState<any[]>([]);
  const [pendingFirs, setPendingFirs] = useState<any[]>([]);
  const [showFileFirModal, setShowFileFirModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [firData, setFirData] = useState({
    fir_number: '',
    district: '',
    state: '',
    date_of_registration: formatLocalInput(new Date()),
    offence_sections: '',
    complainant_info: '',
    incident_date: '',
    incident_location: '',
    description: '',
    priority: 'Medium'
  });
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  // UI visibility only; the backend enforces every permission.
  const role = getCurrentRole();
  const showApprove = canApproveOrReject(role);
  const showAudit = canViewAuditLogs(role);

  const fetchCases = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:8000/cases/', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCases(data);
      } else {
        if (res.status === 401) {
          setAuth(false);
          localStorage.removeItem('token');
        }
      }

      const pendingRes = await fetch('http://localhost:8000/cases/pending-approval', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (pendingRes.ok) {
        setPendingFirs(await pendingRes.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchCases();
  }, [setAuth]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    setAuth(false);
  };

  // Turns a FastAPI error body into readable text (string detail, 422 list, or anything else).
  const formatApiError = (err: any): string => {
    const detail = err?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      return detail.map((d: any) => {
        if (d && typeof d === 'object' && typeof d.msg === 'string') {
          const loc = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
          return loc !== null && loc !== undefined ? `${loc}: ${d.msg}` : d.msg;
        }
        return typeof d === 'string' ? d : JSON.stringify(d);
      }).join('\n');
    }
    if (detail !== undefined && detail !== null) return JSON.stringify(detail);
    try { return JSON.stringify(err); } catch { return 'Unknown error'; }
  };
  const handleFileFir = async (e: React.FormEvent) => {
    e.preventDefault();
    // Empty -> null. Otherwise the browser-local datetime-local value becomes a UTC ISO instant.
    let incidentIso: string | null = null;
    if (firData.incident_date) {
      const d = new Date(firData.incident_date);
      if (isNaN(d.getTime())) {
        alert('Incident date & time is not a valid date. Please re-enter it.');
        return;
      }
      incidentIso = d.toISOString();
    }
    // Registration: browser-local datetime-local text -> UTC ISO instant. Empty -> null.
    let registrationIso: string | null = null;
    if (firData.date_of_registration) {
      const r = new Date(firData.date_of_registration);
      if (isNaN(r.getTime())) {
        alert('Date of registration is not a valid date. Please re-enter it.');
        return;
      }
      registrationIso = r.toISOString();
    }
    const payload = { ...firData, date_of_registration: registrationIso, incident_date: incidentIso };
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:8000/cases/file-fir', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setShowFileFirModal(false);
        setFirData({
          fir_number: '',
          district: '',
          state: '',
          date_of_registration: formatLocalInput(new Date()),
          offence_sections: '',
          complainant_info: '',
          incident_date: '',
          incident_location: '',
          description: '',
          priority: 'Medium'
        });
        fetchCases();
        alert('✓ FIR Submitted Successfully!\nStatus: PENDING SI APPROVAL');
      } else {
        const err = await res.json();
        alert(`Failed to file FIR: ${formatApiError(err)}`);
      }
    } catch (e) {
      console.error(e);
      alert('Network error while filing FIR');
    }
  };

  const handleApproveFir = async (caseId: number) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/approve`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setShowReviewModal(null);
        fetchCases();
        alert('✓ FIR Approved Successfully! Investigation can now begin.');
      } else {
        alert(`Approval failed: ${await readApiError(res, 'Approval failed')}`);
      }
    } catch (e) {
      alert('Network error during FIR approval');
    }
  };

  const handleRejectFir = async (caseId: number) => {
    if (!rejectionReason.trim()) {
      alert('Please enter a rejection reason.');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/reject`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ rejection_reason: rejectionReason })
      });
      if (res.ok) {
        setShowReviewModal(null);
        setRejectionReason('');
        fetchCases();
        alert('FIR status updated to REJECTED.');
      } else {
        alert(`Rejection failed: ${await readApiError(res, 'Rejection failed')}`);
      }
    } catch (e) {
      alert('Network error during FIR rejection');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/cases?q=${searchQuery}`);
  };

  // Status counts derived from PostgreSQL
  const pendingCount = cases.filter(c => c.fir_status === 'PENDING_SI_APPROVAL' || c.fir_status === 'SUBMITTED').length;
  const activeCount = cases.filter(c => c.fir_status === 'APPROVED' || c.fir_status === 'INVESTIGATION_ACTIVE').length;
  const rejectedCount = cases.filter(c => c.fir_status === 'REJECTED').length;

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING_SI_APPROVAL':
      case 'SUBMITTED':
        return (
          <span className="px-2.5 py-1 bg-yellow-900/30 text-yellow-400 border border-yellow-800/50 rounded-full text-xs font-semibold flex items-center w-fit">
            <Clock className="w-3 h-3 mr-1" />
            Pending SI Approval
          </span>
        );
      case 'APPROVED':
        return (
          <span className="px-2.5 py-1 bg-blue-900/30 text-blue-400 border border-blue-800/50 rounded-full text-xs font-semibold flex items-center w-fit">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Approved
          </span>
        );
      case 'INVESTIGATION_ACTIVE':
        return (
          <span className="px-2.5 py-1 bg-green-900/30 text-green-400 border border-green-800/50 rounded-full text-xs font-semibold flex items-center w-fit">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Investigation Active
          </span>
        );
      case 'REJECTED':
        return (
          <span className="px-2.5 py-1 bg-red-900/30 text-red-400 border border-red-800/50 rounded-full text-xs font-semibold flex items-center w-fit">
            <XCircle className="w-3 h-3 mr-1" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 bg-slate-800 text-slate-300 border border-slate-700 rounded-full text-xs font-medium w-fit">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-slate-900 border-r border-slate-800 flex flex-col">
        <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
          <Shield className="w-8 h-8 text-blue-500" />
          <div>
            <h1 className="font-bold text-white tracking-tight leading-tight">PRAMANA</h1>
            <p className="text-[10px] text-blue-400 font-semibold tracking-wider uppercase">FIR & Data Collection</p>
          </div>
        </div>
        
        <div className="p-4 flex-1 overflow-y-auto">
          <nav className="space-y-1">
            <button onClick={() => {}} className="w-full flex items-center space-x-3 px-3 py-2 bg-blue-900/20 text-blue-400 rounded-lg font-medium">
              <Database className="w-5 h-5" />
              <span>Dashboard</span>
            </button>
            {showApprove && (
            <button onClick={() => navigate('/approvals')} className="w-full flex items-center justify-between px-3 py-2 text-yellow-400 hover:bg-yellow-950/20 rounded-lg font-medium transition-colors">
              <div className="flex items-center space-x-3">
                <ShieldCheck className="w-5 h-5 text-yellow-400" />
                <span>SI Approvals</span>
              </div>
              {pendingCount > 0 && (
                <span className="bg-yellow-500 text-slate-950 px-2 py-0.5 rounded-full text-xs font-bold">
                  {pendingCount}
                </span>
              )}
            </button>
            )}
            <button onClick={() => navigate('/cases')} className="w-full flex items-center space-x-3 px-3 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg font-medium transition-colors">
              <FileText className="w-5 h-5" />
              <span>All FIRs / Cases</span>
            </button>
            <button onClick={() => navigate('/cases')} className="w-full flex items-center space-x-3 px-3 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg font-medium transition-colors">
              <ShieldAlert className="w-5 h-5" />
              <span>Evidence</span>
            </button>
            {showAudit && (
              <button onClick={() => navigate('/ledger')} className="w-full flex items-center space-x-3 px-3 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg font-medium transition-colors">
                <Users className="w-5 h-5" />
                <span>Audit Logs</span>
              </button>
            )}
          </nav>
        </div>
        
        <div className="p-4 border-t border-slate-800">
          <button 
            onClick={handleLogout}
            className="flex items-center space-x-3 px-3 py-2 w-full text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg font-medium transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-slate-950 text-slate-300">
        <header className="bg-slate-900/50 border-b border-slate-800 p-4 lg:px-8 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
          <form onSubmit={handleSearchSubmit} className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 w-full max-w-md">
            <Search className="w-4 h-4 text-slate-500 mr-2" />
            <input 
              type="text" 
              placeholder="Search across FIRs..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none text-sm w-full focus:outline-none text-white placeholder-slate-500"
            />
          </form>
          <div className="flex items-center space-x-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-white">Station Officer / Inspector</p>
              <p className="text-xs text-slate-500">Central Cyber Cell</p>
            </div>
            <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center text-white font-bold border-2 border-blue-500">
              SI
            </div>
          </div>
        </header>

        <div className="p-4 lg:p-8">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight">FIR & Investigation Dashboard</h2>
              <p className="text-xs text-slate-400">File FIR → SI Approval → Authorized Investigation</p>
            </div>
            <button 
              onClick={() => setShowFileFirModal(true)} 
              className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-semibold shadow-lg shadow-blue-900/30 transition-all hover:scale-[1.02]"
            >
              <PlusCircle className="w-5 h-5" />
              <span>FILE FIR</span>
            </button>
          </div>

          {/* Workflow Stats Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div className="bg-slate-900 border border-yellow-800/40 p-5 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wider mb-1">Pending SI Approval</p>
                <p className="text-3xl font-bold text-white">{pendingCount}</p>
              </div>
              <Clock className="w-8 h-8 text-yellow-500/60" />
            </div>

            <div className="bg-slate-900 border border-green-800/40 p-5 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-green-400 uppercase tracking-wider mb-1">Approved / Active FIRs</p>
                <p className="text-3xl font-bold text-white">{activeCount}</p>
              </div>
              <CheckCircle2 className="w-8 h-8 text-green-500/60" />
            </div>

            <div className="bg-slate-900 border border-red-800/40 p-5 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-red-400 uppercase tracking-wider mb-1">Rejected FIRs</p>
                <p className="text-3xl font-bold text-white">{rejectedCount}</p>
              </div>
              <XCircle className="w-8 h-8 text-red-500/60" />
            </div>
          </div>

          {/* SI Approval Review Section */}
          {showApprove && pendingFirs.length > 0 && (
            <div className="bg-slate-900 border border-yellow-800/60 rounded-xl p-5 mb-8 bg-yellow-950/10">
              <div className="flex items-center justify-between mb-4 border-b border-yellow-800/40 pb-3">
                <div className="flex items-center space-x-2">
                  <Clock className="w-5 h-5 text-yellow-400" />
                  <h3 className="font-bold text-white text-lg">FIRs Pending SI Approval ({pendingFirs.length})</h3>
                </div>
                <span className="text-xs text-yellow-400 font-medium">SI Action Required</span>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pendingFirs.map((fir) => (
                  <div key={fir.id} className="bg-slate-950 border border-slate-800 p-4 rounded-lg flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-mono font-bold text-blue-400">{fir.fir_number || fir.case_id_display}</span>
                        {renderStatusBadge(fir.fir_status)}
                      </div>
                      <p className="text-sm font-semibold text-white truncate">{fir.offence_sections}</p>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">{fir.description}</p>
                      <p className="text-[11px] text-slate-500 mt-2">Station: {fir.station_id} | Registered: {formatApiDate(fir.date_of_registration)}</p>
                    </div>
                    <button 
                      onClick={() => setShowReviewModal(fir)}
                      className="w-full bg-yellow-600 hover:bg-yellow-500 text-slate-950 font-bold py-2 rounded text-xs transition-colors flex items-center justify-center space-x-1"
                    >
                      <span>REVIEW FIR</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Registered FIR List */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center">
              <h3 className="font-semibold text-white">Recent FIRs & Cases</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/50 text-slate-400 uppercase text-xs">
                  <tr>
                    <th className="px-6 py-3 font-medium">FIR / Case ID</th>
                    <th className="px-6 py-3 font-medium">FIR Number</th>
                    <th className="px-6 py-3 font-medium">Offence Sections</th>
                    <th className="px-6 py-3 font-medium">Registration Date</th>
                    <th className="px-6 py-3 font-medium">FIR Status</th>
                    <th className="px-6 py-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {cases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-800/50 transition-colors">
                      <td className="px-6 py-4 font-medium text-white">{c.case_id_display}</td>
                      <td className="px-6 py-4 font-mono text-blue-400">{c.fir_number}</td>
                      <td className="px-6 py-4">{c.offence_sections}</td>
                      <td className="px-6 py-4">{formatApiDate(c.date_of_registration)}</td>
                      <td className="px-6 py-4">
                        {renderStatusBadge(c.fir_status)}
                      </td>
                      <td className="px-6 py-4">
                        <button 
                          onClick={() => navigate(`/cases/${c.id}`)}
                          className="text-blue-400 hover:text-blue-300 font-medium text-sm transition-colors"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                  {cases.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                        No FIRs filed yet. Click "FILE FIR" to register a new FIR.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* File FIR Modal */}
      {showFileFirModal && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-xl overflow-hidden my-8">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-blue-950/20">
              <div>
                <h3 className="font-bold text-white text-lg">FILE FIR</h3>
                <p className="text-xs text-blue-400">First Information Report Registration</p>
              </div>
              <button onClick={() => setShowFileFirModal(false)} className="text-slate-400 hover:text-white text-xl">&times;</button>
            </div>
            <form onSubmit={handleFileFir} className="p-6 space-y-4 text-slate-300">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">FIR Number *</label>
                  <input required type="text" value={firData.fir_number} onChange={e => setFirData({...firData, fir_number: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white font-mono" placeholder="FIR-2026-00123"/>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">District *</label>
                  <input required type="text" value={firData.district} onChange={e => setFirData({...firData, district: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white" placeholder="Central District"/>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">State *</label>
                  <input required type="text" value={firData.state} onChange={e => setFirData({...firData, state: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white" placeholder="State/UT"/>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">Registration Date & Time *</label>
                  <input required type="datetime-local" value={firData.date_of_registration} onChange={e => setFirData({...firData, date_of_registration: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white"/>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">Incident Date & Time</label>
                  <input type="datetime-local" value={firData.incident_date} onChange={e => setFirData({...firData, incident_date: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white"/>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">Incident Location</label>
                <input type="text" value={firData.incident_location} onChange={e => setFirData({...firData, incident_location: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white" placeholder="Detailed location address"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">Complainant Details</label>
                <input type="text" value={firData.complainant_info} onChange={e => setFirData({...firData, complainant_info: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white" placeholder="Name, Phone, Address of Complainant"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">Offence / IPC Sections *</label>
                <input required type="text" value={firData.offence_sections} onChange={e => setFirData({...firData, offence_sections: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white" placeholder="e.g. Sec 420, 120B IPC / IT Act 66D"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-400 uppercase tracking-wider">Brief Description / Statement *</label>
                <textarea required value={firData.description} onChange={e => setFirData({...firData, description: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 text-white h-24" placeholder="Brief facts of the crime reported..."></textarea>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-end space-x-3">
                <button type="button" onClick={() => setShowFileFirModal(false)} className="px-4 py-2 text-slate-400 hover:text-white transition-colors text-sm">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-sm transition-colors shadow-lg shadow-blue-900/30">SUBMIT FIR FOR SI APPROVAL</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SI Review Modal */}
      {showApprove && showReviewModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-yellow-800/60 rounded-xl w-full max-w-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-yellow-950/30">
              <div>
                <h3 className="font-bold text-white text-lg">SI REVIEW: {showReviewModal.fir_number || showReviewModal.case_id_display}</h3>
                <p className="text-xs text-yellow-400">Station Officer Verification & Approval</p>
              </div>
              <button onClick={() => setShowReviewModal(null)} className="text-slate-400 hover:text-white text-xl">&times;</button>
            </div>
            
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4 text-sm bg-slate-950 p-4 rounded-lg border border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">FIR Number</p>
                  <p className="font-mono font-bold text-blue-400 text-base">{showReviewModal.fir_number}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Police Station</p>
                  <p className="font-semibold text-white">{showReviewModal.station_id}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">District & State</p>
                  <p className="font-semibold text-white">{showReviewModal.district}, {showReviewModal.state}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Date Registered</p>
                  <p className="font-semibold text-white">{formatApiDateTime(showReviewModal.date_of_registration)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-500 uppercase font-semibold">Offence / Sections</p>
                  <p className="font-semibold text-yellow-400">{showReviewModal.offence_sections}</p>
                </div>
                {showReviewModal.complainant_info && (
                  <div className="col-span-2">
                    <p className="text-xs text-slate-500 uppercase font-semibold">Complainant Details</p>
                    <p className="font-medium text-white">{showReviewModal.complainant_info}</p>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs text-slate-400 uppercase font-semibold mb-1">Incident Brief & Narrative</p>
                <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 text-sm text-slate-300 leading-relaxed">
                  {showReviewModal.description}
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4 space-y-3">
                <label className="block text-xs font-semibold text-slate-400 uppercase">Rejection Reason (Required only if rejecting)</label>
                <input 
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Additional details or legal section clarification required..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-800 bg-slate-950 flex justify-end space-x-3">
              <button 
                onClick={() => handleRejectFir(showReviewModal.id)} 
                className="px-4 py-2 bg-red-900/40 hover:bg-red-900/60 text-red-300 border border-red-800 rounded-lg font-semibold text-sm transition-colors"
              >
                REJECT FIR
              </button>
              <button 
                onClick={() => handleApproveFir(showReviewModal.id)} 
                className="px-5 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold text-sm transition-colors shadow-lg shadow-green-900/30"
              >
                APPROVE FIR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
