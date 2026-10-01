import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState } from 'react';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import CaseDetails from './pages/CaseDetails';
import LedgerView from './pages/LedgerView';
import AllCases from './pages/AllCases';
import SIApprovals from './pages/SIApprovals';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(!!localStorage.getItem('token'));

  return (
    <Router>
      <Routes>
        <Route path="/login" element={
          !isAuthenticated ? <Login setAuth={setIsAuthenticated} /> : <Navigate to="/" />
        } />
        <Route path="/" element={
          isAuthenticated ? <Dashboard setAuth={setIsAuthenticated} /> : <Navigate to="/login" />
        } />
        <Route path="/approvals" element={
          isAuthenticated ? <SIApprovals /> : <Navigate to="/login" />
        } />
        <Route path="/cases/:caseId" element={
          isAuthenticated ? <CaseDetails /> : <Navigate to="/login" />
        } />
        <Route path="/ledger" element={
          isAuthenticated ? <LedgerView /> : <Navigate to="/login" />
        } />
        <Route path="/cases" element={
          isAuthenticated ? <AllCases /> : <Navigate to="/login" />
        } />
      </Routes>
    </Router>
  );
}

export default App;
