import React, { useState } from 'react';
import { Save, AlertTriangle } from 'lucide-react';
import { API_BASE, authHeaders, readApiError, NETWORK_ERROR_MESSAGE } from '../lib/auth';

type FormProps = { caseId: number, onSuccess: () => void, onCancel: () => void };

const INPUT_CLASS = 'w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:ring-blue-500';
const LABEL_CLASS = 'block text-xs font-medium text-slate-400 mb-1';

// A datetime-local value -> ISO string, or null when it is not a valid date.
const toIso = (value: string): string | null => {
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d.toISOString();
};

// Shared submit logic: POST, treat anything but a 2xx as a failure, surface the backend's
// error inside the form, and call onSuccess ONLY when the backend confirmed the save.
const useRecordSubmit = (caseId: number, path: string, onSuccess: () => void) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (body: Record<string, unknown>) => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/cases/${caseId}/${path}`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        setError(await readApiError(res, 'Could not save the record'));
        return;
      }
      onSuccess();
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setSubmitting(false);
    }
  };

  return { submitting, error, setError, submit };
};

const FormShell = ({ onSubmit, onCancel, submitting, error, children }: {
  onSubmit: (e: React.FormEvent) => void,
  onCancel: () => void,
  submitting: boolean,
  error: string,
  children: React.ReactNode
}) => (
  <form onSubmit={onSubmit} className="space-y-4">
    {error && (
      <div role="alert" className="bg-red-900/30 border border-red-500/50 text-red-300 px-3 py-2 rounded-lg text-xs flex items-start whitespace-pre-line">
        <AlertTriangle className="w-4 h-4 mr-2 flex-shrink-0" />
        <p>{error}</p>
      </div>
    )}
    {children}
    <div className="flex justify-end space-x-2 pt-2">
      <button type="button" onClick={onCancel} disabled={submitting} className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors disabled:opacity-50">Cancel</button>
      <button type="submit" disabled={submitting} className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center disabled:opacity-50 disabled:cursor-not-allowed">
        <Save className="w-4 h-4 mr-1" /> {submitting ? 'Saving...' : 'Save'}
      </button>
    </div>
  </form>
);

// POST /cases/{id}/cdr  (CDRRecordCreate: phone_number, call_time required)
export const CDRForm = ({ caseId, onSuccess, onCancel }: FormProps) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [callTime, setCallTime] = useState('');
  const { submitting, error, setError, submit } = useRecordSubmit(caseId, 'cdr', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const iso = toIso(callTime);
    if (!iso) { setError('Call time is not a valid date and time.'); return; }
    submit({ phone_number: phoneNumber, call_time: iso });
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Phone Number</label>
        <input type="text" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Call Time</label>
        <input type="datetime-local" value={callTime} onChange={e => setCallTime(e.target.value)} required className={INPUT_CLASS} />
      </div>
    </FormShell>
  );
};

// POST /cases/{id}/financial  (FinancialRecordCreate: transaction_id, date_time, amount, transaction_type required)
export const FinancialForm = ({ caseId, onSuccess, onCancel }: FormProps) => {
  const [txnId, setTxnId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const { submitting, error, setError, submit } = useRecordSubmit(caseId, 'financial', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const iso = toIso(date);
    if (!iso) { setError('Date time is not a valid date and time.'); return; }
    const amt = parseFloat(amount);
    if (isNaN(amt)) { setError('Amount must be a number.'); return; }
    submit({ transaction_id: txnId, amount: amt, date_time: iso, transaction_type: 'Bank Transfer' });
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Transaction ID</label>
        <input type="text" value={txnId} onChange={e => setTxnId(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Amount</label>
        <input type="number" step="any" value={amount} onChange={e => setAmount(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Date Time</label>
        <input type="datetime-local" value={date} onChange={e => setDate(e.target.value)} required className={INPUT_CLASS} />
      </div>
    </FormShell>
  );
};

export type EvidenceOption = { id: number, evidence_id_display: string, file_name: string };

// POST /cases/{id}/cctv  (CCTVRecordCreate: capture_timestamp required; evidence_ref_id optional).
// The backend returns 404 "Evidence not found" if evidence_ref_id is not evidence of this same case.
export const CCTVForm = ({ caseId, onSuccess, onCancel, evidenceOptions = [] }: FormProps & { evidenceOptions?: EvidenceOption[] }) => {
  const [cameraId, setCameraId] = useState('');
  const [location, setLocation] = useState('');
  const [captureTime, setCaptureTime] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const { submitting, error, setError, submit } = useRecordSubmit(caseId, 'cctv', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const iso = toIso(captureTime);
    if (!iso) { setError('Capture time is not a valid date and time.'); return; }
    const body: Record<string, unknown> = { camera_id: cameraId, location, capture_timestamp: iso };
    if (evidenceRef !== '') body.evidence_ref_id = parseInt(evidenceRef, 10);
    submit(body);
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Camera ID</label>
        <input type="text" value={cameraId} onChange={e => setCameraId(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Location</label>
        <input type="text" value={location} onChange={e => setLocation(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Capture Time</label>
        <input type="datetime-local" value={captureTime} onChange={e => setCaptureTime(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Linked Evidence (optional)</label>
        <select value={evidenceRef} onChange={e => setEvidenceRef(e.target.value)} className={INPUT_CLASS}>
          <option value="">None</option>
          {evidenceOptions.map(ev => (
            <option key={ev.id} value={ev.id}>{ev.evidence_id_display} - {ev.file_name}</option>
          ))}
        </select>
      </div>
    </FormShell>
  );
};

// POST /cases/{id}/vehicles  (VehicleRecordCreate: registration_number required)
export const VehicleForm = ({ caseId, onSuccess, onCancel }: FormProps) => {
  const [regNum, setRegNum] = useState('');
  const [type, setType] = useState('');
  const { submitting, error, submit } = useRecordSubmit(caseId, 'vehicles', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit({ registration_number: regNum, vehicle_type: type });
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Registration Number</label>
        <input type="text" value={regNum} onChange={e => setRegNum(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Vehicle Type</label>
        <input type="text" value={type} onChange={e => setType(e.target.value)} required className={INPUT_CLASS} />
      </div>
    </FormShell>
  );
};

// POST /cases/{id}/locations  (LocationRecordCreate: location_name required)
export const LocationForm = ({ caseId, onSuccess, onCancel }: FormProps) => {
  const [locName, setLocName] = useState('');
  const [address, setAddress] = useState('');
  const { submitting, error, submit } = useRecordSubmit(caseId, 'locations', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit({ location_name: locName, address });
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Location Name</label>
        <input type="text" value={locName} onChange={e => setLocName(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Address</label>
        <input type="text" value={address} onChange={e => setAddress(e.target.value)} required className={INPUT_CLASS} />
      </div>
    </FormShell>
  );
};

// POST /cases/{id}/statements  (StatementRecordCreate: person_reference, statement_type, statement_text required)
export const StatementForm = ({ caseId, onSuccess, onCancel }: FormProps) => {
  const [personRef, setPersonRef] = useState('');
  const [statementText, setStatementText] = useState('');
  const { submitting, error, submit } = useRecordSubmit(caseId, 'statements', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit({ person_reference: personRef, statement_type: 'Witness', statement_text: statementText });
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Person Reference</label>
        <input type="text" value={personRef} onChange={e => setPersonRef(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Statement</label>
        <textarea value={statementText} onChange={e => setStatementText(e.target.value)} required className={`${INPUT_CLASS} h-24`} />
      </div>
    </FormShell>
  );
};

// POST /cases/{id}/it-records  (ITRecordCreate: record_type required; suspect_info, narrative optional).
// The previous form sent "platform" and "identifier", which the backend does not define and silently dropped.
export const ITForm = ({ caseId, onSuccess, onCancel }: FormProps) => {
  const [recordType, setRecordType] = useState('IT-1');
  const [suspectInfo, setSuspectInfo] = useState('');
  const [narrative, setNarrative] = useState('');
  const { submitting, error, submit } = useRecordSubmit(caseId, 'it-records', onSuccess);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit({ record_type: recordType, suspect_info: suspectInfo, narrative });
  };

  return (
    <FormShell onSubmit={handleSubmit} onCancel={onCancel} submitting={submitting} error={error}>
      <div>
        <label className={LABEL_CLASS}>Record Type</label>
        <select value={recordType} onChange={e => setRecordType(e.target.value)} className={INPUT_CLASS}>
          <option value="IT-1">IT-1</option>
          <option value="IT-2">IT-2</option>
        </select>
      </div>
      <div>
        <label className={LABEL_CLASS}>Suspect Info (platform, phone / email / username)</label>
        <input type="text" value={suspectInfo} onChange={e => setSuspectInfo(e.target.value)} required className={INPUT_CLASS} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Narrative</label>
        <textarea value={narrative} onChange={e => setNarrative(e.target.value)} className={`${INPUT_CLASS} h-24`} />
      </div>
    </FormShell>
  );
};
