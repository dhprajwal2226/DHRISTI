import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, ArrowLeft, Search, Clock, CheckCircle2, XCircle, FileText, ShieldCheck, Database, Users, ShieldAlert } from 'lucide-react';
import { formatApiDate, formatApiDateTime } from '../lib/utils';
import { getCurrentRole, canApproveOrReject, canViewAuditLogs, readApiError, authHeaders, API_BASE, NETWORK_ERROR_MESSAGE } from '../lib/auth';

const SIApprovals = () => {
  const [cases, setCases] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFir, setSelectedFir] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [loadError, setLoadError] = useState('');
  const navigate = useNavigate();

  // UI visibility only; the backend enforces every permission.
  const role = getCurrentRole();
  const showApprove = canApproveOrReject(role);
  const showAudit = canViewAuditLogs(role);

  const fetchCases = async () => {
    try {
      const res = await fetch(`${API_BASE}/cases/`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setCases(data);
        setLoadError('');
      } else {
        setLoadError(await readApiError(res, 'Could not load FIRs'));
      }
    } catch (e) {
      console.error(e);
      setLoadError(NETWORK_ERROR_MESSAGE);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  const handleApproveFir = async (caseId: number) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/approve`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setSelectedFir(null);
        fetchCases();
        alert('✓ FIR Approved Successfully! Audit event recorded.');
      } else {
        alert(`Approval failed: ${await readApiError(res, 'Approval failed')}`);
      }
    } catch (e) {
      alert('Network error during FIR approval');
    }
  };

  const handleRejectFir = async (caseId: number) => {
    if (!rejectionReason.trim()) {
      alert('Please provide a reason for rejecting the FIR.');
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
        setSelectedFir(null);
        setRejectionReason('');
        fetchCases();
        alert('FIR has been REJECTED.');
      } else {
        alert(`Rejection failed: ${await readApiError(res, 'Rejection failed')}`);
      }
    } catch (e) {
      alert('Network error during FIR rejection');
    }
  };

  // Status Filtering
  const pendingCases = cases.filter(c => c.fir_status === 'PENDING_SI_APPROVAL' || c.fir_status === 'SUBMITTED');
  const approvedCases = cases.filter(c => c.fir_status === 'APPROVED' || c.fir_status === 'INVESTIGATION_ACTIVE');
  const rejectedCases = cases.filter(c => c.fir_status === 'REJECTED');

  const getFilteredCases = () => {
    let list = cases;
    if (activeTab === 'pending') list = pendingCases;
    else if (activeTab === 'approved') list = approvedCases;
    else if (activeTab === 'rejected') list = rejectedCases;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => 
        (c.fir_number && c.fir_number.toLowerCase().includes(q)) ||
        (c.case_id_display && c.case_id_display.toLowerCase().includes(q)) ||
        (c.offence_sections && c.offence_sections.toLowerCase().includes(q)) ||
        (c.station_id && String(c.station_id).toLowerCase().includes(q))
      );
    }
    return list;
  };

  const filteredCases = getFilteredCases();

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING_SI_APPROVAL':
      case 'SUBMITTED':
        return (
          <span className="px-3 py-1 bg-yellow-900/40 text-yellow-300 border border-yellow-700/60 rounded-full text-xs font-semibold inline-flex items-center">
            <Clock className="w-3.5 h-3.5 mr-1 text-yellow-400" />
            Pending SI Approval
          </span>
        );
      case 'APPROVED':
        return (
          <span className="px-3 py-1 bg-blue-900/40 text-blue-300 border border-blue-700/60 rounded-full text-xs font-semibold inline-flex items-center">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-blue-400" />
            Approved
          </span>
        );
      case 'INVESTIGATION_ACTIVE':
        return (
          <span className="px-3 py-1 bg-green-900/40 text-green-300 border border-green-700/60 rounded-full text-xs font-semibold inline-flex items-center">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-green-400" />
            Investigation Active
          </span>
        );
      case 'REJECTED':
        return (
          <span className="px-3 py-1 bg-red-900/40 text-red-300 border border-red-700/60 rounded-full text-xs font-semibold inline-flex items-center">
            <XCircle className="w-3.5 h-3.5 mr-1 text-red-400" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 bg-slate-800 text-slate-300 border border-slate-700 rounded-full text-xs font-medium">
            {status || 'Draft'}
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
            <p className="text-[10px] text-blue-400 font-semibold tracking-wider uppercase">SI Approval Desk</p>
          </div>
        </div>
        
        <div className="p-4 flex-1 overflow-y-auto">
          <nav className="space-y-1">
            <button onClick={() => navigate('/')} className="w-full flex items-center space-x-3 px-3 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg font-medium transition-colors">
              <Database className="w-5 h-5" />
              <span>Dashboard</span>
            </button>
            <button onClick={() => {}} className="w-full flex items-center justify-between px-3 py-2 bg-yellow-950/30 border border-yellow-800/40 text-yellow-400 rounded-lg font-medium">
              <div className="flex items-center space-x-3">
                <ShieldCheck className="w-5 h-5 text-yellow-400" />
                <span>SI Approvals</span>
              </div>
              {pendingCases.length > 0 && (
                <span className="bg-yellow-500 text-slate-950 px-2 py-0.5 rounded-full text-xs font-bold">
                  {pendingCases.length}
                </span>
              )}
            </button>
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
            onClick={() => navigate('/')}
            className="flex items-center space-x-3 px-3 py-2 w-full text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg font-medium transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Main</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-slate-950 text-slate-300">
        <header className="bg-slate-900/50 border-b border-slate-800 p-4 lg:px-8 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 w-full max-w-md">
            <Search className="w-4 h-4 text-slate-500 mr-2" />
            <input 
              type="text" 
              placeholder="Search pending FIRs by number, section, station..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none text-sm w-full focus:outline-none text-white placeholder-slate-500"
            />
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-white">Station Officer (SI)</p>
              <p className="text-xs text-yellow-400">Approval & Authorization Desk</p>
            </div>
            <div className="w-10 h-10 bg-yellow-900/80 rounded-full flex items-center justify-center text-yellow-300 font-bold border-2 border-yellow-500">
              SI
            </div>
          </div>
        </header>

        <div className="p-4 lg:p-8 max-w-7xl mx-auto">
          {loadError && (
            <div role="alert" className="bg-red-950/40 border border-red-800/60 text-red-300 rounded-lg px-4 py-3 mb-6 text-sm flex items-start justify-between gap-3">
              <p className="whitespace-pre-line">{loadError}</p>
              <button onClick={() => fetchCases()} className="text-xs underline flex-shrink-0">Retry</button>
            </div>
          )}
          {!showApprove && (
            <div className="bg-slate-900 border border-slate-800 text-slate-400 rounded-lg px-4 py-3 mb-6 text-xs">
              Your role can view FIRs here but cannot approve or reject them. Only a Station Officer or Department Supervisor can.
            </div>
          )}
          {/* Header Title & Summary */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight flex items-center">
                <ShieldCheck className="w-7 h-7 text-yellow-400 mr-2" />
                Station Officer FIR Approval Portal
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Review submitted First Information Reports (FIRs) before authorizing formal investigation.
              </p>
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div 
              onClick={() => setActiveTab('pending')}
              className={`p-5 rounded-xl border cursor-pointer transition-all ${
                activeTab === 'pending'
                  ? 'bg-yellow-950/30 border-yellow-500 shadow-lg shadow-yellow-950/40'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wider">Pending Approval</p>
                <Clock className="w-5 h-5 text-yellow-400" />
              </div>
              <p className="text-3xl font-bold text-white">{pendingCases.length}</p>
              <p className="text-[11px] text-slate-400 mt-1">Requires SI Authorization</p>
            </div>

            <div 
              onClick={() => setActiveTab('approved')}
              className={`p-5 rounded-xl border cursor-pointer transition-all ${
                activeTab === 'approved'
                  ? 'bg-blue-950/30 border-blue-500 shadow-lg shadow-blue-950/40'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Approved FIRs</p>
                <CheckCircle2 className="w-5 h-5 text-blue-400" />
              </div>
              <p className="text-3xl font-bold text-white">{approvedCases.length}</p>
              <p className="text-[11px] text-slate-400 mt-1">Investigation Authorized</p>
            </div>

            <div 
              onClick={() => setActiveTab('rejected')}
              className={`p-5 rounded-xl border cursor-pointer transition-all ${
                activeTab === 'rejected'
                  ? 'bg-red-950/30 border-red-500 shadow-lg shadow-red-950/40'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-red-400 uppercase tracking-wider">Rejected FIRs</p>
                <XCircle className="w-5 h-5 text-red-400" />
              </div>
              <p className="text-3xl font-bold text-white">{rejectedCases.length}</p>
              <p className="text-[11px] text-slate-400 mt-1">Returned with Reason</p>
            </div>

            <div 
              onClick={() => setActiveTab('all')}
              className={`p-5 rounded-xl border cursor-pointer transition-all ${
                activeTab === 'all'
                  ? 'bg-slate-800 border-slate-600'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total FIR Records</p>
                <FileText className="w-5 h-5 text-slate-400" />
              </div>
              <p className="text-3xl font-bold text-white">{cases.length}</p>
              <p className="text-[11px] text-slate-400 mt-1">All System Cases</p>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex border-b border-slate-800 mb-6 space-x-2">
            <button 
              onClick={() => setActiveTab('pending')}
              className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors flex items-center space-x-2 ${
                activeTab === 'pending'
                  ? 'border-yellow-400 text-yellow-400'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <span>Pending SI Approval</span>
              <span className="bg-yellow-900/60 text-yellow-300 px-2 py-0.5 rounded-full text-xs font-bold">
                {pendingCases.length}
              </span>
            </button>

            <button 
              onClick={() => setActiveTab('approved')}
              className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors flex items-center space-x-2 ${
                activeTab === 'approved'
                  ? 'border-blue-400 text-blue-400'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <span>Approved FIRs</span>
              <span className="bg-blue-900/60 text-blue-300 px-2 py-0.5 rounded-full text-xs font-bold">
                {approvedCases.length}
              </span>
            </button>

            <button 
              onClick={() => setActiveTab('rejected')}
              className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors flex items-center space-x-2 ${
                activeTab === 'rejected'
                  ? 'border-red-400 text-red-400'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <span>Rejected FIRs</span>
              <span className="bg-red-900/60 text-red-300 px-2 py-0.5 rounded-full text-xs font-bold">
                {rejectedCases.length}
              </span>
            </button>

            <button 
              onClick={() => setActiveTab('all')}
              className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
                activeTab === 'all'
                  ? 'border-slate-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <span>All Cases</span>
            </button>
          </div>

          {/* FIR List */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950/40">
              <h3 className="font-bold text-white text-base">
                {activeTab === 'pending' && 'FIRs Awaiting Station Officer Approval'}
                {activeTab === 'approved' && 'Approved FIRs & Active Investigations'}
                {activeTab === 'rejected' && 'Rejected / Returned FIR Records'}
                {activeTab === 'all' && 'All Registered FIR Directory'}
              </h3>
              <span className="text-xs text-slate-400 font-mono">
                Showing {filteredCases.length} records
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950 text-slate-400 uppercase text-xs">
                  <tr>
                    <th className="px-6 py-3.5 font-semibold">FIR Number</th>
                    <th className="px-6 py-3.5 font-semibold">Case ID</th>
                    <th className="px-6 py-3.5 font-semibold">Station / Location</th>
                    <th className="px-6 py-3.5 font-semibold">Offence Sections</th>
                    <th className="px-6 py-3.5 font-semibold">Date Registered</th>
                    <th className="px-6 py-3.5 font-semibold">Status</th>
                    <th className="px-6 py-3.5 font-semibold text-right">SI Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredCases.map((fir) => (
                    <tr key={fir.id} className="hover:bg-slate-800/60 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-blue-400 text-sm">
                        {fir.fir_number || 'N/A'}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-300 text-xs">
                        {fir.case_id_display}
                      </td>
                      <td className="px-6 py-4 text-white font-medium">
                        {fir.station_id || 'PS-CENTRAL-01'}
                        <div className="text-[11px] text-slate-500">{fir.district}, {fir.state}</div>
                      </td>
                      <td className="px-6 py-4 text-yellow-400 font-medium">
                        {fir.offence_sections || 'Not specified'}
                      </td>
                      <td className="px-6 py-4 text-slate-300 text-xs">
                        {formatApiDate(fir.date_of_registration)}
                      </td>
                      <td className="px-6 py-4">
                        {renderStatusBadge(fir.fir_status)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          {showApprove && (fir.fir_status === 'PENDING_SI_APPROVAL' || fir.fir_status === 'SUBMITTED') && (
                            <>
                              <button 
                                onClick={() => handleApproveFir(fir.id)}
                                className="bg-green-600 hover:bg-green-500 text-white font-bold px-2.5 py-1.5 rounded text-xs transition-colors flex items-center shadow"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                Approve
                              </button>
                              <button 
                                onClick={() => setSelectedFir(fir)}
                                className="bg-red-900/40 hover:bg-red-900/70 text-red-300 border border-red-800 font-medium px-2.5 py-1.5 rounded text-xs transition-colors"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {showApprove && (
                            <button
                              onClick={() => setSelectedFir(fir)}
                              className="bg-yellow-600/80 hover:bg-yellow-500 text-slate-950 font-bold px-2.5 py-1.5 rounded text-xs transition-colors"
                            >
                              Review
                            </button>
                          )}
                          <button 
                            onClick={() => navigate(`/cases/${fir.id}`)}
                            className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded text-xs font-medium transition-colors"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredCases.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                        <ShieldCheck className="w-12 h-12 mx-auto text-slate-700 mb-2" />
                        <p className="text-base font-semibold text-slate-400">No FIR records found in this category.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* Review Modal */}
      {selectedFir && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-yellow-800/60 rounded-xl w-full max-w-2xl overflow-hidden my-8 shadow-2xl">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-yellow-950/40">
              <div>
                <h3 className="font-bold text-white text-lg flex items-center">
                  <ShieldCheck className="w-5 h-5 text-yellow-400 mr-2" />
                  FIR SI REVIEW: {selectedFir.fir_number || selectedFir.case_id_display}
                </h3>
                <p className="text-xs text-yellow-400">Station Officer Legal Verification & Authorization</p>
              </div>
              <button onClick={() => setSelectedFir(null)} className="text-slate-400 hover:text-white text-2xl font-bold">&times;</button>
            </div>
            
            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4 text-sm bg-slate-950 p-4 rounded-lg border border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">FIR Number</p>
                  <p className="font-mono font-bold text-blue-400 text-base">{selectedFir.fir_number}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Police Station</p>
                  <p className="font-semibold text-white">{selectedFir.station_id || 'PS-CENTRAL-01'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">District & State</p>
                  <p className="font-semibold text-white">{selectedFir.district}, {selectedFir.state}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Date Registered</p>
                  <p className="font-semibold text-white">{formatApiDateTime(selectedFir.date_of_registration)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-500 uppercase font-semibold">Offence / IPC Sections</p>
                  <p className="font-bold text-yellow-400 text-base">{selectedFir.offence_sections}</p>
                </div>
                {selectedFir.complainant_info && (
                  <div className="col-span-2">
                    <p className="text-xs text-slate-500 uppercase font-semibold">Complainant Details</p>
                    <p className="font-medium text-white">{selectedFir.complainant_info}</p>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs text-slate-400 uppercase font-semibold mb-1">Brief Statement & Offence Narrative</p>
                <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {selectedFir.description}
                </div>
              </div>

              {selectedFir.integrity_hash && (
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Canonical SHA-256 Hash:</span>
                  <span className="font-mono text-blue-400 text-[11px] truncate max-w-sm">{selectedFir.integrity_hash}</span>
                </div>
              )}

              {selectedFir.rejection_reason && (
                <div className="bg-red-950/40 p-3 rounded-lg border border-red-900/60 text-xs">
                  <p className="text-red-400 font-bold uppercase mb-1">Previous Rejection Reason:</p>
                  <p className="text-red-300 font-medium">{selectedFir.rejection_reason}</p>
                </div>
              )}

              <div className="border-t border-slate-800 pt-4 space-y-2">
                <label className="block text-xs font-semibold text-slate-400 uppercase">Rejection Reason (Required if clicking REJECT FIR)</label>
                <input 
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Incomplete facts or correction required in offence section..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between">
              <button 
                onClick={() => { setSelectedFir(null); navigate(`/cases/${selectedFir.id}`); }}
                className="text-xs text-slate-400 hover:text-white font-medium underline"
              >
                View Full Investigation Page
              </button>
              {showApprove && (
              <div className="flex space-x-3">
                <button 
                  onClick={() => handleRejectFir(selectedFir.id)} 
                  className="px-4 py-2 bg-red-900/40 hover:bg-red-900/60 text-red-300 border border-red-800 rounded-lg font-semibold text-sm transition-colors"
                >
                  REJECT FIR
                </button>
                <button 
                  onClick={() => handleApproveFir(selectedFir.id)} 
                  className="px-5 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold text-sm transition-colors shadow-lg shadow-green-900/30"
                >
                  APPROVE FIR
                </button>
              </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SIApprovals;
