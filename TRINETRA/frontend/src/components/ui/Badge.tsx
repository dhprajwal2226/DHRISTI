import React from 'react';
import { cn } from '../../lib/utils';

interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'purple' | 'outline';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const baseStyles = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border';
  
  const variants = {
    default: 'bg-intelligence-900/50 text-intelligence-400 border-intelligence-800',
    success: 'bg-success/10 text-success border-success/30',
    warning: 'bg-warning/10 text-warning border-warning/30',
    danger: 'bg-danger/10 text-danger border-danger/30',
    purple: 'bg-purple/10 text-purple border-purple/30',
    outline: 'bg-transparent text-slate-300 border-slate-700',
  };

  return (
    <div className={cn(baseStyles, variants[variant], className)} {...props} />
  );
}
