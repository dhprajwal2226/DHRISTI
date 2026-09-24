import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { User, Phone, Car, MapPin, Building, FileText, Briefcase, Plus, Minus } from 'lucide-react';
import { clsx } from 'clsx';

const entityIcons: Record<string, React.ElementType> = {
  Person: User,
  Phone: Phone,
  Vehicle: Car,
  Location: MapPin,
  Organization: Building,
  Case: Briefcase,
  Evidence: FileText,
};

const entityColors: Record<string, string> = {
  Person: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/50',
  Phone: 'bg-amber-500/20 text-amber-400 border-amber-500/50',
  Vehicle: 'bg-purple-500/20 text-purple-400 border-purple-500/50',
  Location: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50',
  Organization: 'bg-blue-500/20 text-blue-400 border-blue-500/50',
  Case: 'bg-slate-500/20 text-slate-400 border-slate-500/50',
  Evidence: 'bg-rose-500/20 text-rose-400 border-rose-500/50',
};

export const EntityNode = memo(({ data }: any) => {
  const { label, type, isExpanded, onExpandToggle, hasChildren = true } = data;
  
  const Icon = entityIcons[type] || User;
  const colorClass = entityColors[type] || 'bg-slate-500/20 text-slate-400 border-slate-500/50';

  return (
    <div className={clsx(
      'relative group px-4 py-3 rounded-lg border bg-surface backdrop-blur-sm min-w-[180px] shadow-lg transition-all hover:shadow-intelligence-500/10 hover:border-intelligence-500/50',
      colorClass
    )}>
      <Handle type="target" position={Position.Top} className="w-2 h-2 bg-slate-400 border-none" />
      
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={clsx('p-2 rounded-md bg-slate-900/50 border', colorClass.split(' ')[2])}>
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">{type}</div>
            <div className="text-sm font-semibold text-slate-100 mt-0.5">{label}</div>
          </div>
        </div>
      </div>
      
      {hasChildren && (
        <button 
          onClick={() => onExpandToggle?.()}
          className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 hover:border-slate-500 transition-colors shadow-md z-10"
        >
          {isExpanded ? <Minus className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
        </button>
      )}
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 bg-slate-400 border-none" />
    </div>
  );
});

EntityNode.displayName = 'EntityNode';
