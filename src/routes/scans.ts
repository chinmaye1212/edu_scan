import express from 'express';
import db from '../db/database.js';
import { ai, systemInstruction, generationConfig, DEFAULT_MODEL } from '../lib/geminiConfig.js';
import jwt from 'jsonwebtoken';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key';

// Auth Middleware
const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  jwt.verify(token, JWT_SECRET, (err: any, tokenUser: any) => {
    if (err) return res.status(403).json({ error: 'Forbidden' });
    
    // Verify user exists in DB to prevent foreign key issues with stale tokens
    const user = db.prepare('SELECT id, email, displayName FROM teachers WHERE id = ?').get(tokenUser.id) as any;
    if (!user) {
      return res.status(401).json({ error: 'Session expired or user deleted. Please log in again.' });
    }
    
    req.user = user;
    next();
  });
};

router.post('/process', authenticateToken, async (req: any, res: any) => {
  const { image, answer_key_id } = req.body;

  if (!image || !answer_key_id) {
    return res.status(400).json({ error: 'Missing image or answer_key_id' });
  }

  try {
    // 1. Get the Master Answer Key
    const key = db.prepare('SELECT * FROM answer_keys WHERE id = ?').get(answer_key_id) as any;
    if (!key) return res.status(404).json({ error: 'Answer key not found' });
    const masterAnswers = JSON.parse(key.answers);

    // 2. Prepare image for Gemini
    const base64Data = image.split(',')[1] || image;
    const imagePart = {
      inlineData: {
        data: base64Data,
        mimeType: "image/jpeg",
      },
    };

    // 3. Call Gemini Vision
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("Gemini API key is not configured. Please check the Settings > Secrets panel.");
    }

    const response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: [{ 
        parts: [
          imagePart, 
          { text: systemInstruction + "\n\nPlease extract the Student ID and all answers from this OMR sheet." }
        ] 
      }],
      config: generationConfig,
    });

    if (!response) {
      throw new Error("No response from Gemini AI");
    }

    const responseText = response.text || (response.candidates?.[0]?.content?.parts?.[0]?.text) || "{}";
    
    let extractedData;
    try {
      extractedData = JSON.parse(responseText);
    } catch (parseErr) {
      console.error('Failed to parse Gemini response:', responseText);
      throw new Error("Invalid response format from AI");
    }
    
    let { studentId, answers: detectedAnswers } = extractedData;
    
    // Normalize Student ID
    if (studentId) {
      studentId = studentId.toString().trim().toUpperCase();
    }

    // 4. Perform Student Look-up
    const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(studentId) as any;

    if (!student) {
      return res.json({
        success: false,
        error: 'STUDENT_NOT_FOUND',
        extractedId: studentId,
        answers: detectedAnswers,
      });
    }

    // 5. Compute Score
    let score = 0;
    const total = key.totalQuestions;

    for (let i = 1; i <= total; i++) {
        const questionNum = i.toString();
        // Since masterAnswers is saved as string[] in database (JSON string of array)
        if (detectedAnswers[questionNum] === masterAnswers[i - 1]) {
            score++;
        }
    }

    // 6. Insert Final Metrics
    try {
      db.prepare(`
        INSERT INTO scan_results (student_id, answer_key_id, teacher_id, score, total_questions, detected_answers)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(studentId, answer_key_id, req.user.id, score, total, JSON.stringify(detectedAnswers));
    } catch (dbErr: any) {
      if (dbErr.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        const studentExists = !!db.prepare('SELECT 1 FROM students WHERE student_id = ?').get(studentId);
        const keyExists = !!db.prepare('SELECT 1 FROM answer_keys WHERE id = ?').get(answer_key_id);
        const teacherExists = !!db.prepare('SELECT 1 FROM teachers WHERE id = ?').get(req.user.id);
        
        console.error('Foreign Key Debug Info (Process):', {
          studentId, studentExists,
          answer_key_id, keyExists,
          teacherId: req.user.id, teacherExists
        });
        
        throw new Error(`Linking error: Student(${studentId}):${studentExists?'OK':'NO'}, Key:${keyExists?'OK':'NO'}, Teacher:${teacherExists?'OK':'NO'}`);
      }
      throw dbErr;
    }

    // 7. Return Result
    res.json({
      success: true,
      studentName: student.name,
      studentId: student.student_id,
      score: score,
      totalQuestions: total,
      percentage: ((score / total) * 100).toFixed(2),
      detectedAnswers: Object.values(detectedAnswers)
    });

  } catch (err: any) {
    console.error('Error processing scan:', err);
    
    let userMessage = 'Failed to process OMR sheet';
    if (err.message?.includes('API key not valid') || err.message?.includes('PERMISSION_DENIED')) {
      userMessage = 'Gemini API key is invalid or lacks permissions. Please check the Secrets panel in Settings.';
    } else if (err.message?.includes('RESOURCE_EXHAUSTED')) {
      userMessage = 'Gemini API quota exceeded. Please try again later or upgrade your tier.';
    }
    
    res.status(500).json({ error: userMessage, details: err.message });
  }
});

// Manual Save Scan
router.post('/', authenticateToken, (req: any, res: any) => {
  let { answerKeyId, studentRoll, score, totalQuestions, detectedAnswers } = req.body;

  if (!answerKeyId || !studentRoll) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  // Normalize Student ID
  studentRoll = studentRoll.toString().trim().toUpperCase();

  try {
    const result = db.prepare(`
      INSERT INTO scan_results (student_id, answer_key_id, teacher_id, score, total_questions, detected_answers)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(studentRoll, answerKeyId, req.user.id, score, totalQuestions, JSON.stringify(detectedAnswers));

    res.json({ 
      id: result.lastInsertRowid.toString(),
      studentId: studentRoll,
      answerKeyId,
      score,
      totalQuestions,
      detectedAnswers: Object.values(detectedAnswers)
    });
  } catch (err: any) {
    console.error('Error in manual save route:', err);
    if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
       const studentExists = !!db.prepare('SELECT 1 FROM students WHERE student_id = ?').get(studentRoll);
       const keyExists = !!db.prepare('SELECT 1 FROM answer_keys WHERE id = ?').get(answerKeyId);
       const teacherExists = !!db.prepare('SELECT 1 FROM teachers WHERE id = ?').get(req.user.id);

       return res.status(500).json({ 
         error: 'FOREIGN_KEY_FAILURE', 
         details: `Link failed. Student(${studentRoll}): ${studentExists ? 'OK' : 'MISSING'}, Key: ${keyExists ? 'OK' : 'MISSING'}, Teacher: ${teacherExists ? 'OK' : 'MISSING'}. ${!teacherExists ? 'Try logging out and back in.' : ''}`
       });
    }
    res.status(500).json({ error: 'Failed to save scan result', details: err.message });
  }
});

export default router;
