import React, { useState } from 'react';
<<<<<<< HEAD
import { Outlet, NavLink } from 'react-router-dom';
=======
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
import { 
  Activity, 
  Briefcase, 
  Network, 
  Link, 
  Users, 
  Database, 
  ShieldAlert, 
  History, 
  Search,
  Bell,
  ShieldCheck,
<<<<<<< HEAD
  UserCircle
} from 'lucide-react';
=======
  UserCircle,
  LogOut
} from 'lucide-react';
import { Officer } from '../types';
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

const navItems = [
  { path: '/', label: 'Command Center', icon: Activity },
  { path: '/cases', label: 'Cases', icon: Briefcase },
  { path: '/network', label: 'Network Analysis', icon: Network },
  { path: '/nexus', label: 'Nexus', icon: Link },
  { path: '/entities', label: 'Entities', icon: Users },
  { path: '/evidence', label: 'Evidence Intelligence', icon: Database },
  { path: '/access', label: 'Access Requests', icon: ShieldAlert },
  { path: '/audit', label: 'Audit Logs', icon: History },
];

<<<<<<< HEAD
export function AppLayout() {
  const [searchQuery, setSearchQuery] = useState('');
=======
interface AppLayoutProps {
  officer: Officer;
  onLogout: () => void;
}

export function AppLayout({ officer, onLogout }: AppLayoutProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden text-slate-200">
      
      {/* LEFT SIDEBAR */}
      <aside className="w-64 border-r border-border bg-surface flex flex-col z-10 flex-shrink-0">
        <div className="h-16 flex items-center px-6 border-b border-border">
          <div className="flex items-center gap-2 text-intelligence-400">
            <ShieldCheck className="h-6 w-6" />
            <h1 className="font-bold text-xl tracking-wider">THRINETRA</h1>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
<<<<<<< HEAD
=======
              end={item.path === '/'}
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
              className={({ isActive }) => 
                `nav-item ${isActive ? 'active' : ''}`
              }
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </NavLink>
          ))}
        </div>

<<<<<<< HEAD
        <div className="p-4 border-t border-border mt-auto">
          <div className="flex items-center gap-3">
            <UserCircle className="h-10 w-10 text-slate-400" />
            <div className="flex flex-col">
              <span className="text-sm font-medium text-slate-200">Insp. Rajesh</span>
              <span className="text-xs text-slate-500">Cyber Crime Cell</span>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 px-2 py-1 bg-success/10 rounded-md border border-success/20 w-max">
            <div className="w-2 h-2 rounded-full bg-success animate-pulse"></div>
            <span className="text-xs text-success font-medium tracking-wide">SECURE SESSION</span>
=======
        {/* Officer profile area - now driven by real session */}
        <div className="p-4 border-t border-border mt-auto">
          <div className="flex items-center gap-3">
            <UserCircle className="h-10 w-10 text-slate-400 flex-shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-slate-200 truncate">{officer.name}</span>
              <span className="text-xs text-slate-500 truncate">{officer.department}</span>
              <span className="text-xs text-intelligence-400 font-mono">{officer.officer_id}</span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 px-2 py-1 bg-success/10 rounded-md border border-success/20">
              <div className="w-2 h-2 rounded-full bg-success animate-pulse"></div>
              <span className="text-xs text-success font-medium tracking-wide">SECURE SESSION</span>
            </div>
            <button
              id="logoutBtn"
              onClick={onLogout}
              title="Logout"
              className="p-1.5 text-slate-500 hover:text-danger hover:bg-danger/10 rounded-md transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* TOP COMMAND BAR */}
        <header className="h-16 border-b border-border bg-surface/50 backdrop-blur-sm flex items-center justify-between px-6 z-10 flex-shrink-0">
          
          <div className="flex-1 max-w-2xl relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search Case ID, FIR, Person, Phone, Vehicle, IMEI..."
              className="w-full bg-slate-900/50 border border-slate-700/50 rounded-md pl-10 pr-4 py-2 text-sm text-slate-200 focus:outline-none focus:border-intelligence-500 focus:ring-1 focus:ring-intelligence-500 transition-all placeholder:text-slate-500"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
<<<<<<< HEAD
=======
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  navigate(`/cases/${searchQuery.trim().toUpperCase()}`);
                }
              }}
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] text-slate-500 font-mono">
              <kbd className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-800">⌘</kbd>
              <kbd className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-800">K</kbd>
            </div>
          </div>

          <div className="flex items-center gap-6 ml-6">
<<<<<<< HEAD
            <div className="flex items-center gap-1 text-xs font-medium text-warning bg-warning/10 px-3 py-1.5 rounded-full border border-warning/20">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>4 Pending Access Requests</span>
            </div>
=======
            <NavLink
              to="/access"
              className="flex items-center gap-1 text-xs font-medium text-warning bg-warning/10 px-3 py-1.5 rounded-full border border-warning/20 hover:bg-warning/20 transition-colors"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Access Requests</span>
            </NavLink>
>>>>>>> c9cd9cd134fb20b9103d1787f253f71586724111
            
            <button className="relative p-2 text-slate-400 hover:text-slate-200 transition-colors">
              <Bell className="h-5 w-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-danger"></span>
            </button>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="flex-1 overflow-y-auto bg-background p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
