import React, { useState } from 'react';
import { Save } from 'lucide-react';

export const CDRForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [callTime, setCallTime] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/cdr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ phone_number: phoneNumber, call_time: new Date(callTime).toISOString() })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Phone Number</label>
        <input type="text" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Call Time</label>
        <input type="datetime-local" value={callTime} onChange={e => setCallTime(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};

export const FinancialForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [txnId, setTxnId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/financial`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ transaction_id: txnId, amount: parseFloat(amount), date_time: new Date(date).toISOString(), transaction_type: "Bank Transfer" })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Transaction ID</label>
        <input type="text" value={txnId} onChange={e => setTxnId(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Amount</label>
        <input type="number" value={amount} onChange={e => setAmount(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Date Time</label>
        <input type="datetime-local" value={date} onChange={e => setDate(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};

export const CCTVForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [cameraId, setCameraId] = useState('');
  const [location, setLocation] = useState('');
  const [captureTime, setCaptureTime] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/cctv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ camera_id: cameraId, location, capture_timestamp: new Date(captureTime).toISOString() })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Camera ID</label>
        <input type="text" value={cameraId} onChange={e => setCameraId(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Location</label>
        <input type="text" value={location} onChange={e => setLocation(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Capture Time</label>
        <input type="datetime-local" value={captureTime} onChange={e => setCaptureTime(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};

export const VehicleForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [regNum, setRegNum] = useState('');
  const [type, setType] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/vehicles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ registration_number: regNum, vehicle_type: type })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Registration Number</label>
        <input type="text" value={regNum} onChange={e => setRegNum(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Vehicle Type</label>
        <input type="text" value={type} onChange={e => setType(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};

export const LocationForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [locName, setLocName] = useState('');
  const [address, setAddress] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/locations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ location_name: locName, address })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Location Name</label>
        <input type="text" value={locName} onChange={e => setLocName(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Address</label>
        <input type="text" value={address} onChange={e => setAddress(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};

export const StatementForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [personRef, setPersonRef] = useState('');
  const [statementText, setStatementText] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/statements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ person_reference: personRef, statement_type: 'Witness', statement_text: statementText })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Person Reference</label>
        <input type="text" value={personRef} onChange={e => setPersonRef(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Statement</label>
        <textarea value={statementText} onChange={e => setStatementText(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500 h-24" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};

export const ITForm = ({ caseId, onSuccess, onCancel }: { caseId: number, onSuccess: () => void, onCancel: () => void }) => {
  const [platform, setPlatform] = useState('');
  const [identifier, setIdentifier] = useState('');
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    await fetch(`http://localhost:8000/cases/${caseId}/it_records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ platform, identifier, record_type: 'IP_LOG' })
    });
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Platform (e.g., WhatsApp, Meta)</label>
        <input type="text" value={platform} onChange={e => setPlatform(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Identifier (Phone/Email/Username)</label>
        <input type="text" value={identifier} onChange={e => setIdentifier(e.target.value)} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500" />
      </div>
      <div className="flex justify-end space-x-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">Cancel</button>
        <button type="submit" className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center">
          <Save className="w-4 h-4 mr-1" /> Save
        </button>
      </div>
    </form>
  );
};
