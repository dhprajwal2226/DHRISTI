import { useState } from 'react';
import { Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_BASE, readApiError, NETWORK_ERROR_MESSAGE } from '../lib/auth';

const Login = ({ setAuth }: { setAuth: (val: boolean) => void }) => {
  const [officerId, setOfficerId] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  
  const navigate = useNavigate();

  // Step 1: validate credentials and request an OTP. Also used to request a fresh OTP.
  const requestOtp = async (isResend: boolean) => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    setInfo('');
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officer_id: officerId, mobile_number: mobileNumber, password })
      });
      if (res.ok) {
        const data = await res.json();
        // The backend only returns mock_otp in demo mode; never show anything otherwise.
        setDemoOtp(typeof data?.mock_otp === 'string' && data.mock_otp.trim() ? data.mock_otp : '');
        setOtp('');
        setStep(2);
        if (isResend) setInfo('A new OTP has been requested.');
      } else {
        setError(await readApiError(res, 'Login failed'));
      }
    } catch (err) {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    requestOtp(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    setInfo('');
    try {
      const res = await fetch(`${API_BASE}/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officer_id: officerId, otp_code: otp })
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('token', data.access_token);
        setAuth(true);
        navigate('/');
      } else {
        setError(await readApiError(res, 'OTP verification failed'));
      }
    } catch (err) {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-800 rounded-xl shadow-2xl overflow-hidden border border-slate-700">
        <div className="bg-slate-950 p-6 flex flex-col items-center border-b border-slate-800">
          <div className="w-16 h-16 bg-blue-900/30 rounded-full flex items-center justify-center mb-4">
            <Shield className="w-8 h-8 text-blue-500" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">PRAMANA</h1>
          <p className="text-slate-400 text-sm mt-1 text-center">Police Evidence & Case Data Collection System</p>
          <p className="text-blue-500 text-xs font-semibold mt-2 uppercase tracking-wider">Structured. Verified. Traceable.</p>
        </div>
        
        <div className="p-8">
          {error && (
            <div role="alert" className="bg-red-900/50 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg mb-6 text-sm whitespace-pre-line">
              {error}
            </div>
          )}
          {info && (
            <div className="bg-blue-900/30 border border-blue-500/40 text-blue-200 px-4 py-3 rounded-lg mb-6 text-sm">
              {info}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Officer ID</label>
                <input 
                  type="text" 
                  value={officerId}
                  onChange={(e) => setOfficerId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  placeholder="e.g. OFF-101"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Registered Mobile Number</label>
                <input 
                  type="tel" 
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  placeholder="10-digit number"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Password</label>
                <input 
                  type="password" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  placeholder="••••••••"
                  required
                />
              </div>
              <button 
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Please wait...' : 'Continue'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div className="text-center mb-6">
                <p className="text-slate-300 text-sm">Enter the 6-digit OTP sent to your registered mobile number.</p>
              </div>
              {demoOtp && (
                <div className="bg-yellow-900/30 border border-yellow-600/50 text-yellow-200 px-4 py-3 rounded-lg text-sm text-center">
                  DEMO MODE - your OTP is <span className="font-mono font-bold tracking-widest">{demoOtp}</span>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1 text-center">OTP Code</label>
                <input 
                  type="text" 
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white text-center text-2xl tracking-[0.5em] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  placeholder="------"
                  maxLength={6}
                  required
                />
              </div>
              <button 
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Verifying...' : 'Verify OTP'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => requestOtp(true)}
                className="w-full text-blue-400 hover:text-blue-300 text-sm font-medium transition-colors disabled:opacity-50"
              >
                Request a new OTP
              </button>
              <button 
                type="button"
                onClick={() => { setStep(1); setError(''); setInfo(''); setDemoOtp(''); }}
                className="w-full text-slate-400 hover:text-white text-sm font-medium transition-colors"
              >
                Change Mobile Number
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
