import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Save, ArrowLeft } from 'lucide-react';
import { useAuth } from './AuthContext';
import { motion } from 'motion/react';
import { cn } from './lib/utils';

export default function CreateAnswerKey() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();
  const [subjectName, setSubjectName] = useState('');
  const [numQuestions, setNumQuestions] = useState(10);
  const [answers, setAnswers] = useState<string[]>(new Array(10).fill('A'));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (id) {
      const fetchKey = async () => {
        const token = localStorage.getItem('eduscan_token');
        setLoading(true);
        try {
          const res = await fetch('/api/keys', {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            const keys = await res.json();
            const key = keys.find((k: any) => k.id === id);
            if (key) {
              setSubjectName(key.title);
              setNumQuestions(key.totalQuestions);
              setAnswers(key.answers);
            }
          }
        } catch (err) {
          console.error("Fetch key error:", err);
        } finally {
          setLoading(false);
        }
      };
      fetchKey();
    }
  }, [id]);

  const handleNumQuestionsChange = (val: number) => {
    const n = Math.max(1, Math.min(100, val));
    setNumQuestions(n);
    const newAnswers = [...answers];
    if (n > answers.length) {
      for (let i = answers.length; i < n; i++) newAnswers.push('A');
    } else {
      newAnswers.splice(n);
    }
    setAnswers(newAnswers);
  };

  const handleAnswerChange = (idx: number, val: string) => {
    const newAnswers = [...answers];
    newAnswers[idx] = val;
    setAnswers(newAnswers);
  };

  const handleSave = async () => {
    const token = localStorage.getItem('eduscan_token');
    if (!token || !subjectName) {
      alert("Please enter a subject name.");
      return;
    }
    setSaving(true);
    try {
      const url = id ? `/api/keys/${id}` : '/api/keys';
      const method = id ? 'PUT' : 'POST';
      
      const res = await fetch(url, {
        method,
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: subjectName,
          subject: subjectName,
          totalQuestions: numQuestions,
          answers
        })
      });

      if (!res.ok) throw new Error('Failed to save');
      navigate('/');
    } catch (err) {
      console.error("Save error:", err);
      alert("Failed to save answer key.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-4">
      <div className="flex items-center gap-4 mb-8">
        <button onClick={() => navigate('/')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-3xl font-bold tracking-tight">{id ? 'Edit' : 'Create'} Answer Key</h1>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-1 space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
            <h2 className="text-lg font-bold mb-4">Exam Details</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject Name</label>
                <input
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  className="w-full p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                  placeholder="e.g. Mathematics"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Number of Questions</label>
                <input
                  type="number"
                  value={numQuestions}
                  onChange={(e) => handleNumQuestionsChange(parseInt(e.target.value) || 0)}
                  className="w-full p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                />
              </div>
            </div>
          </div>

          <button
            onClick={handleSave}
            disabled={saving || !subjectName}
            className="w-full bg-emerald-600 text-white p-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-emerald-700 disabled:opacity-50 transition-all shadow-lg shadow-emerald-500/20"
          >
            {saving ? <Plus className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Save Answer Key
          </button>
        </div>

        <div className="md:col-span-2">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
            <h2 className="text-lg font-bold mb-6">Select Correct Answers</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {answers.map((ans, idx) => (
                <div key={idx} className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <span className="w-8 h-8 flex items-center justify-center bg-white rounded-full border border-gray-200 text-xs font-bold text-gray-400">
                    {idx + 1}
                  </span>
                  <div className="flex gap-1 flex-1">
                    {['A', 'B', 'C', 'D'].map(option => (
                      <button
                        key={option}
                        onClick={() => handleAnswerChange(idx, option)}
                        className={cn(
                          "flex-1 py-2 rounded-lg font-bold text-sm transition-all",
                          ans === option 
                            ? "bg-black text-white shadow-md" 
                            : "bg-white text-gray-400 hover:bg-gray-100"
                        )}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
