<<<<<<< HEAD
import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
=======
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { Officer } from './types';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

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

<<<<<<< HEAD
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<CommandCenter />} />
          <Route path="/cases" element={<CasesList />} />
          <Route path="/cases/:id" element={<CaseDetails />} />
=======
const SESSION_KEY = 'trinetra_officer';

export default function App() {
  const [officer, setOfficer] = useState<Officer | null>(() => {
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const handleLogin = (o: Officer) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(o));
    setOfficer(o);
  };

  const handleLogout = () => {
    localStorage.removeItem(SESSION_KEY);
    setOfficer(null);
  };

  if (!officer) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout officer={officer} onLogout={handleLogout} />}>
          <Route path="/" element={<CommandCenter />} />
          <Route path="/cases" element={<CasesList />} />
          <Route path="/cases/:id" element={<CaseDetails officer={officer} />} />
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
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
