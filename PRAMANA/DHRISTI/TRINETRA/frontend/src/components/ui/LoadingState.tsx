import React from 'react';
import { Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Analyzing...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center p-12 min-h-[300px]">
      <Loader2 className="h-8 w-8 text-intelligence-400 animate-spin mb-4" />
      <p className="text-slate-400 font-medium animate-pulse-slow">{message}</p>
    </div>
  );
}
