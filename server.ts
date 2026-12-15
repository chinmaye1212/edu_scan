import express from 'express';
import { createServer as createViteServer } from 'vite';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Modular Imports
import db from './src/db/database.js';
import scansRouter from './src/routes/scans.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key';

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Auth Middleware
const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  jwt.verify(token, JWT_SECRET, (err: any, tokenUser: any) => {
    if (err) return res.status(403).json({ error: 'Forbidden' });
    
    // Verify user exists in DB
    const user = db.prepare('SELECT id, email, displayName FROM teachers WHERE id = ?').get(tokenUser.id) as any;
    if (!user) {
      return res.status(401).json({ error: 'Session expired or user deleted. Please log in again.' });
    }
    
    req.user = user;
    next();
  });
};

// --- API Routes ---

// Register
app.post('/api/auth/register', async (req, res) => {
  const { email, password, displayName } = req.body;
  
  if (!email.endsWith('@riti.ac.in') && !email.endsWith('@vvce.ac.in')) {
    return res.status(400).json({ error: 'Invalid email domain' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const id = Math.random().toString(36).substring(2, 15);
    
    db.prepare('INSERT INTO teachers (id, email, password, displayName) VALUES (?, ?, ?, ?)')
      .run(id, email, hashedPassword, displayName);
    
    const token = jwt.sign({ id, email, displayName }, JWT_SECRET);
    res.json({ token, user: { id, email, displayName } });
  } catch (err: any) {
    if (err.code === 'SQLITE_CONSTRAINT') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  
  const teacher: any = db.prepare('SELECT * FROM teachers WHERE email = ?').get(email);
  if (!teacher) return res.status(400).json({ error: 'User not found' });

  const validPassword = await bcrypt.compare(password, teacher.password);
  if (!validPassword) return res.status(400).json({ error: 'Invalid password' });

  const token = jwt.sign({ id: teacher.id, email: teacher.email, displayName: teacher.displayName }, JWT_SECRET);
  res.json({ token, user: { id: teacher.id, email: teacher.email, displayName: teacher.displayName } });
});

// Get Current User
app.get('/api/auth/me', authenticateToken, (req: any, res: any) => {
  const teacher = db.prepare('SELECT id, email, displayName FROM teachers WHERE id = ?').get(req.user.id);
  if (!teacher) {
    return res.status(401).json({ error: 'User no longer exists' });
  }
  res.json({ user: teacher });
});

// --- Students ---
app.get('/api/students', authenticateToken, (req: any, res: any) => {
  const students = db.prepare('SELECT * FROM students ORDER BY student_id ASC').all();
  res.json(students);
});

// --- Answer Keys ---
app.get('/api/keys', authenticateToken, (req: any, res: any) => {
  const keys = db.prepare('SELECT * FROM answer_keys WHERE teacherId = ? ORDER BY createdAt DESC').all(req.user.id);
  res.json(keys.map((k: any) => ({ ...k, answers: JSON.parse(k.answers) })));
});

app.post('/api/keys', authenticateToken, (req: any, res: any) => {
  const { title, subject, answers, totalQuestions } = req.body;
  const id = Math.random().toString(36).substring(2, 15);
  
  db.prepare('INSERT INTO answer_keys (id, teacherId, title, subject, answers, totalQuestions) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, req.user.id, title, subject, JSON.stringify(answers), totalQuestions);
    
  res.json({ id, title, subject, answers, totalQuestions });
});

app.put('/api/keys/:id', authenticateToken, (req: any, res: any) => {
  const { id } = req.params;
  const { title, subject, answers, totalQuestions } = req.body;
  
  const key = db.prepare('SELECT * FROM answer_keys WHERE id = ? AND teacherId = ?').get(id, req.user.id);
  if (!key) return res.status(404).json({ error: 'Answer key not found' });

  db.prepare('UPDATE answer_keys SET title = ?, subject = ?, answers = ?, totalQuestions = ? WHERE id = ? AND teacherId = ?')
    .run(title, subject, JSON.stringify(answers), totalQuestions, id, req.user.id);
    
  res.json({ id, title, subject, answers, totalQuestions });
});

// --- Scans ---
app.use('/api/scans', scansRouter);

app.get('/api/history', authenticateToken, (req: any, res: any) => {
  const scans = db.prepare(`
    SELECT sr.*, s.name as studentName, ak.title as keyTitle
    FROM scan_results sr
    JOIN students s ON sr.student_id = s.student_id
    JOIN answer_keys ak ON sr.answer_key_id = ak.id
    WHERE sr.teacher_id = ?
    ORDER BY sr.scanned_at DESC
  `).all(req.user.id);
  
  res.json(scans.map((s: any) => ({
    ...s,
    studentId: s.student_id,
    answerKeyId: s.answer_key_id,
    score: Number(s.score),
    totalQuestions: Number(s.total_questions),
    scannedAt: s.scanned_at,
    detectedAnswers: s.detected_answers ? JSON.parse(s.detected_answers) : {}
  })));
});

// Alias for Dashboard compatibility
app.get('/api/scans', authenticateToken, (req: any, res: any) => {
  res.redirect('/api/history');
});

// JSON Error Handler
app.use((err: any, req: any, res: any, next: any) => {
  console.error('Global Error:', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.name || 'InternalServerError',
    message: err.message || 'An unexpected error occurred',
    details: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

// --- Vite Middleware ---
if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
