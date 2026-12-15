import React from 'react';
import { Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import { useAuth, AuthProvider } from './AuthContext';
import { LogOut, ScanLine, User as UserIcon } from 'lucide-react';

// Components
import Login from './Login';
import Register from './Register';
import Dashboard from './Dashboard';
import CreateAnswerKey from './CreateAnswerKey';
import ScanOMR from './ScanOMR';

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div></div>;
  return user ? <>{children}</> : <Navigate to="/login" />;
};

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <ScanLine className="text-white w-6 h-6" />
              </div>
              <span className="text-xl font-black tracking-tight text-gray-900">EduScan</span>
            </Link>
            
            <div className="flex items-center gap-4">
              {user && (
                <div className="hidden sm:flex items-center gap-3 mr-4 px-4 py-1.5 bg-gray-50 rounded-full border border-gray-100">
                  <UserIcon className="w-4 h-4 text-gray-400" />
                  <span className="text-sm font-medium text-gray-600">{user.displayName}</span>
                </div>
              )}
              <button 
                onClick={handleLogout}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all"
                title="Logout"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-1 py-8">
        {children}
      </main>

      <footer className="bg-white border-t border-gray-100 py-6">
        <div className="max-w-7xl mx-auto px-4 text-center text-gray-400 text-xs font-medium uppercase tracking-widest">
          &copy; 2024 EduScan • RITI College Internal Tool
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/" element={<PrivateRoute><Layout><Dashboard /></Layout></PrivateRoute>} />
        <Route path="/create-key" element={<PrivateRoute><Layout><CreateAnswerKey /></Layout></PrivateRoute>} />
        <Route path="/edit-key/:id" element={<PrivateRoute><Layout><CreateAnswerKey /></Layout></PrivateRoute>} />
        <Route path="/scan" element={<PrivateRoute><Layout><ScanOMR /></Layout></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </AuthProvider>
  );
}
