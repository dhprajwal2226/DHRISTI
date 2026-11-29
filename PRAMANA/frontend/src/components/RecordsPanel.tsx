import { formatApiDateTime } from '../lib/utils';

// Shape of GET /cases/{case_id}/records (backend app/api/records.py: get_case_records).
// Each list holds the full ORM row; the column keys below are the real model columns.
export type CaseRecords = {
  it_records?: any[];
  cdr?: any[];
  financial?: any[];
  cctv?: any[];
  vehicles?: any[];
  locations?: any[];
  statements?: any[];
};

type Column = { key: string, label: string, kind?: 'datetime' | 'amount' | 'coord' };
type Section = { field: keyof CaseRecords, title: string, columns: Column[] };

const SECTIONS: Section[] = [
  {
    field: 'cdr', title: 'CDR Records',
    columns: [
      { key: 'phone_number', label: 'Phone' },
      { key: 'other_phone', label: 'Other Party' },
      { key: 'call_time', label: 'Call Time', kind: 'datetime' },
      { key: 'duration_seconds', label: 'Duration (s)' },
      { key: 'call_type', label: 'Type' },
      { key: 'cell_tower_id', label: 'Cell Tower' },
      { key: 'imei', label: 'IMEI' },
    ],
  },
  {
    field: 'financial', title: 'Financial Records',
    columns: [
      { key: 'transaction_id', label: 'Transaction ID' },
      { key: 'date_time', label: 'Date / Time', kind: 'datetime' },
      { key: 'sender', label: 'Sender' },
      { key: 'receiver', label: 'Receiver' },
      { key: 'amount', label: 'Amount', kind: 'amount' },
      { key: 'transaction_type', label: 'Type' },
      { key: 'bank_name', label: 'Bank' },
    ],
  },
  {
    field: 'cctv', title: 'CCTV Records',
    columns: [
      { key: 'camera_id', label: 'Camera' },
      { key: 'location', label: 'Location' },
      { key: 'capture_timestamp', label: 'Captured', kind: 'datetime' },
      { key: 'description', label: 'Description' },
      { key: 'evidence_ref_id', label: 'Evidence Ref' },
    ],
  },
  {
    field: 'vehicles', title: 'Vehicle Records',
    columns: [
      { key: 'registration_number', label: 'Registration' },
      { key: 'vehicle_type', label: 'Type' },
      { key: 'make_model', label: 'Make / Model' },
      { key: 'color', label: 'Color' },
      { key: 'source', label: 'Source' },
      { key: 'notes', label: 'Notes' },
    ],
  },
  {
    field: 'locations', title: 'Location Records',
    columns: [
      { key: 'location_name', label: 'Name' },
      { key: 'address', label: 'Address' },
      { key: 'latitude', label: 'Latitude', kind: 'coord' },
      { key: 'longitude', label: 'Longitude', kind: 'coord' },
      { key: 'description', label: 'Description' },
    ],
  },
  {
    field: 'statements', title: 'Statements',
    columns: [
      { key: 'person_reference', label: 'Person' },
      { key: 'statement_type', label: 'Type' },
      { key: 'statement_text', label: 'Statement' },
      { key: 'recorded_at', label: 'Recorded', kind: 'datetime' },
    ],
  },
  {
    field: 'it_records', title: 'IT Records (IT-1 / IT-2)',
    columns: [
      { key: 'record_type', label: 'Type' },
      { key: 'date_logged', label: 'Logged', kind: 'datetime' },
      { key: 'suspect_info', label: 'Suspect Info' },
      { key: 'narrative', label: 'Narrative' },
    ],
  },
];

const renderCell = (row: any, col: Column): string => {
  const v = row?.[col.key];
  if (v === null || v === undefined || v === '') return '—';
  if (col.kind === 'datetime') return formatApiDateTime(String(v));
  if (col.kind === 'amount') {
    const n = Number(v);
    return isNaN(n) ? String(v) : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (col.kind === 'coord') {
    const n = Number(v);
    return isNaN(n) ? String(v) : n.toFixed(6);
  }
  return String(v);
};

const RecordsPanel = ({ records, loading, error }: { records: CaseRecords | null, loading: boolean, error: string }) => {
  if (loading && !records) {
    return <p className="text-sm text-slate-400">Loading records...</p>;
  }
  if (error && !records) {
    return (
      <div role="alert" className="bg-red-900/30 border border-red-500/50 text-red-300 px-4 py-3 rounded-lg text-sm whitespace-pre-line">
        Could not load records: {error}
      </div>
    );
  }

  const total = records ? SECTIONS.reduce((n, s) => n + (records[s.field]?.length ?? 0), 0) : 0;

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="bg-yellow-900/30 border border-yellow-600/50 text-yellow-300 px-4 py-2 rounded-lg text-xs whitespace-pre-line">
          Records may be out of date: {error}
        </div>
      )}
      {total === 0 && (
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-6 text-center text-sm text-slate-400">
          No data records have been added to this case yet.
        </div>
      )}
      {SECTIONS.map(section => {
        const rows = records?.[section.field] ?? [];
        if (rows.length === 0) return null;
        return (
          <div key={section.field}>
            <h4 className="text-sm font-semibold text-white mb-2">
              {section.title} <span className="text-slate-500 font-normal">({rows.length})</span>
            </h4>
            <div className="overflow-x-auto border border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 uppercase">
                  <tr>
                    {section.columns.map(c => (
                      <th key={c.key} className="px-3 py-2 font-medium whitespace-nowrap">{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {rows.map((row: any, i: number) => (
                    <tr key={row?.id ?? i} className="hover:bg-slate-800/40 transition-colors">
                      {section.columns.map(c => (
                        <td key={c.key} className="px-3 py-2 text-slate-300 align-top max-w-xs break-words">
                          {renderCell(row, c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default RecordsPanel;
