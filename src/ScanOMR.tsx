import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Upload, CheckCircle, XCircle, Loader2, ArrowLeft } from 'lucide-react';
import { useAuth } from './AuthContext';
import { AnswerKey, ScanResult } from './types';
import { detectOMRBubbles } from './services/geminiService';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';

export default function ScanOMR() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<'select' | 'capture' | 'processing' | 'result'>('select');
  const [answerKeys, setAnswerKeys] = useState<AnswerKey[]>([]);
  const [selectedKey, setSelectedKey] = useState<AnswerKey | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [students, setStudents] = useState<{ student_id: string, name: string }[]>([]);
  const [showManualMatch, setShowManualMatch] = useState(false);
  const [tempScanData, setTempScanData] = useState<any>(null);
  const [manualMatchId, setManualMatchId] = useState('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadKeys = async () => {
    const token = localStorage.getItem('eduscan_token');
    if (!token) return;
    try {
      const res = await fetch('/api/keys', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const keys = await res.json();
        setAnswerKeys(keys);
      }
    } catch (err) {
      console.error("Error loading keys:", err);
    }
  };

  const loadStudents = async () => {
    const token = localStorage.getItem('eduscan_token');
    try {
      const res = await fetch('/api/students', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setStudents(await res.json());
      }
    } catch (err) {
      console.error("Error loading students:", err);
    }
  };

  React.useEffect(() => {
    loadKeys();
    loadStudents();
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setStep('capture');
    } catch (err) {
      console.error("Error accessing camera:", err);
      alert("Could not access camera. Please check permissions.");
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvasRef.current.toDataURL('image/jpeg');
        setImage(dataUrl);
        
        // Stop camera
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
        
        processScan(dataUrl);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setImage(base64);
        processScan(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const processScan = async (base64: string) => {
    if (!selectedKey || !user) return;
    setStep('processing');
    setProcessing(true);

    try {
      const token = localStorage.getItem('eduscan_token');
      const res = await fetch('/api/scans/process', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          image: base64,
          answer_key_id: selectedKey.id
        })
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to process scan');

      if (data.success) {
        setScanResult({
          score: data.score,
          totalQuestions: data.totalQuestions,
          studentName: data.studentName,
          studentRoll: data.studentId,
          detectedAnswers: data.detectedAnswers || [],
          correctAnswers: selectedKey.answers,
          scannedAt: new Date().toISOString()
        } as any);
        setStep('result');
      } else if (data.error === 'STUDENT_NOT_FOUND') {
        setTempScanData(data);
        setShowManualMatch(true);
        setStep('select');
      }
    } catch (err: any) {
      console.error("Scan error:", err);
      alert(err.message || "Failed to process scan. Please try again.");
      setStep('select');
    } finally {
      setProcessing(false);
    }
  };

  const handleManualMatch = async (studentId: string) => {
    if (!tempScanData || !selectedKey) return;
    setProcessing(true);
    
    try {
      const token = localStorage.getItem('eduscan_token');
      
      // Calculate score manually for the match
      let score = 0;
      const total = selectedKey.totalQuestions;
      const detected = tempScanData.answers;
      const master = selectedKey.answers;

      for (let i = 1; i <= total; i++) {
        if (detected[i.toString()] === master[i - 1]) {
          score++;
        }
      }

      // Save manually
      const res = await fetch('/api/scans', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          answerKeyId: selectedKey.id,
          studentName: students.find(s => s.student_id === studentId)?.name,
          studentRoll: studentId,
          score,
          totalQuestions: total,
          detectedAnswers: detected,
          correctAnswers: master
        })
      });

      if (res.ok) {
        const saved = await res.json();
        setScanResult({
          ...saved,
          detectedAnswers: Object.values(detected),
          correctAnswers: Object.values(master),
        } as any);
        setStep('result');
        setShowManualMatch(false);
      } else {
        const errData = await res.json();
        alert(`Save error:\n${errData.details || errData.error || 'Failed to save'}`);
      }
    } catch (err: any) {
      console.error("Error saving manual match:", err);
      alert(`Network error: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="flex items-center gap-4 mb-8">
        <button onClick={() => navigate('/')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-3xl font-bold tracking-tight">Scan OMR Sheet</h1>
      </div>

      <AnimatePresence mode="wait">
        {step === 'select' && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            {showManualMatch ? (
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-red-200">
                <div className="flex items-center gap-2 mb-4 text-red-600">
                  <XCircle className="w-5 h-5" />
                  <h2 className="text-xl font-bold">Student Not Recognized</h2>
                </div>
                <p className="text-gray-500 mb-4">
                  Extracted ID: <span className="font-mono bg-gray-100 px-2 py-1 rounded">"{tempScanData?.extractedId}"</span> was not found in our database. 
                  Please select the student manually below.
                </p>
                <div className="space-y-4">
                  <select
                    value={manualMatchId}
                    onChange={(e) => setManualMatchId(e.target.value)}
                    className="w-full p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                  >
                    <option value="">-- Choose Student --</option>
                    {students.map(s => (
                      <option key={s.student_id} value={s.student_id}>
                        {s.student_id} - {s.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowManualMatch(false)}
                      className="flex-1 px-4 py-3 bg-gray-100 text-gray-600 rounded-xl font-bold hover:bg-gray-200 transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={!manualMatchId || processing}
                      onClick={() => handleManualMatch(manualMatchId)}
                      className="flex-[2] px-4 py-3 bg-black text-white rounded-xl font-bold hover:bg-gray-800 disabled:opacity-50 transition-all"
                    >
                      {processing ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : "Confirm & Save"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                <h2 className="text-xl font-semibold mb-4">1. Select Answer Key</h2>
                <div className="grid gap-3">
                  {answerKeys.map(key => (
                    <button
                      key={key.id}
                      onClick={() => setSelectedKey(key)}
                      className={cn(
                        "p-4 rounded-xl border text-left transition-all",
                        selectedKey?.id === key.id 
                          ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/20" 
                          : "border-gray-200 hover:border-gray-300"
                      )}
                    >
                      <div className="font-medium">{key.title}</div>
                      <div className="text-sm text-gray-500">{key.totalQuestions} Questions</div>
                    </button>
                  ))}
                  {answerKeys.length === 0 && (
                    <p className="text-gray-500 text-center py-4 italic">No answer keys found. Create one first.</p>
                  )}
                </div>
              </div>
            )}

            <div className="flex gap-4">
              <button
                disabled={!selectedKey}
                onClick={startCamera}
                className="flex-1 bg-black text-white p-4 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <Camera className="w-5 h-5" />
                Use Camera
              </button>
              <label className={cn(
                "flex-1 bg-white border border-gray-200 p-4 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-gray-50 cursor-pointer transition-all",
                !selectedKey && "opacity-50 cursor-not-allowed"
              )}>
                <Upload className="w-5 h-5" />
                Upload Image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={!selectedKey}
                  onChange={handleFileUpload}
                />
              </label>
            </div>
          </motion.div>
        )}

        {step === 'capture' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black z-50 flex flex-col"
          >
            <div className="flex-1 relative">
              <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-2 border-white/30 pointer-events-none flex items-center justify-center">
                <div className="w-64 h-96 border-2 border-emerald-500 rounded-lg shadow-[0_0_0_1000px_rgba(0,0,0,0.5)]"></div>
              </div>
            </div>
            <div className="p-8 bg-black flex justify-around items-center">
              <button 
                onClick={() => {
                  const stream = videoRef.current?.srcObject as MediaStream;
                  stream?.getTracks().forEach(t => t.stop());
                  setStep('select');
                }}
                className="text-white p-4"
              >
                Cancel
              </button>
              <button 
                onClick={capturePhoto}
                className="w-20 h-20 bg-white rounded-full border-8 border-gray-300 active:scale-95 transition-transform"
              />
              <div className="w-12" />
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </motion.div>
        )}

        {step === 'processing' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-20"
          >
            <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mb-4" />
            <h2 className="text-2xl font-bold mb-2">Analyzing OMR Sheet</h2>
            <p className="text-gray-500">Gemini AI is detecting bubbles...</p>
          </motion.div>
        )}

        {step === 'result' && scanResult && selectedKey && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-6"
          >
            <div className="bg-white p-8 rounded-3xl shadow-xl border border-black/5 text-center">
              <div className="mb-6">
                {scanResult.score / scanResult.totalQuestions >= 0.4 ? (
                  <div className="inline-flex items-center justify-center w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full mb-4">
                    <CheckCircle className="w-10 h-10" />
                  </div>
                ) : (
                  <div className="inline-flex items-center justify-center w-20 h-20 bg-red-100 text-red-600 rounded-full mb-4">
                    <XCircle className="w-10 h-10" />
                  </div>
                )}
                <h2 className="text-4xl font-black">{scanResult.score} / {scanResult.totalQuestions}</h2>
                <p className="text-gray-500 font-medium uppercase tracking-widest text-sm mt-2">Final Score</p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-left mb-8">
                <div className="bg-gray-50 p-4 rounded-2xl">
                  <div className="text-xs text-gray-400 uppercase font-bold mb-1">Student</div>
                  <div className="font-semibold">{scanResult.studentName || 'N/A'}</div>
                </div>
                <div className="bg-gray-50 p-4 rounded-2xl">
                  <div className="text-xs text-gray-400 uppercase font-bold mb-1">Subject</div>
                  <div className="font-semibold">{selectedKey.title}</div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-left font-bold text-sm uppercase text-gray-400 mb-3">Question Breakdown</h3>
                <div className="grid grid-cols-5 gap-2">
                  {scanResult.detectedAnswers.map((ans, idx) => {
                    const isCorrect = ans === selectedKey.answers[idx];
                    return (
                      <div 
                        key={idx}
                        className={cn(
                          "p-2 rounded-lg text-center text-sm font-bold border",
                          isCorrect ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-700"
                        )}
                      >
                        <div className="text-[10px] opacity-50 mb-1">Q{idx + 1}</div>
                        <div>{ans}</div>
                        {!isCorrect && <div className="text-[10px] mt-1 text-gray-400">Key: {selectedKey.answers[idx]}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={() => setStep('select')}
                className="w-full mt-8 bg-black text-white p-4 rounded-2xl font-bold hover:bg-gray-800 transition-all"
              >
                Scan Another
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
