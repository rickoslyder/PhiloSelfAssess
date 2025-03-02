// Statement Types
export interface Statement {
  id: number;
  category: string;
  statement: string;
  bucket_tags: string[];
  weight: number;
  difficulty: string;
}

// Session Types
export interface Session {
  id: number;
  session_id: string;
  user_id?: number;
  created_at: string;
  difficulty: 'beginner' | 'advanced';
  categories: string[];
  results?: Record<string, number>;
}

// Response Types
export interface UserResponse {
  id: number;
  user_id?: number;
  statement_id: number;
  response: number; // 1-5 scale
  session_id: string;
  completed_at: string;
}

// Philosophical Bucket Types
export interface PhilosophicalBucket {
  id: number;
  name: string;
  description: string;
  resources: { title: string; url: string }[];
}

// Results Types
export interface ResultsData {
  sessionId: string;
  scores: Record<string, number>;
  summary?: string;
  contradictions?: string[];
  timestamp: string;
}

// Form Types
export interface NewSessionFormData {
  difficulty: 'beginner' | 'advanced';
  categories: string[];
}

export interface ResponseFormData {
  responses: { statement_id: number; response: number; session_id: string }[];
}
