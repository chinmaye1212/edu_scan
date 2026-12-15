import Database from 'better-sqlite3';

const db = new Database('eduscan.db');

// Enable Foreign Keys
db.exec('PRAGMA foreign_keys = ON');

// Initialize Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS teachers (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    displayName TEXT NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS answer_keys (
    id TEXT PRIMARY KEY,
    teacherId TEXT NOT NULL,
    title TEXT NOT NULL,
    subject TEXT NOT NULL,
    answers TEXT NOT NULL, -- JSON string
    totalQuestions INTEGER NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(teacherId) REFERENCES teachers(id)
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    grade TEXT NOT NULL,
    section TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scan_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL,
    answer_key_id TEXT NOT NULL,
    teacher_id TEXT NOT NULL,
    score REAL NOT NULL,
    total_questions INTEGER NOT NULL,
    detected_answers TEXT, -- JSON string
    scanned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES students(student_id),
    FOREIGN KEY(answer_key_id) REFERENCES answer_keys(id),
    FOREIGN KEY(teacher_id) REFERENCES teachers(id)
  );
`);

// Migration: Ensure teacher_id column exists in scan_results
const tableInfo = db.prepare("PRAGMA table_info(scan_results)").all() as any[];
const hasTeacherIdSnake = tableInfo.some(col => col.name === 'teacher_id');
const hasTeacherIdCamel = tableInfo.some(col => col.name === 'teacherId');

if (!hasTeacherIdSnake) {
  try {
    if (hasTeacherIdCamel) {
      // If teacherId exists, we can't easily rename in old SQLite versions without recreate, 
      // but let's at least add the snake_case one and maybe copy data
      db.exec('ALTER TABLE scan_results ADD COLUMN teacher_id TEXT');
      db.exec('UPDATE scan_results SET teacher_id = teacherId');
      console.log('Added teacher_id column and migrated data from teacherId');
    } else {
      db.exec('ALTER TABLE scan_results ADD COLUMN teacher_id TEXT');
      console.log('Added teacher_id column to scan_results');
    }
  } catch (e) {
    console.error('Failed to migrate teacher_id column:', e);
  }
}

// Seeding Function
export function seedDatabase() {
  const rowCount = db.prepare('SELECT COUNT(*) as count FROM students').get() as { count: number };
  
  if (rowCount.count === 0) {
    console.log('Seeding student database for Grade 7...');
    const insert = db.prepare('INSERT INTO students (student_id, name, grade, section) VALUES (?, ?, ?, ?)');
    
    const sections = ['A', 'B', 'C'];
    
    sections.forEach(section => {
      for (let i = 1; i <= 15; i++) {
        const studentId = `7${section}${i.toString().padStart(2, '0')}`;
        insert.run(studentId, `Student ${studentId}`, '7', section);
      }
    });
    
    console.log('Successfully seeded 45 students.');
  }
}

// Initial seed
seedDatabase();

export default db;
