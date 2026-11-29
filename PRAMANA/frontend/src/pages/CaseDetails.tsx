import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Upload, CheckCircle, AlertTriangle, FileWarning, PlusCircle, Link as LinkIcon, Database, Clock, XCircle, CheckCircle2, Play } from 'lucide-react';
import { Modal } from '../components/Modal';
import { CDRForm, FinancialForm, CCTVForm, VehicleForm, LocationForm, StatementForm, ITForm } from '../components/DataCollectionForms';
import RecordsPanel, { type CaseRecords } from '../components/RecordsPanel';
import { formatApiDateTime } from '../lib/utils';
import {
  API_BASE, authHeaders, readApiError, NETWORK_ERROR_MESSAGE, getCurrentRole,
  canApproveOrReject, canStartInvestigation, canArchiveEvidence, canVerifyIntegrity, canViewAuditLogs
} from '../lib/auth';

const CaseDetails = () => {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const [caseData, setCaseData] = useState<any>(null);
  const [evidenceList, setEvidenceList] = useState<any[]>([]);
  const [ledgerLogs, setLedgerLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loadError, setLoadError] = useState('');
  const [records, setRecords] = useState<CaseRecords | null>(null);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsError, setRecordsError] = useState('');

  // UI visibility only; the backend enforces every permission.
  const role = getCurrentRole();
  const showApprove = canApproveOrReject(role);
  const showStart = canStartInvestigation(role);
  const showArchive = canArchiveEvidence(role);
  const showVerify = canVerifyIntegrity(role);
  const showAudit = canViewAuditLogs(role);
  
  // Upload State
  const [file, setFile] = useState<File | null>(null);
  const [evidenceType, setEvidenceType] = useState('Document');
  const [description, setDescription] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');

  // SI Action State
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  
  // Modal State
  const [modalType, setModalType] = useState<string | null>(null);

  const fetchRecords = async () => {
    setRecordsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/cases/${caseId}/records`, { headers: authHeaders() });
      if (res.ok) {
        setRecords(await res.json());
        setRecordsError('');
      } else {
        setRecordsError(await readApiError(res, 'Could not load records'));
      }
    } catch (e) {
      setRecordsError(NETWORK_ERROR_MESSAGE);
    } finally {
      setRecordsLoading(false);
    }
  };

  // Single refresh used on load and after every successful action / record save.
  const fetchCaseDetails = async () => {
    try {
      const headers = authHeaders();

      const res = await fetch(`${API_BASE}/cases/${caseId}`, { headers });
      if (res.ok) {
        setCaseData(await res.json());
        setLoadError('');
      } else {
        setLoadError(await readApiError(res, 'Could not load this case'));
      }

      const evRes = await fetch(`${API_BASE}/cases/${caseId}/evidence`, { headers });
      if (evRes.ok) {
        setEvidenceList(await evRes.json());
      }

      // Audit logs are Supervisor/Admin only on the backend; skip the call for other roles.
      if (showAudit) {
        const lgRes = await fetch(`${API_BASE}/audit-logs`, { headers });
        if (lgRes.ok) {
          setLedgerLogs(await lgRes.json());
        }
      }
    } catch (e) {
      console.error(e);
      setLoadError(NETWORK_ERROR_MESSAGE);
    }
    await fetchRecords();
  };

  useEffect(() => {
    fetchCaseDetails();
  }, [caseId]);

  const handleApproveFir = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/approve`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchCaseDetails();
        alert('✓ FIR Approved Successfully! Investigation can now begin.');
      } else {
        alert(`Approval failed: ${await readApiError(res, 'Approval failed')}`);
      }
    } catch (e) {
      alert('Network error during FIR approval');
    }
  };

  const handleRejectFir = async () => {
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
        setShowRejectInput(false);
        setRejectionReason('');
        fetchCaseDetails();
        alert('FIR has been REJECTED.');
      } else {
        alert(`Rejection failed: ${await readApiError(res, 'Rejection failed')}`);
      }
    } catch (e) {
      alert('Network error during FIR rejection');
    }
  };

  const handleStartInvestigation = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/start-investigation`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchCaseDetails();
        alert('✓ Investigation Activated! Data collection and evidence collection tools are now available.');
      } else {
        alert(`Start Investigation failed: ${await readApiError(res, 'Start Investigation failed')}`);
      }
    } catch (e) {
      alert('Network error during starting investigation');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    setUploadSuccess('');
    
    if (!file) {
      setUploadError('Please select a file.');
      return;
    }
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('evidence_type', evidenceType);
    formData.append('description', description);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/evidence`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });
      
      if (res.ok) {
        setUploadSuccess('Evidence successfully registered and hashed in the ledger.');
        setFile(null);
        setDescription('');
        fetchCaseDetails();
      } else {
        setUploadError(await readApiError(res, 'Upload failed'));
      }
    } catch (e) {
      setUploadError('Network error during upload');
    }
  };

  const handleVerify = async (evidenceId: number) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/evidence/${evidenceId}/verify`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!res.ok) {
        alert(`Verification Failed: ${await readApiError(res, 'Verification failed')}`);
        return;
      }
      const data = await res.json();
      if (data.status === 'VERIFIED' || data.verified) {
        alert(`✓ INTEGRITY VERIFIED\nEvidence ID: ${data.evidence_id}\nSHA-256 Hash: ${data.stored_hash}`);
      } else {
        alert(`⚠️ INTEGRITY VIOLATION DETECTED!\nEvidence ID: ${data.evidence_id}\nStored Hash: ${data.stored_hash}\nCalculated Hash: ${data.calculated_hash}`);
      }
      fetchCaseDetails();
    } catch (e) {
      alert('Network error during verification');
    }
  };

  const handleVerifyCaseIntegrity = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/verify-integrity`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!res.ok) {
        alert(`Case Verification Failed: ${await readApiError(res, 'Case verification failed')}`);
        return;
      }
      const data = await res.json();
      if (data.verified) {
        alert(`✓ CASE DATA INTEGRITY VERIFIED\nCase ID: ${data.case_id}\nStored Hash matches current record representation.`);
      } else {
        alert(`⚠️ CASE DATA INTEGRITY VIOLATION DETECTED!\nCase ID: ${data.case_id}\nStored Hash: ${data.stored_hash}\nCalculated Record Hash: ${data.calculated_hash}`);
      }
      fetchCaseDetails();
    } catch (e) {
      alert('Network error during case verification');
    }
  };

  const handleArchive = async (evidenceId: number) => {
    if (!confirm('Are you sure you want to archive this evidence?')) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:8000/cases/${caseId}/evidence/${evidenceId}/archive`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        alert('Evidence archived successfully');
        fetchCaseDetails();
      } else {
        alert(`Archive failed: ${await readApiError(res, 'Archive failed')}`);
      }
    } catch (e) {
      alert('Network error during archive');
    }
  };

  // Called by all seven record forms after the backend confirmed the save.
  const handleRecordSaved = () => {
    setModalType(null);
    fetchCaseDetails();
  };

  if (!caseData) {
    if (loadError) {
      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
          <div role="alert" className="max-w-md w-full bg-slate-900 border border-red-800/60 rounded-xl p-6 text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-red-400 mx-auto" />
            <h2 className="text-white font-bold text-lg">Could not load this case</h2>
            <p className="text-sm text-red-300 whitespace-pre-line">{loadError}</p>
            <div className="flex justify-center space-x-3">
              <button onClick={() => navigate('/')} className="px-4 py-2 text-sm text-slate-300 hover:text-white border border-slate-700 rounded-lg transition-colors">Back to Dashboard</button>
              <button onClick={() => { setLoadError(''); fetchCaseDetails(); }} className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">Retry</button>
            </div>
          </div>
        </div>
      );
    }
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">Loading...</div>;
  }

  const isInvestigationAllowed = caseData.fir_status === 'APPROVED' || caseData.fir_status === 'INVESTIGATION_ACTIVE';
  const activeEvidenceCount = evidenceList.filter(e => e.status === 'ACTIVE').length;
  const isUploadDisabled = activeEvidenceCount >= 5 || !isInvestigationAllowed;
  const caseLogs = ledgerLogs.filter(l => l.case_id === caseData.case_id_display);

  const renderFirStatusBadge = () => {
    switch (caseData.fir_status) {
      case 'PENDING_SI_APPROVAL':
      case 'SUBMITTED':
        return (
          <div className="text-sm font-semibold px-3 py-1 bg-yellow-900/40 text-yellow-300 border border-yellow-800 rounded-full flex items-center">
            <Clock className="w-4 h-4 mr-1.5" />
            Pending SI Approval
          </div>
        );
      case 'APPROVED':
        return (
          <div className="text-sm font-semibold px-3 py-1 bg-blue-900/40 text-blue-300 border border-blue-800 rounded-full flex items-center">
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            Approved
          </div>
        );
      case 'INVESTIGATION_ACTIVE':
        return (
          <div className="text-sm font-semibold px-3 py-1 bg-green-900/40 text-green-300 border border-green-800 rounded-full flex items-center">
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            Investigation Active
          </div>
        );
      case 'REJECTED':
        return (
          <div className="text-sm font-semibold px-3 py-1 bg-red-900/40 text-red-300 border border-red-800 rounded-full flex items-center">
            <XCircle className="w-4 h-4 mr-1.5" />
            FIR Rejected
          </div>
        );
      default:
        return (
          <div className="text-sm font-semibold px-3 py-1 bg-slate-800 text-slate-300 border border-slate-700 rounded-full">
            {caseData.fir_status || 'Draft'}
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <header className="bg-slate-900 border-b border-slate-800 p-4 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button onClick={() => navigate('/')} className="text-slate-400 hover:text-white transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">FIR: {caseData.fir_number || caseData.case_id_display}</h1>
              <p className="text-xs text-slate-500">Case Ref: {caseData.case_id_display}</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <div className={`text-xs font-semibold px-3 py-1 rounded-full border flex items-center ${
              caseData.integrity_status === 'INTEGRITY_VIOLATION'
                ? 'bg-red-900/40 text-red-300 border-red-800'
                : 'bg-green-900/40 text-green-300 border-green-800'
            }`}>
              {caseData.integrity_status === 'INTEGRITY_VIOLATION' ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 mr-1 text-red-400" />
                  ⚠️ DATA INTEGRITY VIOLATION
                </>
              ) : (
                <>
                  <CheckCircle className="w-3.5 h-3.5 mr-1 text-green-400" />
                  ✓ DATA INTEGRITY VERIFIED
                </>
              )}
            </div>
            {renderFirStatusBadge()}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-4 lg:p-8">

        {loadError && (
          <div role="alert" className="bg-red-950/40 border border-red-800/60 text-red-300 rounded-lg px-4 py-3 mb-6 text-sm flex items-start justify-between gap-3">
            <p className="whitespace-pre-line">Could not refresh case data: {loadError}</p>
            <button onClick={() => fetchCaseDetails()} className="text-xs underline flex-shrink-0">Retry</button>
          </div>
        )}

        {/* SI Review Banner if Pending */}
        {(caseData.fir_status === 'PENDING_SI_APPROVAL' || caseData.fir_status === 'SUBMITTED') && (
          <div className="bg-slate-900 border border-yellow-700/60 rounded-xl p-5 mb-6 bg-yellow-950/20">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-white text-lg flex items-center">
                  <Clock className="w-5 h-5 mr-2 text-yellow-400" />
                  FIR Pending SI Review & Approval
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Submitted by officer on {formatApiDateTime(caseData.submitted_at || caseData.date_of_registration)}. Investigation features remain locked until approved by Station Officer.
                </p>
              </div>
              {!showApprove && (
                <p className="text-xs text-yellow-300/80">Awaiting review by a Station Officer or Department Supervisor.</p>
              )}
              {showApprove && (
              <div className="flex items-center space-x-3">
                <button 
                  onClick={() => setShowRejectInput(!showRejectInput)} 
                  className="px-4 py-2 bg-red-900/40 hover:bg-red-900/60 text-red-300 border border-red-800 rounded-lg font-semibold text-sm transition-colors"
                >
                  REJECT FIR
                </button>
                <button 
                  onClick={handleApproveFir} 
                  className="px-5 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold text-sm transition-colors shadow-lg shadow-green-900/30"
                >
                  APPROVE FIR
                </button>
              </div>
              )}
            </div>

            {showApprove && showRejectInput && (
              <div className="mt-4 pt-4 border-t border-slate-800 flex flex-col md:flex-row gap-3">
                <input 
                  type="text" 
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Enter rejection reason..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500"
                />
                <button 
                  onClick={handleRejectFir}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-semibold text-sm transition-colors"
                >
                  Confirm Rejection
                </button>
              </div>
            )}
          </div>
        )}

        {/* Start Investigation Banner if Approved */}
        {caseData.fir_status === 'APPROVED' && (
          <div className="bg-slate-900 border border-blue-700/60 rounded-xl p-5 mb-6 bg-blue-950/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-white text-lg flex items-center">
                <CheckCircle2 className="w-5 h-5 mr-2 text-blue-400" />
                FIR Approved by Station Officer!
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Click below to formally start active investigation and open evidence & data collection modules.
              </p>
            </div>
            {showStart ? (
              <button
                onClick={handleStartInvestigation}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-sm transition-colors shadow-lg shadow-blue-900/30 flex items-center justify-center space-x-2"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>START INVESTIGATION</span>
              </button>
            ) : (
              <p className="text-xs text-slate-400">The assigned Investigating Officer, Station Officer or Supervisor can start the investigation.</p>
            )}
          </div>
        )}

        {/* Rejected Banner */}
        {caseData.fir_status === 'REJECTED' && (
          <div className="bg-slate-900 border border-red-700/60 rounded-xl p-5 mb-6 bg-red-950/20">
            <h3 className="font-bold text-white text-lg flex items-center text-red-400">
              <XCircle className="w-5 h-5 mr-2 text-red-400" />
              FIR Returned / Rejected
            </h3>
            <p className="text-sm text-red-300 mt-2 font-medium bg-red-950/40 p-3 rounded border border-red-900/50">
              Reason: {caseData.rejection_reason || 'Additional information or clarification required.'}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Main Content Area */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="flex border-b border-slate-800">
                <button 
                  onClick={() => setActiveTab('overview')}
                  className={`flex-1 py-3 px-4 text-sm font-medium text-center border-b-2 transition-colors ${activeTab === 'overview' ? 'border-blue-500 text-blue-400 bg-slate-800/50' : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/30'}`}
                >
                  FIR Overview
                </button>
                <button 
                  onClick={() => setActiveTab('evidence')}
                  className={`flex-1 py-3 px-4 text-sm font-medium text-center border-b-2 transition-colors ${activeTab === 'evidence' ? 'border-blue-500 text-blue-400 bg-slate-800/50' : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/30'}`}
                >
                  Evidence Collection
                </button>
                <button 
                  onClick={() => setActiveTab('records')}
                  className={`flex-1 py-3 px-4 text-sm font-medium text-center border-b-2 transition-colors ${activeTab === 'records' ? 'border-blue-500 text-blue-400 bg-slate-800/50' : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/30'}`}
                >
                  Records
                </button>
                <button
                  onClick={() => setActiveTab('timeline')}
                  className={`flex-1 py-3 px-4 text-sm font-medium text-center border-b-2 transition-colors ${activeTab === 'timeline' ? 'border-blue-500 text-blue-400 bg-slate-800/50' : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/30'}`}
                >
                  FIR Timeline
                </button>
              </div>
              
              <div className="p-6">
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <h3 className="text-lg font-semibold text-white">FIR Details & Legal Summary</h3>
                      {showVerify && (
                        <button
                          onClick={handleVerifyCaseIntegrity}
                          className="bg-blue-900/40 hover:bg-blue-900/60 text-blue-400 border border-blue-800/50 px-3 py-1.5 rounded text-xs font-semibold flex items-center transition-colors"
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                          Verify Case Data Integrity
                        </button>
                      )}
                    </div>

                    {/* Data Integrity Banner */}
                    <div className={`p-4 rounded-lg border ${
                      caseData.integrity_status === 'INTEGRITY_VIOLATION'
                        ? 'bg-red-950/40 border-red-800/60 text-red-300'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}>
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Canonical Data Integrity Status</p>
                          <p className="text-sm font-semibold text-white">
                            {caseData.integrity_status === 'INTEGRITY_VIOLATION'
                              ? '⚠️ Current record does not match its stored integrity hash.'
                              : '✓ Stored integrity hash matches the current record.'}
                          </p>
                          {caseData.integrity_hash && (
                            <p className="text-xs font-mono text-slate-500 mt-1 truncate max-w-md">
                              Canonical SHA-256: {caseData.integrity_hash}
                            </p>
                          )}
                        </div>
                        <span className={`px-2 py-1 text-xs font-bold rounded ${
                          caseData.integrity_status === 'INTEGRITY_VIOLATION'
                            ? 'bg-red-900/50 text-red-300'
                            : 'bg-green-900/50 text-green-300'
                        }`}>
                          {caseData.integrity_status || 'VERIFIED'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-slate-500 mb-1">FIR Number</p>
                        <p className="font-mono font-bold text-blue-400 text-base">{caseData.fir_number}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 mb-1">Police Station</p>
                        <p className="font-medium text-white">{caseData.station_id || 'PS-CENTRAL-01'}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 mb-1">Date of Registration</p>
                        <p className="font-medium text-white">{formatApiDateTime(caseData.date_of_registration)}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 mb-1">Offence Sections</p>
                        <p className="font-semibold text-yellow-400">{caseData.offence_sections}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 mb-1">District & State</p>
                        <p className="font-medium text-white">{caseData.district}, {caseData.state}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 mb-1">Complainant Details</p>
                        <p className="font-medium text-white">{caseData.complainant_info || 'Confidential'}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-slate-500 mb-1 text-sm">FIR Incident Description</p>
                      <p className="text-white text-sm bg-slate-950 p-3 rounded-lg border border-slate-800 leading-relaxed">
                        {caseData.description}
                      </p>
                    </div>
                  </div>
                )}
                
                {activeTab === 'evidence' && (
                  <div className="space-y-6">
                    {/* Business Rule Warning if Not Approved */}
                    {!isInvestigationAllowed ? (
                      <div className="bg-yellow-950/40 border border-yellow-700/60 p-6 rounded-xl text-center space-y-2">
                        <Clock className="w-10 h-10 text-yellow-500 mx-auto" />
                        <h4 className="font-bold text-white text-lg">Investigation has not started.</h4>
                        <p className="text-sm text-yellow-300 max-w-md mx-auto">
                          Awaiting Station Officer (SI) approval for FIR: <span className="font-mono font-bold">{caseData.fir_number}</span>.
                        </p>
                        <p className="text-xs text-slate-400 pt-2">
                          Evidence collection, CDR uploads, CCTV, and statement logging are locked until the FIR is approved.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Evidence List & Integrity Dashboard */}
                        {evidenceList.length > 0 && (
                          <div className="space-y-4 mb-8">
                            <h3 className="text-md font-semibold text-white flex items-center">
                              <Database className="w-4 h-4 mr-2 text-blue-400" />
                              Evidence Integrity Dashboard
                            </h3>
                            {evidenceList.map(ev => (
                              <div key={ev.id} className={`bg-slate-950 border p-4 rounded-lg ${
                                ev.integrity_status === 'INTEGRITY_VIOLATION'
                                  ? 'border-red-800/80 bg-red-950/20'
                                  : 'border-slate-800'
                              }`}>
                                <div className="flex justify-between items-start mb-2">
                                  <div>
                                    <h4 className="font-bold text-white text-sm">{ev.evidence_id_display} <span className="text-slate-500 font-normal">({ev.evidence_type})</span></h4>
                                    <p className="text-xs text-slate-400">{ev.file_name} ({(ev.file_size / 1024).toFixed(1)} KB)</p>
                                  </div>
                                  <div className="flex items-center space-x-2">
                                    <span className={`px-2 py-0.5 text-xs font-semibold rounded ${
                                      ev.integrity_status === 'INTEGRITY_VIOLATION'
                                        ? 'bg-red-900/50 text-red-300 border border-red-700'
                                        : 'bg-green-900/30 text-green-400 border border-green-800/50'
                                    }`}>
                                      {ev.integrity_status === 'INTEGRITY_VIOLATION' ? '⚠️ INTEGRITY VIOLATION' : '✓ VERIFIED'}
                                    </span>
                                    <span className={`px-2 py-0.5 text-xs font-medium rounded ${ev.status === 'ACTIVE' ? 'bg-slate-800 text-slate-300' : 'bg-slate-900 text-slate-500'}`}>
                                      {ev.status}
                                    </span>
                                  </div>
                                </div>
                                <div className="bg-slate-900 p-2 rounded text-xs font-mono text-slate-400 flex items-center overflow-x-auto mb-3">
                                  <LinkIcon className="w-3 h-3 mr-2 flex-shrink-0" />
                                  <span className="truncate" title={ev.sha256_hash}>SHA256: {ev.sha256_hash}</span>
                                </div>
                                <div className="flex space-x-2">
                                  {showVerify && (
                                    <button
                                      onClick={() => handleVerify(ev.id)}
                                      className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded text-xs font-semibold transition-colors flex items-center"
                                    >
                                      <CheckCircle className="w-3.5 h-3.5 mr-1" />
                                      Verify Integrity
                                    </button>
                                  )}
                                  {showAudit && (
                                    <button
                                      onClick={() => navigate('/ledger')}
                                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-3 py-1.5 rounded text-xs font-medium transition-colors"
                                    >
                                      View Ledger
                                    </button>
                                  )}
                                  {showArchive && ev.status === 'ACTIVE' && (
                                    <button 
                                      onClick={() => handleArchive(ev.id)}
                                      className="bg-red-900/20 hover:bg-red-900/40 text-red-400 border border-red-900/50 px-3 py-1.5 rounded text-xs font-medium transition-colors ml-auto"
                                    >
                                      Archive
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
                          <h3 className="text-md font-semibold text-white mb-4 flex items-center">
                            <Upload className="w-4 h-4 mr-2 text-blue-400" />
                            Upload Digital Evidence
                          </h3>
                          
                          {activeEvidenceCount >= 5 && (
                            <div className="bg-yellow-900/30 border border-yellow-500/50 text-yellow-300 px-4 py-3 rounded-lg mb-4 text-sm flex items-start">
                              <AlertTriangle className="w-5 h-5 mr-2 flex-shrink-0" />
                              <p>Maximum limit of 5 ACTIVE evidence files reached. You must archive an existing evidence item before uploading a new one.</p>
                            </div>
                          )}

                          {uploadError && (
                            <div className="bg-red-900/30 border border-red-500/50 text-red-300 px-4 py-3 rounded-lg mb-4 text-sm flex items-start">
                              <AlertTriangle className="w-5 h-5 mr-2 flex-shrink-0" />
                              <p>{uploadError}</p>
                            </div>
                          )}
                          
                          {uploadSuccess && (
                            <div className="bg-green-900/30 border border-green-500/50 text-green-300 px-4 py-3 rounded-lg mb-4 text-sm flex items-start">
                              <CheckCircle className="w-5 h-5 mr-2 flex-shrink-0" />
                              <p>{uploadSuccess}</p>
                            </div>
                          )}
                          
                          <form onSubmit={handleUpload} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-medium text-slate-400 mb-1">Evidence Type</label>
                                <select 
                                  value={evidenceType}
                                  onChange={(e) => setEvidenceType(e.target.value)}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500"
                                >
                                  <option>Document</option>
                                  <option>Image</option>
                                  <option>Video</option>
                                  <option>CCTV Footage</option>
                                  <option>Audio</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-400 mb-1">File</label>
                                <input 
                                  type="file" 
                                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                                  className="w-full text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-900 file:text-blue-200 hover:file:bg-blue-800"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-400 mb-1">Description / Notes</label>
                              <textarea 
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500 min-h-[80px]"
                                placeholder="Metadata or context regarding this evidence..."
                              />
                            </div>
                            <button type="submit" disabled={isUploadDisabled} className={`font-medium py-2 px-4 rounded-lg transition-colors text-sm w-full ${isUploadDisabled ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}>
                              Calculate Hash & Submit Evidence
                            </button>
                          </form>
                        </div>
                      </>
                    )}
                  </div>
                )}
                
                {activeTab === 'records' && (
                  <RecordsPanel records={records} loading={recordsLoading} error={recordsError} />
                )}

                {activeTab === 'timeline' && !showAudit && (
                  <p className="text-sm text-slate-400">
                    The audit timeline is available to Department Supervisors and System Administrators.
                  </p>
                )}

                {activeTab === 'timeline' && showAudit && (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-500 italic">Audit timeline loaded from blockchain / PostgreSQL ledger...</p>
                    <div className="relative border-l border-slate-700 ml-3 space-y-6">
                      {caseLogs.length === 0 && (
                        <div className="pl-6 relative">
                          <p className="text-xs text-slate-400">No events found for this FIR.</p>
                        </div>
                      )}
                      {caseLogs.map((log) => (
                        <div key={log.id} className="pl-6 relative">
                          <div className="absolute w-3 h-3 bg-blue-500 rounded-full -left-[6.5px] top-1"></div>
                          <p className="text-xs text-slate-400 mb-1">{formatApiDateTime(log.timestamp)}</p>
                          <p className="text-sm font-medium text-white">{log.action}</p>
                          <p className="text-xs text-slate-500">By User ID: {log.user_id || log.officer_id}</p>
                          <p className="text-xs text-slate-400 mt-1">{log.details || log.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          {/* Sidebar / Quick Actions */}
          <div className="space-y-6">
            <div className={`bg-slate-900 border border-slate-800 p-5 rounded-xl ${!isInvestigationAllowed ? 'opacity-50 pointer-events-none' : ''}`}>
              <h3 className="font-semibold text-white mb-1">Investigation Data Modules</h3>
              <p className="text-xs text-slate-400 mb-4">
                {!isInvestigationAllowed ? '🔒 Awaiting SI Approval' : 'PRAMANA Data Collection'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button disabled={!isInvestigationAllowed} onClick={() => setModalType('CDR')} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium py-2 px-3 rounded text-left transition-colors flex items-center justify-between">
                  <span>CDR Record</span>
                  <PlusCircle className="w-3 h-3 opacity-50" />
                </button>
                <button disabled={!isInvestigationAllowed} onClick={() => setModalType('Financial')} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium py-2 px-3 rounded text-left transition-colors flex items-center justify-between">
                  <span>Financial</span>
                  <PlusCircle className="w-3 h-3 opacity-50" />
                </button>
                {['IT-1/IT-2', 'CCTV', 'Vehicle', 'Location', 'Statement'].map((item) => (
                  <button key={item} disabled={!isInvestigationAllowed} onClick={() => setModalType(item)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium py-2 px-3 rounded text-left transition-colors flex items-center justify-between">
                    <span>{item}</span>
                    <PlusCircle className="w-3 h-3 opacity-50" />
                  </button>
                ))}
              </div>
            </div>
            
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl">
              <h3 className="font-semibold text-white mb-1 flex items-center">
                <FileWarning className="w-4 h-4 mr-2 text-yellow-500" />
                THRINETRA Integration
              </h3>
              <p className="text-xs text-slate-400 mb-3">PRAMANA Data Source Sync</p>
              <div className="flex items-center justify-between text-sm p-3 bg-slate-950 rounded-lg border border-slate-800">
                <span className="text-slate-300">Data Source Status</span>
                <span className={isInvestigationAllowed ? 'text-green-400 font-medium' : 'text-yellow-500 font-medium'}>
                  {isInvestigationAllowed ? 'Active / Ready' : 'Pending SI Approval'}
                </span>
              </div>
            </div>
          </div>
          
        </div>
      </div>
      
      <Modal isOpen={modalType === 'CDR'} onClose={() => setModalType(null)} title="Add CDR Record">
        <CDRForm caseId={parseInt(caseId!)} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>

      <Modal isOpen={modalType === 'Financial'} onClose={() => setModalType(null)} title="Add Financial Record">
        <FinancialForm caseId={parseInt(caseId!)} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>

      <Modal isOpen={modalType === 'IT-1/IT-2'} onClose={() => setModalType(null)} title="Add IT Record">
        <ITForm caseId={parseInt(caseId!)} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>
      
      <Modal isOpen={modalType === 'CCTV'} onClose={() => setModalType(null)} title="Add CCTV Record">
        <CCTVForm caseId={parseInt(caseId!)} evidenceOptions={evidenceList} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>

      <Modal isOpen={modalType === 'Vehicle'} onClose={() => setModalType(null)} title="Add Vehicle Record">
        <VehicleForm caseId={parseInt(caseId!)} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>

      <Modal isOpen={modalType === 'Location'} onClose={() => setModalType(null)} title="Add Location Record">
        <LocationForm caseId={parseInt(caseId!)} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>

      <Modal isOpen={modalType === 'Statement'} onClose={() => setModalType(null)} title="Add Statement">
        <StatementForm caseId={parseInt(caseId!)} onSuccess={handleRecordSaved} onCancel={() => setModalType(null)} />
      </Modal>
    </div>
  );
};

export default CaseDetails;
