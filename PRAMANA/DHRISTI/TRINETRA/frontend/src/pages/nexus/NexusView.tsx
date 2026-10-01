<<<<<<< HEAD
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Network, ShieldAlert, Filter, ChevronDown, ChevronUp, ArrowRight,
  Clock, FileText, Smartphone, MapPin, Car, Building, User, Landmark,
  Cpu, Fingerprint, CheckCircle2, Lock, AlertCircle, Hourglass,
  TrendingUp, Eye, BarChart3, Layers, GitBranch, Zap, RefreshCw,
  BookOpen, X, ExternalLink, Shield, Activity, Search, SlidersHorizontal,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { api } from '../../services/api';
import {
  Nexus,
  NexusEntityChain,
  NexusTimelineEvent,
  NexusAccessStatus,
  NexusDetectionMethod,
  EntityType,
} from '../../types';
import { LoadingState } from '../../components/ui/LoadingState';
import { cn } from '../../lib/utils';

// ─── HELPER MAPS ─────────────────────────────────────────────────────────────

const severityConfig = {
  HIGH:   { label: 'HIGH SEVERITY',   gradient: 'from-rose-900/40 to-rose-950/20',   border: 'border-rose-500/60',   badge: 'danger',   glow: 'shadow-rose-500/10'   },
  MEDIUM: { label: 'MEDIUM SEVERITY', gradient: 'from-amber-900/30 to-amber-950/20', border: 'border-amber-500/50', badge: 'warning', glow: 'shadow-amber-500/10' },
  LOW:    { label: 'LOW SEVERITY',    gradient: 'from-blue-900/20 to-slate-950/20',  border: 'border-blue-500/30',  badge: 'default', glow: 'shadow-blue-500/10'  },
} as const;

const accessConfig: Record<NexusAccessStatus, { icon: React.ElementType; label: string; color: string; bg: string }> = {
  AUTHORIZED:      { icon: CheckCircle2, label: 'Full Access',        color: 'text-emerald-400', bg: 'bg-emerald-950/40 border-emerald-500/30' },
  RESTRICTED:      { icon: Lock,         label: 'Restricted',         color: 'text-amber-400',   bg: 'bg-amber-950/40 border-amber-500/30'   },
  PENDING_REQUEST: { icon: Hourglass,    label: 'Request Pending',    color: 'text-sky-400',     bg: 'bg-sky-950/40 border-sky-500/30'       },
  DENIED:          { icon: AlertCircle,  label: 'Access Denied',      color: 'text-rose-400',    bg: 'bg-rose-950/40 border-rose-500/30'     },
};

const detectionMethodConfig: Record<NexusDetectionMethod, { icon: React.ElementType; label: string; color: string }> = {
  COMMUNICATION_OVERLAP: { icon: Smartphone,  label: 'Communication Overlap', color: 'text-cyan-400'    },
  LOCATION_PROXIMITY:    { icon: MapPin,       label: 'Location Proximity',    color: 'text-emerald-400' },
  FINANCIAL_TRAIL:       { icon: Landmark,     label: 'Financial Trail',       color: 'text-amber-400'   },
  VEHICLE_SIGHTING:      { icon: Car,          label: 'Vehicle Sighting',      color: 'text-purple-400'  },
  ENTITY_REUSE:          { icon: Fingerprint,  label: 'Entity Reuse',          color: 'text-rose-400'    },
  PATTERN_MATCH:         { icon: GitBranch,    label: 'Pattern Match',         color: 'text-blue-400'    },
};

const entityTypeIconMap: Record<EntityType, React.ElementType> = {
  PERSON:       User,
  PHONE:        Smartphone,
  VEHICLE:      Car,
  LOCATION:     MapPin,
  ORGANIZATION: Building,
  BANK_ACCOUNT: Landmark,
  DEVICE:       Cpu,
  CASE:         FileText,
  IMEI:         Fingerprint,
};

