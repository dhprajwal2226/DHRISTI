import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';

// Pages
import { CommandCenter } from './pages/CommandCenter';
import { CasesList } from './pages/cases/CasesList';
import { CaseDetails } from './pages/cases/CaseDetails';
import { NetworkAnalysis } from './pages/network/NetworkAnalysis';
import { NexusView } from './pages/nexus/NexusView';
import { EntitiesExplorer } from './pages/entities/EntitiesExplorer';
import { EvidenceIntel } from './pages/evidence/EvidenceIntel';
import { CrossCaseIntel } from './pages/cross-case/CrossCaseIntel';
import { AccessRequests } from './pages/access/AccessRequests';
import { AuditLogs } from './pages/audit/AuditLogs';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<CommandCenter />} />
          <Route path="/cases" element={<CasesList />} />
          <Route path="/cases/:id" element={<CaseDetails />} />
          <Route path="/network" element={<NetworkAnalysis />} />
          <Route path="/nexus" element={<NexusView />} />
          <Route path="/entities" element={<EntitiesExplorer />} />
          <Route path="/evidence" element={<EvidenceIntel />} />
          <Route path="/cross-case" element={<CrossCaseIntel />} />
          <Route path="/access" element={<AccessRequests />} />
          <Route path="/audit" element={<AuditLogs />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
