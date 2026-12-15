export interface Teacher {
  id: string;
  email: string;
  displayName: string;
  createdAt?: string;
}

export interface AnswerKey {
  id: string;
  teacherId: string;
  title: string;
  subject: string;
  answers: string[];
  totalQuestions: number;
  createdAt: string;
}

export interface ScanResult {
  id?: string;
  studentId: string;
  studentName: string;
  answerKeyId: string;
  score: number;
  totalQuestions: number;
  detectedAnswers: string[];
  correctAnswers: string[];
  scannedAt?: string;
}