const entityTypeColorMap: Record<EntityType, string> = {
  PERSON:       'bg-cyan-900/40 text-cyan-300 border-cyan-700/50',
  PHONE:        'bg-amber-900/40 text-amber-300 border-amber-700/50',
  VEHICLE:      'bg-purple-900/40 text-purple-300 border-purple-700/50',
  LOCATION:     'bg-emerald-900/40 text-emerald-300 border-emerald-700/50',
  ORGANIZATION: 'bg-blue-900/40 text-blue-300 border-blue-700/50',
  BANK_ACCOUNT: 'bg-yellow-900/40 text-yellow-300 border-yellow-700/50',
  DEVICE:       'bg-rose-900/40 text-rose-300 border-rose-700/50',
  CASE:         'bg-slate-800/60 text-slate-300 border-slate-600/50',
  IMEI:         'bg-fuchsia-900/40 text-fuchsia-300 border-fuchsia-700/50',
};

// ─── SUB-COMPONENTS ──────────────────────────────────────────────────────────

function ConfidenceMeter({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' | 'lg' }) {
  const color = value >= 80 ? '#f43f5e' : value >= 60 ? '#f59e0b' : '#3b82f6';
  const radius = size === 'lg' ? 38 : size === 'md' ? 28 : 20;
  const stroke = size === 'lg' ? 5 : 4;
  const svgSize = (radius + stroke) * 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={svgSize} height={svgSize} className="-rotate-90">
        <circle cx={svgSize / 2} cy={svgSize / 2} r={radius} fill="none" stroke="#1e293b" strokeWidth={stroke} />
        <circle
          cx={svgSize / 2} cy={svgSize / 2} r={radius} fill="none"
          stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
      </svg>
      <span
        className={cn('font-mono font-bold tabular-nums', size === 'lg' ? 'text-2xl' : size === 'md' ? 'text-lg' : 'text-sm')}
        style={{ color }}
      >
        {value}%
      </span>
      {size !== 'sm' && <span className="text-xs text-slate-500 -mt-1 font-medium">confidence</span>}
    </div>
  );
}

function EvidenceBar({ label, count, max, color }: { label: string; count: number; max: number; color: string }) {
  if (count === 0) return null;
  const pct = max > 0 ? (count / max) * 100 : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-slate-400 w-24 shrink-0 text-right">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <span className="font-mono text-xs text-slate-300 w-6 text-right tabular-nums">{count}</span>
    </div>
  );
}

function EntityChainNode({ entity, isLast }: { entity: NexusEntityChain; isLast: boolean }) {
  const Icon = entityTypeIconMap[entity.type] || User;
  const colorClass = entityTypeColorMap[entity.type] || entityTypeColorMap.PERSON;
  return (
    <div className="flex flex-col items-center">
      <div className={cn('flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium min-w-0 w-full', colorClass)}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{entity.label}</div>
          <div className="text-[10px] opacity-70 truncate">{entity.role}</div>
        </div>
      </div>
      {!isLast && (
        <div className="flex flex-col items-center py-1">
          <div className="w-px h-3 bg-slate-700" />
          <ArrowRight className="h-3 w-3 text-slate-600 rotate-90" />
          <div className="w-px h-3 bg-slate-700" />
        </div>
      )}
    </div>
  );
}

function TimelineDot({ caseId }: { caseId: string }) {
  const colors: Record<string, string> = {
    'CASE-101': 'bg-blue-400', 'CASE-205': 'bg-rose-400',
    'CASE-088': 'bg-emerald-400', 'CASE-317': 'bg-amber-400', 'CASE-422': 'bg-purple-400',
  };
  return <div className={cn('w-2.5 h-2.5 rounded-full shrink-0 mt-0.5', colors[caseId] || 'bg-slate-400')} />;
}

function TimelineEvent({ event, isLast }: { event: NexusTimelineEvent; isLast: boolean }) {
  const date = new Date(event.timestamp);
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <TimelineDot caseId={event.caseId} />
        {!isLast && <div className="w-px flex-1 bg-slate-800 mt-1" style={{ minHeight: 20 }} />}
      </div>
      <div className={cn('pb-4', isLast && 'pb-0')}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-mono text-slate-500">
            {date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}{' '}
            {date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}
          </span>
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">{event.caseId}</Badge>
        </div>
        <p className="text-sm text-slate-300 mt-0.5 leading-relaxed">{event.event}</p>
      </div>
    </div>
  );
}

function AccessBadge({ status }: { status: NexusAccessStatus }) {
  const cfg = accessConfig[status];
  const Icon = cfg.icon;
  return (
    <div className={cn('flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium', cfg.color, cfg.bg)}>
      <Icon className="h-3.5 w-3.5" />
      {cfg.label}
    </div>
  );
}

