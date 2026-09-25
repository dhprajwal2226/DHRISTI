import React from 'react';
import { Lock } from 'lucide-react';
import { Card, CardContent } from './Card';

interface RestrictedStateProps {
  title?: string;
  message?: string;
  action?: React.ReactNode;
}

export function RestrictedState({ 
  title = 'Access Restricted', 
  message = 'You do not have authorization to view this intelligence data. Additional clearance is required.',
  action 
}: RestrictedStateProps) {
  return (
    <Card className="border-danger/30 bg-surface/50">
      <CardContent className="flex flex-col items-center justify-center p-12 text-center">
        <div className="h-16 w-16 rounded-full bg-danger/10 flex items-center justify-center mb-6 border border-danger/20">
          <Lock className="h-8 w-8 text-danger" />
        </div>
        <h3 className="text-xl font-bold text-slate-100 mb-2">{title}</h3>
        <p className="text-slate-400 max-w-md mb-8">
          {message}
        </p>
        {action && (
          <div>
            {action}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
