import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ScanLine, FileText, History, ChevronRight, BookOpen, Clock, Users, LogOut, Edit2 } from 'lucide-react';
import { useAuth } from './AuthContext';
import { AnswerKey, ScanResult } from './types';
import { motion } from 'motion/react';
import { cn } from './lib/utils';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [recentKeys, setRecentKeys] = useState<AnswerKey[]>([]);
  const [recentScans, setRecentScans] = useState<ScanResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      const token = localStorage.getItem('eduscan_token');
      if (!token) return;

      try {
        const [keysRes, scansRes] = await Promise.all([
          fetch('/api/keys', { headers: { 'Authorization': `Bearer ${token}` } }),
          fetch('/api/scans', { headers: { 'Authorization': `Bearer ${token}` } })
        ]);

        if (keysRes.ok && scansRes.ok) {
          const keys = await keysRes.json();
          const scans = await scansRes.json();
          setRecentKeys(keys);
          setRecentScans(scans);
        }
      } catch (err) {
        console.error("Dashboard fetch error:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <header className="mb-12 flex items-center justify-between">
        <div>
          <motion.h1 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-4xl font-black tracking-tight text-gray-900 mb-2"
          >
            Welcome, {user?.displayName.split(' ')[0] || 'Teacher'}!
          </motion.h1>
          <p className="text-gray-500 font-medium">Manage your exams and grade OMR sheets instantly.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right hidden md:block">
            <p className="text-sm font-bold text-gray-900">{user?.displayName}</p>
            <p className="text-xs text-gray-500">{user?.email}</p>
          </div>
          <button 
            onClick={logout}
            className="p-3 bg-gray-50 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-2xl transition-all"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
        <Link to="/scan" className="group relative overflow-hidden bg-black p-8 rounded-3xl shadow-xl transition-all hover:scale-[1.02] active:scale-95">
          <div className="relative z-10">
            <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center mb-6 backdrop-blur-sm group-hover:bg-emerald-500 transition-colors">
              <ScanLine className="text-white w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">Scan OMR</h2>
            <p className="text-gray-400 text-sm">Grade student sheets using your camera or upload images.</p>
          </div>
          <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-emerald-500/20 rounded-full blur-3xl group-hover:bg-emerald-500/40 transition-all"></div>
        </Link>

        <Link to="/create-key" className="group bg-white p-8 rounded-3xl shadow-sm border border-black/5 transition-all hover:shadow-md hover:scale-[1.02] active:scale-95">
          <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-emerald-600 transition-colors">
            <Plus className="text-emerald-600 group-hover:text-white w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Create Key</h2>
          <p className="text-gray-500 text-sm">Set up a new answer key for your subject exam.</p>
        </Link>

        <div className="bg-emerald-600 p-8 rounded-3xl shadow-xl flex flex-col justify-between">
          <div>
            <BookOpen className="text-white/50 w-8 h-8 mb-6" />
            <h2 className="text-2xl font-bold text-white mb-2">Subject Stats</h2>
            <p className="text-emerald-100 text-sm">You have {recentKeys.length} active answer keys.</p>
          </div>
          <div className="flex -space-x-2 mt-4">
            {[1,2,3,4].map(i => (
              <div key={i} className="w-8 h-8 rounded-full border-2 border-emerald-600 bg-emerald-400 flex items-center justify-center text-[10px] text-white font-bold">
                {String.fromCharCode(64 + i)}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section>
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold flex items-center gap-2">
              <History className="w-5 h-5 text-gray-400" />
              Recent Scans
            </h3>
            <button className="text-sm font-bold text-emerald-600 hover:text-emerald-700">View All</button>
          </div>
          <div className="space-y-3">
            {recentScans.map(scan => (
              <div key={scan.id} className="bg-white p-4 rounded-2xl border border-gray-100 flex items-center justify-between hover:border-emerald-200 transition-colors">
                <div className="flex items-center gap-4">
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center font-bold",
                    scan.score / scan.totalQuestions >= 0.4 ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
                  )}>
                    {Math.round((scan.score / scan.totalQuestions) * 100)}%
                  </div>
                  <div>
                    <div className="font-bold text-gray-900">{scan.studentName || 'Anonymous Student'}</div>
                    <div className="text-xs text-gray-400 flex items-center gap-2">
                      <Clock className="w-3 h-3" />
                      {new Date(scan.scannedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300" />
              </div>
            ))}
            {recentScans.length === 0 && !loading && (
              <div className="text-center py-12 bg-gray-50 rounded-3xl border-2 border-dashed border-gray-200">
                <p className="text-gray-400 font-medium">No scans yet. Start grading!</p>
              </div>
            )}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-400" />
              Answer Keys
            </h3>
            <button className="text-sm font-bold text-emerald-600 hover:text-emerald-700">Manage</button>
          </div>
          <div className="space-y-3">
            {recentKeys.map(key => (
              <div key={key.id} className="bg-white p-4 rounded-2xl border border-gray-100 flex items-center justify-between hover:border-emerald-200 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-gray-50 rounded-xl flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-gray-400" />
                  </div>
                  <div>
                    <div className="font-bold text-gray-900">{key.title}</div>
                    <div className="text-xs text-gray-400 flex items-center gap-2">
                      <Users className="w-3 h-3" />
                      {key.totalQuestions} Questions
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link 
                    to={`/edit-key/${key.id}`}
                    className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                    title="Edit Key"
                  >
                    <Edit2 className="w-4 h-4" />
                  </Link>
                  <ChevronRight className="w-5 h-5 text-gray-300" />
                </div>
              </div>
            ))}
            {recentKeys.length === 0 && !loading && (
              <div className="text-center py-12 bg-gray-50 rounded-3xl border-2 border-dashed border-gray-200">
                <p className="text-gray-400 font-medium">No answer keys created.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