function DetectionMethodBadge({ method }: { method: NexusDetectionMethod }) {
  const cfg = detectionMethodConfig[method];
  const Icon = cfg.icon;
  return (
    <div className={cn('flex items-center gap-1.5 text-xs font-medium', cfg.color)}>
      <Icon className="h-3.5 w-3.5" />
      {cfg.label}
    </div>
  );
}

// ─── ACTION MODAL ──────────────────────────────────────────────────────────────

function RequestAccessModal({
  nexus,
  onClose,
  onSubmit,
}: {
  nexus: Nexus;
  onClose: () => void;
  onSubmit: (caseId: string, reason: string) => void;
}) {
  const [targetCase, setTargetCase] = useState(nexus.connectedCases[1] || nexus.connectedCases[0]);
  const [reason, setReason] = useState(
    `Nexus ${nexus.id} detected — potential ${nexus.relationshipType.toLowerCase()} link. Requesting access to corroborate evidence.`
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    await new Promise(r => setTimeout(r, 800));
    onSubmit(targetCase, reason);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-surface border border-border rounded-xl shadow-2xl w-full max-w-lg z-10 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-intelligence-400" />
            <h3 className="font-semibold text-slate-100">Request Cross-Jurisdiction Access</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="p-3 bg-intelligence-950/40 border border-intelligence-800/50 rounded-lg text-sm text-intelligence-300">
            <strong>ABAC Notice:</strong> Access will be logged, audited, and is subject to the receiving station commander's approval.
            You will be notified of the decision.
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Target Case</label>
            <select
              className="input-field"
              value={targetCase}
              onChange={e => setTargetCase(e.target.value)}
            >
              {nexus.connectedCases.map((c, i) => (
                <option key={c} value={c}>{c} — {nexus.connectedCaseTitles[i] || c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Investigative Justification</label>
            <textarea
              className="input-field resize-none"
              rows={4}
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
          </div>
          <div className="text-xs text-slate-500">
            Nexus Reference: <span className="font-mono text-slate-400">{nexus.id}</span> ·
            Flagged by: <span className="text-slate-400">{nexus.flaggedBy}</span>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border bg-slate-950/30">
          <button onClick={onClose} className="btn-secondary text-sm">Cancel</button>
          <button onClick={handleSubmit} disabled={submitting || !reason.trim()} className="btn-primary text-sm">
            {submitting ? 'Submitting…' : 'Submit Request'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── NEXUS DETAIL DRAWER ──────────────────────────────────────────────────────

function NexusDetailDrawer({
  nexus,
  onClose,
  onRequestAccess,
}: {
  nexus: Nexus;
  onClose: () => void;
  onRequestAccess: () => void;
}) {
  const navigate = useNavigate();
  const sev = severityConfig[nexus.severity];
  const maxEvidence = Math.max(...Object.values(nexus.evidenceBreakdown), 1);

  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-background border-l border-border flex flex-col overflow-hidden shadow-2xl z-10 animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className={cn('px-6 py-4 border-b border-border bg-gradient-to-r flex items-center justify-between', sev.gradient)}>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant={sev.badge as any} className="text-xs font-bold tracking-widest">
                {sev.label}
              </Badge>
              <span className="font-mono text-xs text-slate-400">{nexus.id}</span>
            </div>
            <h3 className="text-lg font-bold text-white leading-tight">{nexus.relationshipType}</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {nexus.connectedCaseTitles.join(' ↔ ')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ConfidenceMeter value={nexus.confidence} size="md" />
            <button onClick={onClose} className="text-slate-400 hover:text-slate-200 p-1">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Access + Detection */}
          <div className="px-6 py-4 border-b border-border flex flex-wrap items-center gap-3 bg-surface/30">
            <AccessBadge status={nexus.accessStatus} />
            <DetectionMethodBadge method={nexus.detectionMethod} />
            <div className="ml-auto flex items-center gap-1 text-xs text-slate-500">
              <Clock className="h-3 w-3" />
              {new Date(nexus.detectedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          </div>

          <div className="p-6 space-y-8">
            {/* AI Explanation */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 text-intelligence-400" /> AI Explanation
              </h4>
              <p className="text-slate-200 leading-relaxed text-sm bg-surface/50 p-4 rounded-lg border border-border">
                {nexus.explanation}
              </p>
            </section>

            {/* AI Reasoning */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-intelligence-400" /> Graph Engine Reasoning
              </h4>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 font-mono text-xs text-intelligence-300 leading-relaxed">
                {nexus.aiReasoning}
              </div>
            </section>

            {/* Entity Chain */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <GitBranch className="h-3.5 w-3.5 text-intelligence-400" /> Entity Connection Chain
              </h4>
              <div className="flex flex-col bg-surface/30 p-4 rounded-lg border border-border">
                {nexus.entityChain.map((entity, i) => (
                  <EntityChainNode key={entity.id} entity={entity} isLast={i === nexus.entityChain.length - 1} />
                ))}
              </div>
            </section>

            {/* Evidence Breakdown */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <BarChart3 className="h-3.5 w-3.5 text-intelligence-400" /> Evidence Breakdown ({nexus.evidenceCount} Total Records)
              </h4>
              <div className="bg-surface/30 p-4 rounded-lg border border-border space-y-2.5">
                <EvidenceBar label="Call Records (CDR)" count={nexus.evidenceBreakdown.cdr} max={maxEvidence} color="#06b6d4" />
                <EvidenceBar label="Financial Records" count={nexus.evidenceBreakdown.financial} max={maxEvidence} color="#f59e0b" />
                <EvidenceBar label="CCTV Sightings" count={nexus.evidenceBreakdown.cctv} max={maxEvidence} color="#10b981" />
                <EvidenceBar label="Location / Towers" count={nexus.evidenceBreakdown.location} max={maxEvidence} color="#8b5cf6" />
                <EvidenceBar label="Witness Records" count={nexus.evidenceBreakdown.witness} max={maxEvidence} color="#ec4899" />
                <EvidenceBar label="Vehicle Logs" count={nexus.evidenceBreakdown.vehicle} max={maxEvidence} color="#3b82f6" />
              </div>
            </section>

            {/* Timeline */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-intelligence-400" /> Investigation Timeline
              </h4>
              <div className="bg-surface/30 p-4 rounded-lg border border-border">
                {nexus.timeline.map((evt, i) => (
                  <TimelineEvent key={evt.timestamp} event={evt} isLast={i === nexus.timeline.length - 1} />
                ))}
              </div>
            </section>

            {/* Recommended Next Steps */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <ShieldAlert className="h-3.5 w-3.5 text-intelligence-400" /> Recommended Action & Next Steps
              </h4>
              <div className="bg-intelligence-950/30 border border-intelligence-800/40 rounded-lg p-4 mb-3">
                <div className="text-xs font-semibold text-intelligence-400 uppercase mb-1">Primary Directive</div>
                <div className="text-sm font-medium text-slate-100">{nexus.recommendedAction}</div>
              </div>
              <ol className="space-y-2">
                {nexus.nextSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-300 bg-surface/50 p-3 rounded-md border border-border">
                    <span className="font-mono text-intelligence-400 font-bold shrink-0">{idx + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>

            {/* Jurisdictions */}
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <Building className="h-3.5 w-3.5 text-intelligence-400" /> Involved Jurisdictions
              </h4>
              <div className="flex flex-wrap gap-2">
                {nexus.jurisdictions.map(j => (
                  <Badge key={j} variant="outline" className="text-xs">{j}</Badge>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-border bg-surface/50 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500">Flagged by {nexus.flaggedBy}</div>
          <div className="flex gap-3">
            {(nexus.accessStatus === 'RESTRICTED' || nexus.accessStatus === 'PENDING_REQUEST') && (
              <button onClick={onRequestAccess} className="btn-primary text-sm flex items-center gap-2">
                <Shield className="h-4 w-4" />
                {nexus.accessStatus === 'PENDING_REQUEST' ? 'Request Pending…' : 'Request Access'}
              </button>
            )}
            {nexus.accessStatus === 'AUTHORIZED' && (
              <button
                onClick={() => navigate(`/cases/${nexus.connectedCases[0]}`)}
                className="btn-secondary text-sm flex items-center gap-2"
              >
                <ExternalLink className="h-4 w-4" /> Open Full Case View
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── NEXUS CARD ───────────────────────────────────────────────────────────────

function NexusCard({
  nexus,
  onSelect,
  onRequestAccess,
}: {
  nexus: Nexus;
  onSelect: () => void;
  onRequestAccess: (e: React.MouseEvent) => void;
}) {
  const sev = severityConfig[nexus.severity];
  const access = accessConfig[nexus.accessStatus];
  const AccessIcon = access.icon;

  return (
    <Card
      onClick={onSelect}
      className={cn(
        'group cursor-pointer transition-all duration-200 border-l-4 hover:shadow-lg hover:border-border/80 overflow-hidden',
        sev.border,
        sev.glow
      )}
    >
      <div className={cn('px-6 py-3 border-b border-border bg-gradient-to-r flex items-center justify-between', sev.gradient)}>
        <div className="flex items-center gap-3">
          <Badge variant={sev.badge as any} className="text-xs font-bold tracking-wider">
            {sev.label}
          </Badge>
          <span className="font-mono text-xs text-slate-400">{nexus.id}</span>
          <DetectionMethodBadge method={nexus.detectionMethod} />
        </div>
        <div className="flex items-center gap-3">
          <div className={cn('flex items-center gap-1 text-xs px-2 py-0.5 rounded border', access.color, access.bg)}>
            <AccessIcon className="h-3 w-3" />
            {access.label}
          </div>
        </div>
      </div>

      <CardContent className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
          {/* Confidence Meter */}
          <div className="flex flex-col items-center justify-center p-3 border-r border-border/50">
            <ConfidenceMeter value={nexus.confidence} size="md" />
          </div>

          {/* Details & Cases */}
          <div className="md:col-span-3 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white group-hover:text-intelligence-400 transition-colors">
                  {nexus.relationshipType}
                </h3>
                <div className="flex items-center gap-2 mt-1 text-sm text-slate-300">
                  <span className="font-semibold text-intelligence-300">{nexus.connectedCases[0]}</span>
                  <span className="text-slate-500">({nexus.connectedCaseTitles[0]})</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  <span className="font-semibold text-intelligence-300">{nexus.connectedCases[1]}</span>
                  <span className="text-slate-500">({nexus.connectedCaseTitles[1]})</span>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
              {nexus.explanation}
            </p>

            {/* Entity Chain Preview */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Entity Bridge:</span>
              {nexus.entityChain.map((ec, idx) => (
                <React.Fragment key={ec.id}>
                  <Badge variant="outline" className="text-xs font-mono bg-slate-900/60">
                    {ec.label}
                  </Badge>
                  {idx < nexus.entityChain.length - 1 && (
                    <ArrowRight className="h-3 w-3 text-slate-600" />
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Evidence & Action Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs text-slate-400">
              <div className="flex items-center gap-4">
                <span><strong className="text-slate-200">{nexus.evidenceCount}</strong> evidence items</span>
                <span>Flagged by <strong className="text-slate-200">{nexus.flaggedBy}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                {nexus.accessStatus === 'RESTRICTED' && (
                  <button
                    onClick={onRequestAccess}
                    className="text-xs px-2.5 py-1 rounded bg-intelligence-900/50 hover:bg-intelligence-800 text-intelligence-300 border border-intelligence-700/50 flex items-center gap-1.5 transition-colors"
                  >
                    <Shield className="h-3 w-3" /> Request Access
                  </button>
                )}
                <span className="text-intelligence-400 font-medium flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                  View Intelligence Dossier <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── MAIN VIEW ───────────────────────────────────────────────────────────────
=======
import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { api } from '../../services/api';
import { Nexus } from '../../types';
import { Network, ArrowRight, ShieldAlert, FileText, Smartphone } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

export function NexusView() {
  const [nexusList, setNexusList] = useState<Nexus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
<<<<<<< HEAD
  const [selectedNexus, setSelectedNexus] = useState<Nexus | null>(null);
  const [accessModalNexus, setAccessModalNexus] = useState<Nexus | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Filters
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [accessFilter, setAccessFilter] = useState<string>('ALL');
  const [detectionFilter, setDetectionFilter] = useState<string>('ALL');
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'confidence' | 'severity' | 'detectedAt' | 'evidenceCount'>('confidence');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const data = await api.nexus.getAll();
    setNexusList(data);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleScan = async () => {
    setIsScanning(true);
    await api.nexus.triggerDetection();
    await loadData();
    setIsScanning(false);
  };

  const handleRequestAccessSubmit = async (caseId: string, reason: string) => {
    await api.access.requestAccess(caseId, reason);
    if (accessModalNexus) {
      setNexusList(prev =>
        prev.map(n =>
          n.id === accessModalNexus.id ? { ...n, accessStatus: 'PENDING_REQUEST' } : n
        )
      );
      if (selectedNexus?.id === accessModalNexus.id) {
        setSelectedNexus(prev => (prev ? { ...prev, accessStatus: 'PENDING_REQUEST' } : null));
      }
    }
  };

  // ─── Filter & Sort ──────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return nexusList
      .filter(n => {
        if (severityFilter !== 'ALL' && n.severity !== severityFilter) return false;
        if (accessFilter !== 'ALL' && n.accessStatus !== accessFilter) return false;
        if (detectionFilter !== 'ALL' && n.detectionMethod !== detectionFilter) return false;
        if (n.confidence < minConfidence) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchId = n.id.toLowerCase().includes(q);
          const matchType = n.relationshipType.toLowerCase().includes(q);
          const matchCases = n.connectedCases.some(c => c.toLowerCase().includes(q));
          const matchEntities = n.entityChain.some(e => e.label.toLowerCase().includes(q));
          const matchExpl = n.explanation.toLowerCase().includes(q);
          if (!matchId && !matchType && !matchCases && !matchEntities && !matchExpl) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'confidence') return b.confidence - a.confidence;
        if (sortBy === 'evidenceCount') return b.evidenceCount - a.evidenceCount;
        if (sortBy === 'detectedAt') return new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime();
        if (sortBy === 'severity') {
          const order = { HIGH: 3, MEDIUM: 2, LOW: 1 };
          return order[b.severity] - order[a.severity];
        }
        return 0;
      });
  }, [nexusList, severityFilter, accessFilter, detectionFilter, minConfidence, searchQuery, sortBy]);

  // ─── Stats ──────────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const total = nexusList.length;
    const high = nexusList.filter(n => n.severity === 'HIGH').length;
    const medium = nexusList.filter(n => n.severity === 'MEDIUM').length;
    const low = nexusList.filter(n => n.severity === 'LOW').length;
    const avgConf = total ? Math.round(nexusList.reduce((s, n) => s + n.confidence, 0) / total) : 0;
    const cases = new Set(nexusList.flatMap(n => n.connectedCases)).size;
    return { total, high, medium, low, avgConf, cases };
  }, [nexusList]);
=======

  useEffect(() => {
    async function fetchNexus() {
      const data = await api.cases.getNexus('all');
      setNexusList(data);
      setIsLoading(false);
    }
    fetchNexus();
  }, []);
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

  if (isLoading) return <LoadingState message="Analyzing cross-case relationships..." />;

  return (
<<<<<<< HEAD
    <div className="space-y-6 animate-in fade-in duration-500 max-w-7xl mx-auto pb-12">
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Network className="h-8 w-8 text-intelligence-400" />
            Nexus Intelligence
          </h2>
          <p className="text-slate-400 mt-1">
            Automated graph resolution engine detecting cross-jurisdiction criminal networks & entity overlaps.
          </p>
        </div>
        <button
          onClick={handleScan}
          disabled={isScanning}
          className="btn-primary self-start md:self-auto flex items-center gap-2"
        >
          <RefreshCw className={cn('h-4 w-4', isScanning && 'animate-spin')} />
          {isScanning ? 'Running Graph Engine…' : 'Run Detection Scan'}
        </button>
      </div>

      {/* ── KPI Header Cards ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Total Detected</span>
          <span className="text-3xl font-bold text-white tabular-nums">{stats.total}</span>
          <span className="text-xs text-slate-500">active correlations</span>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">High Severity</span>
          <span className="text-3xl font-bold text-danger tabular-nums">{stats.high}</span>
          <span className="text-xs text-slate-500">immediate priority</span>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Medium Severity</span>
          <span className="text-3xl font-bold text-warning tabular-nums">{stats.medium}</span>
          <span className="text-xs text-slate-500">requires verification</span>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Low Severity</span>
          <span className="text-3xl font-bold text-primary tabular-nums">{stats.low}</span>
          <span className="text-xs text-slate-500">observational</span>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Avg Confidence</span>
          <span className="text-3xl font-bold text-intelligence-400 tabular-nums">{stats.avgConf}%</span>
          <span className="text-xs text-slate-500">graph confidence</span>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Cases Linked</span>
          <span className="text-3xl font-bold text-success tabular-nums">{stats.cases}</span>
          <span className="text-xs text-slate-500">cross-jurisdiction</span>
        </div>
      </div>

      {/* ── Main Layout: Filters Sidebar + Cards ────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Filters Sidebar */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-surface border border-border rounded-lg p-4 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2 font-semibold text-slate-200 text-sm">
                <SlidersHorizontal className="h-4 w-4 text-intelligence-400" />
                Filter & Refine
              </div>
              {(severityFilter !== 'ALL' || accessFilter !== 'ALL' || detectionFilter !== 'ALL' || minConfidence > 0 || searchQuery) && (
                <button
                  onClick={() => {
                    setSeverityFilter('ALL');
                    setAccessFilter('ALL');
                    setDetectionFilter('ALL');
                    setMinConfidence(0);
                    setSearchQuery('');
                  }}
                  className="text-xs text-intelligence-400 hover:text-intelligence-300"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Search */}
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Case, entity, type…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="input-field text-xs pl-9"
                />
              </div>
            </div>

            {/* Severity */}
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Severity</label>
              <div className="grid grid-cols-2 gap-1.5">
                {['ALL', 'HIGH', 'MEDIUM', 'LOW'].map(s => (
                  <button
                    key={s}
                    onClick={() => setSeverityFilter(s)}
                    className={cn(
                      'text-xs py-1.5 px-2 rounded-md font-medium border text-center transition-colors',
                      severityFilter === s
                        ? s === 'HIGH' ? 'bg-danger/20 border-danger text-danger'
                        : s === 'MEDIUM' ? 'bg-warning/20 border-warning text-warning'
                        : s === 'LOW' ? 'bg-primary/20 border-primary text-primary'
                        : 'bg-intelligence-900/40 border-intelligence-500 text-intelligence-300'
                        : 'bg-slate-900/60 border-border text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Access Status */}
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Access Status</label>
              <select
                value={accessFilter}
                onChange={e => setAccessFilter(e.target.value)}
                className="input-field text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="AUTHORIZED">Full Access</option>
                <option value="RESTRICTED">Restricted</option>
                <option value="PENDING_REQUEST">Pending Request</option>
              </select>
            </div>

            {/* Detection Method */}
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Detection Method</label>
              <select
                value={detectionFilter}
                onChange={e => setDetectionFilter(e.target.value)}
                className="input-field text-xs"
              >
                <option value="ALL">All Methods</option>
                <option value="COMMUNICATION_OVERLAP">Communication Overlap</option>
                <option value="FINANCIAL_TRAIL">Financial Trail</option>
                <option value="LOCATION_PROXIMITY">Location Proximity</option>
                <option value="ENTITY_REUSE">Entity Reuse</option>
                <option value="PATTERN_MATCH">Pattern Match</option>
              </select>
            </div>

            {/* Min Confidence Slider */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Min. Confidence</label>
                <span className="font-mono text-xs font-bold text-intelligence-400">{minConfidence}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={95}
                step={5}
                value={minConfidence}
                onChange={e => setMinConfidence(Number(e.target.value))}
                className="w-full accent-intelligence-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Nexus Cards List */}
        <div className="lg:col-span-3 space-y-4">
          {/* Sorting / Summary bar */}
          <div className="flex items-center justify-between px-2 text-xs text-slate-400">
            <div>
              Showing <span className="text-slate-100 font-bold">{filtered.length}</span> of {nexusList.length} detected links
            </div>
            <div className="flex items-center gap-2">
              <span>Sort by:</span>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                className="bg-surface border border-border rounded px-2 py-1 text-slate-200 text-xs focus:outline-none"
              >
                <option value="confidence">Confidence (Highest)</option>
                <option value="severity">Severity (Critical)</option>
                <option value="evidenceCount">Evidence Count</option>
                <option value="detectedAt">Recently Detected</option>
              </select>
            </div>
          </div>

          {/* Cards */}
          <div className="space-y-4">
            {filtered.map(nexus => (
              <NexusCard
                key={nexus.id}
                nexus={nexus}
                onSelect={() => setSelectedNexus(nexus)}
                onRequestAccess={e => {
                  e.stopPropagation();
                  setAccessModalNexus(nexus);
                }}
              />
            ))}

            {filtered.length === 0 && (
              <Card>
                <CardContent className="p-12 text-center text-slate-400 space-y-2">
                  <Network className="h-10 w-10 text-slate-600 mx-auto" />
                  <div className="font-semibold text-slate-300">No nexus records match your filters</div>
                  <p className="text-xs text-slate-500">Try adjusting your severity, access, or confidence threshold.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* ── Slide-In Detail Drawer ───────────────────────────────────────────── */}
      {selectedNexus && (
        <NexusDetailDrawer
          nexus={selectedNexus}
          onClose={() => setSelectedNexus(null)}
          onRequestAccess={() => {
            setAccessModalNexus(selectedNexus);
          }}
        />
      )}

      {/* ── Access Request Modal ─────────────────────────────────────────────── */}
      {accessModalNexus && (
        <RequestAccessModal
          nexus={accessModalNexus}
          onClose={() => setAccessModalNexus(null)}
          onSubmit={handleRequestAccessSubmit}
        />
      )}
=======
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl mx-auto">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <Network className="h-8 w-8 text-intelligence-400" />
          Nexus Intelligence
        </h2>
        <p className="text-slate-400 mt-1">AI-detected overlaps and connections across multiple investigations.</p>
      </div>

      <div className="space-y-6 mt-8">
        {nexusList.map(nexus => (
          <Card key={nexus.id} className="border-l-4 border-l-danger overflow-hidden bg-gradient-to-r from-surface to-slate-900/50">
            <div className="bg-danger/10 px-6 py-3 border-b border-danger/20 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-danger" />
                <h3 className="font-bold text-danger tracking-wide">POTENTIAL NEXUS DETECTED</h3>
              </div>
              <Badge variant="danger" className="text-sm px-3 py-1 bg-danger text-white border-none">
                {nexus.confidence}% CONFIDENCE
              </Badge>
            </div>
            
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Connection Visual */}
                <div className="col-span-1 flex flex-col items-center justify-center bg-slate-950 rounded-lg p-6 border border-slate-800">
                  <Badge variant="outline" className="mb-4">{nexus.connectedCases[0]}</Badge>
                  <div className="flex flex-col items-center gap-2 text-intelligence-400 my-2">
                    <ArrowRight className="h-4 w-4 rotate-90" />
                    <div className="flex items-center gap-2 bg-intelligence-900/30 px-4 py-2 rounded-md border border-intelligence-500/30">
                      <Smartphone className="h-4 w-4" />
                      <span className="font-mono text-sm">{nexus.commonEntityId}</span>
                    </div>
                    <ArrowRight className="h-4 w-4 rotate-90" />
                  </div>
                  <Badge variant="outline" className="mt-4">{nexus.connectedCases[1]}</Badge>
                </div>

                {/* Explanation */}
                <div className="col-span-1 md:col-span-2 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">AI Reasoning</h4>
                    <p className="text-slate-200 text-lg leading-relaxed">
                      {nexus.explanation}
                    </p>
                    
                    <div className="mt-6">
                      <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Supporting Evidence</h4>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded text-sm text-slate-300">
                          <FileText className="h-4 w-4 text-primary" />
                          4 CDR Records
                        </div>
                        <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded text-sm text-slate-300">
                          <FileText className="h-4 w-4 text-success" />
                          2 Financial Records
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-8 p-4 bg-intelligence-900/20 border border-intelligence-500/30 rounded-lg flex justify-between items-center">
                    <div>
                      <span className="text-xs text-intelligence-400 font-semibold uppercase block mb-1">Recommended Action</span>
                      <span className="text-slate-200">{nexus.recommendedAction}</span>
                    </div>
                    <button className="btn-primary whitespace-nowrap">Take Action</button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {nexusList.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center text-slate-400">
              No potential nexus detected in the current data scope.
            </CardContent>
          </Card>
        )}
      </div>
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
    </div>
  );
}
