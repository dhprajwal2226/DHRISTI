import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Shield, ArrowLeft, Search, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { formatApiDate } from '../lib/utils';

const AllCases = () => {
  const [cases, setCases] = useState<any[]>([]);
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);
  const navigate = useNavigate();

  useEffect(() => {
    fetchCases(initialQuery);
  }, [initialQuery]);

  const fetchCases = async (searchQuery = '') => {
    try {
      const token = localStorage.getItem('token');
      const url = searchQuery ? `http://localhost:8000/cases/search?q=${encodeURIComponent(searchQuery)}` : 'http://localhost:8000/cases/';
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCases(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCases(query);
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING_SI_APPROVAL':
      case 'SUBMITTED':
        return (
          <span className="px-2.5 py-1 bg-yellow-900/30 text-yellow-400 border border-yellow-800/50 rounded-full text-xs font-semibold inline-flex items-center">
            <Clock className="w-3 h-3 mr-1" />
            Pending SI Approval
          </span>
        );
      case 'APPROVED':
        return (
          <span className="px-2.5 py-1 bg-blue-900/30 text-blue-400 border border-blue-800/50 rounded-full text-xs font-semibold inline-flex items-center">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Approved
          </span>
        );
      case 'INVESTIGATION_ACTIVE':
        return (
          <span className="px-2.5 py-1 bg-green-900/30 text-green-400 border border-green-800/50 rounded-full text-xs font-semibold inline-flex items-center">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Investigation Active
          </span>
        );
      case 'REJECTED':
        return (
          <span className="px-2.5 py-1 bg-red-900/30 text-red-400 border border-red-800/50 rounded-full text-xs font-semibold inline-flex items-center">
            <XCircle className="w-3 h-3 mr-1" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 bg-slate-800 text-slate-300 border border-slate-700 rounded-full text-xs font-medium">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <header className="bg-slate-900 border-b border-slate-800 p-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button onClick={() => navigate('/')} className="text-slate-400 hover:text-white transition-colors">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex items-center space-x-2">
            <Shield className="w-6 h-6 text-blue-500" />
            <h1 className="font-bold text-white text-xl">All FIRs & Cases</h1>
          </div>
        </div>
        <form onSubmit={handleSearch} className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 w-full max-w-md">
          <Search className="w-4 h-4 text-slate-500 mr-2" />
          <input 
            type="text" 
            placeholder="Search by Case ID or FIR Number..." 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-transparent border-none text-sm w-full focus:outline-none text-white placeholder-slate-500"
          />
        </form>
      </header>

      <main className="flex-1 p-8 overflow-y-auto">
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex justify-between items-center">
            <h3 className="font-semibold text-white">FIR Directory</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/50 text-slate-400 uppercase text-xs">
                <tr>
                  <th className="px-6 py-3 font-medium">Case ID</th>
                  <th className="px-6 py-3 font-medium">FIR Number</th>
                  <th className="px-6 py-3 font-medium">Offence Sections</th>
                  <th className="px-6 py-3 font-medium">Date Registered</th>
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
                      No FIR records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AllCases;
