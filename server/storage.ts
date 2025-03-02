import {
  users,
  type User,
  type InsertUser,
  statements,
  type Statement,
  type InsertStatement,
  philosophicalBuckets,
  type PhilosophicalBucket,
  type InsertPhilosophicalBucket,
  userResponses,
  type UserResponse,
  type InsertUserResponse,
  sessions,
  type Session,
  type InsertSession
} from "@shared/schema";
import { db } from "./db";
import { eq, and, inArray } from "drizzle-orm";

// Extend the storage interface with our new methods
export interface IStorage {
  // User methods (kept from original)
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Statement methods
  getStatements(difficulty?: string, categories?: string[]): Promise<Statement[]>;
  getStatementById(id: number): Promise<Statement | undefined>;
  createStatement(statement: InsertStatement): Promise<Statement>;

  // Philosophical bucket methods
  getAllBuckets(): Promise<PhilosophicalBucket[]>;
  getBucketByName(name: string): Promise<PhilosophicalBucket | undefined>;
  createBucket(bucket: InsertPhilosophicalBucket): Promise<PhilosophicalBucket>;

  // User response methods
  saveResponse(response: InsertUserResponse): Promise<UserResponse>;
  getResponsesBySessionId(sessionId: string): Promise<UserResponse[]>;

  // Session methods
  createSession(session: InsertSession): Promise<Session>;
  getSessionBySessionId(sessionId: string): Promise<Session | undefined>;
  updateSessionResults(sessionId: string, results: Record<string, number>): Promise<Session>;

  // Sample data initialization
  seedSampleData(): Promise<void>;
}

// In-memory storage implementation
export class MemStorage implements IStorage {
  private users: Map<number, User>;
  private statements: Map<number, Statement>;
  private buckets: Map<string, PhilosophicalBucket>;
  private responses: UserResponse[];
  private sessions: Map<string, Session>;

  // Counters for generating IDs
  private userIdCounter: number;
  private statementIdCounter: number;
  private bucketIdCounter: number;
  private responseIdCounter: number;
  private sessionIdCounter: number;

  constructor() {
    // Initialize storage
    this.users = new Map();
    this.statements = new Map();
    this.buckets = new Map();
    this.responses = [];
    this.sessions = new Map();

    // Initialize counters
    this.userIdCounter = 1;
    this.statementIdCounter = 1;
    this.bucketIdCounter = 1;
    this.responseIdCounter = 1;
    this.sessionIdCounter = 1;
  }

  // User methods (kept from original)
  async getUser(id: number): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = this.userIdCounter++;
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  // Statement methods
  async getStatements(difficulty = 'beginner', categories: string[] = []): Promise<Statement[]> {
    let statements = Array.from(this.statements.values());
    
    // Filter by difficulty
    if (difficulty) {
      statements = statements.filter(s => s.difficulty === difficulty);
    }
    
    // Filter by categories if provided
    if (categories.length > 0) {
      statements = statements.filter(s => categories.includes(s.category));
    }
    
    return statements;
  }

  async getStatementById(id: number): Promise<Statement | undefined> {
    return this.statements.get(id);
  }

  async createStatement(insertStatement: InsertStatement): Promise<Statement> {
    const id = this.statementIdCounter++;
    const statement: Statement = { ...insertStatement, id };
    this.statements.set(id, statement);
    return statement;
  }

  // Philosophical bucket methods
  async getAllBuckets(): Promise<PhilosophicalBucket[]> {
    return Array.from(this.buckets.values());
  }

  async getBucketByName(name: string): Promise<PhilosophicalBucket | undefined> {
    return this.buckets.get(name);
  }

  async createBucket(insertBucket: InsertPhilosophicalBucket): Promise<PhilosophicalBucket> {
    const id = this.bucketIdCounter++;
    const bucket: PhilosophicalBucket = { ...insertBucket, id };
    this.buckets.set(bucket.name, bucket);
    return bucket;
  }

  // User response methods
  async saveResponse(insertResponse: InsertUserResponse): Promise<UserResponse> {
    // Check if response already exists for this statement and session
    const existingIndex = this.responses.findIndex(
      r => r.statement_id === insertResponse.statement_id && r.session_id === insertResponse.session_id
    );
    
    if (existingIndex >= 0) {
      // Update existing response
      this.responses[existingIndex] = {
        ...this.responses[existingIndex],
        response: insertResponse.response
      };
      return this.responses[existingIndex];
    } else {
      // Create new response
      const id = this.responseIdCounter++;
      const response: UserResponse = {
        ...insertResponse,
        id,
        completed_at: new Date().toISOString()
      };
      this.responses.push(response);
      return response;
    }
  }

  async getResponsesBySessionId(sessionId: string): Promise<UserResponse[]> {
    return this.responses.filter(r => r.session_id === sessionId);
  }

  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    const id = this.sessionIdCounter++;
    const session: Session = {
      ...insertSession,
      id,
      created_at: new Date().toISOString()
    };
    this.sessions.set(session.session_id, session);
    return session;
  }

  async getSessionBySessionId(sessionId: string): Promise<Session | undefined> {
    return this.sessions.get(sessionId);
  }

  async updateSessionResults(
    sessionId: string,
    results: Record<string, number>
  ): Promise<Session> {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      throw new Error(`Session with ID ${sessionId} not found`);
    }
    
    const updatedSession: Session = {
      ...session,
      results
    };
    
    this.sessions.set(sessionId, updatedSession);
    return updatedSession;
  }

  // Seed sample data for development and testing
  async seedSampleData(): Promise<void> {
    // Create philosophical buckets
    const sampleBuckets: InsertPhilosophicalBucket[] = [
      {
        name: 'Rationalism',
        description: 'Rationalism is the view that reason is the main source of knowledge, independent of sensory experience. Rationalists believe some truths can be known by reason alone.',
        resources: [
          { title: 'René Descartes', url: 'https://plato.stanford.edu/entries/descartes/' },
          { title: 'Baruch Spinoza', url: 'https://plato.stanford.edu/entries/spinoza/' },
          { title: 'Gottfried Leibniz', url: 'https://plato.stanford.edu/entries/leibniz/' }
        ]
      },
      {
        name: 'Empiricism',
        description: 'Empiricism is the view that knowledge comes primarily from sensory experience. Empiricists believe observation and evidence are essential to understanding reality.',
        resources: [
          { title: 'John Locke', url: 'https://plato.stanford.edu/entries/locke/' },
          { title: 'David Hume', url: 'https://plato.stanford.edu/entries/hume/' },
          { title: 'Francis Bacon', url: 'https://plato.stanford.edu/entries/francis-bacon/' }
        ]
      },
      {
        name: 'Existentialism',
        description: 'Existentialism emphasizes individual existence, freedom, and choice. It holds that humans define their own meaning in a seemingly meaningless universe.',
        resources: [
          { title: 'Jean-Paul Sartre', url: 'https://plato.stanford.edu/entries/sartre/' },
          { title: 'Simone de Beauvoir', url: 'https://plato.stanford.edu/entries/beauvoir/' },
          { title: 'Friedrich Nietzsche', url: 'https://plato.stanford.edu/entries/nietzsche/' }
        ]
      },
      {
        name: 'Utilitarianism',
        description: 'Utilitarianism is the view that the best action is the one that maximizes overall happiness or well-being. It focuses on the consequences of actions rather than intentions or rules.',
        resources: [
          { title: 'Jeremy Bentham', url: 'https://plato.stanford.edu/entries/bentham/' },
          { title: 'John Stuart Mill', url: 'https://plato.stanford.edu/entries/mill/' },
          { title: 'Peter Singer', url: 'https://plato.stanford.edu/entries/singer/' }
        ]
      },
      {
        name: 'Deontology',
        description: 'Deontology judges the morality of actions based on whether they adhere to rules, duties, and obligations. The most well-known deontological theory is Kantian ethics.',
        resources: [
          { title: 'Immanuel Kant', url: 'https://plato.stanford.edu/entries/kant-moral/' },
          { title: 'W.D. Ross', url: 'https://plato.stanford.edu/entries/ross/' },
          { title: 'Christine Korsgaard', url: 'https://philosophy.fas.harvard.edu/people/christine-m-korsgaard' }
        ]
      },
      {
        name: 'Virtue Ethics',
        description: 'Virtue ethics focuses on the development of character and virtues as the key to ethical behavior, rather than rules or consequences. It traces back to Aristotle.',
        resources: [
          { title: 'Aristotle', url: 'https://plato.stanford.edu/entries/aristotle-ethics/' },
          { title: 'Alasdair MacIntyre', url: 'https://plato.stanford.edu/entries/macintyre/' },
          { title: 'Martha Nussbaum', url: 'https://plato.stanford.edu/entries/nussbaum/' }
        ]
      },
      {
        name: 'Mysticism',
        description: 'Mysticism emphasizes direct experience of ultimate reality or spiritual truth. Mystics believe in knowledge that transcends rational understanding.',
        resources: [
          { title: 'Plotinus', url: 'https://plato.stanford.edu/entries/plotinus/' },
          { title: 'Meister Eckhart', url: 'https://plato.stanford.edu/entries/meister-eckhart/' },
          { title: 'William James', url: 'https://plato.stanford.edu/entries/james/' }
        ]
      }
    ];

    for (const bucket of sampleBuckets) {
      await this.createBucket(bucket);
    }

    // Create sample statements
    const sampleStatements: InsertStatement[] = [
      // Knowledge category
      {
        category: 'knowledge',
        statement: 'I believe truth comes primarily from logical thinking rather than experiences.',
        bucket_tags: ['Rationalism'],
        weight: 2,
        difficulty: 'beginner'
      },
      {
        category: 'knowledge',
        statement: 'All meaningful knowledge comes from what we can observe with our senses.',
        bucket_tags: ['Empiricism'],
        weight: 2,
        difficulty: 'beginner'
      },
      {
        category: 'knowledge',
        statement: 'Some important truths are known intuitively without needing evidence or proof.',
        bucket_tags: ['Rationalism', 'Mysticism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'knowledge',
        statement: 'Scientific methods are the most reliable ways to understand reality.',
        bucket_tags: ['Empiricism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'knowledge',
        statement: 'I trust personal revelations or insights as much as external evidence.',
        bucket_tags: ['Mysticism'],
        weight: 1,
        difficulty: 'beginner'
      },
      
      // Morality category
      {
        category: 'morality',
        statement: 'Ethical decisions should be judged by their outcomes, not by following rules.',
        bucket_tags: ['Utilitarianism'],
        weight: 2,
        difficulty: 'beginner'
      },
      {
        category: 'morality',
        statement: 'There are certain moral rules that should never be broken, regardless of consequences.',
        bucket_tags: ['Deontology'],
        weight: 2,
        difficulty: 'beginner'
      },
      {
        category: 'morality',
        statement: 'Developing good character traits is more important than following specific moral rules.',
        bucket_tags: ['Virtue Ethics'],
        weight: 2,
        difficulty: 'beginner'
      },
      {
        category: 'morality',
        statement: 'The right action is whatever creates the most happiness for the most people.',
        bucket_tags: ['Utilitarianism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'morality',
        statement: 'What makes an action right is whether it follows from the right intentions.',
        bucket_tags: ['Deontology'],
        weight: 1,
        difficulty: 'beginner'
      },
      
      // Politics category
      {
        category: 'politics',
        statement: 'Individual freedom should be valued above social equality.',
        bucket_tags: ['Liberalism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'politics',
        statement: 'The government should ensure everyone has access to basic needs like healthcare.',
        bucket_tags: ['Communitarianism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'politics',
        statement: 'People should be free to do what they want as long as they don\'t harm others.',
        bucket_tags: ['Liberalism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'politics',
        statement: 'Community needs sometimes outweigh individual rights.',
        bucket_tags: ['Communitarianism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'politics',
        statement: 'Tradition and social order are necessary for a good society.',
        bucket_tags: ['Communitarianism'],
        weight: 1,
        difficulty: 'beginner'
      },
      
      // Existential category
      {
        category: 'existential',
        statement: 'Humans must create their own meaning in life; it is not given to us.',
        bucket_tags: ['Existentialism'],
        weight: 2,
        difficulty: 'beginner'
      },
      {
        category: 'existential',
        statement: 'Life has no inherent purpose or meaning.',
        bucket_tags: ['Existentialism', 'Nihilism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'existential',
        statement: 'Personal freedom comes with a responsibility to make authentic choices.',
        bucket_tags: ['Existentialism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'existential',
        statement: 'Spiritual or religious beliefs are important for finding meaning.',
        bucket_tags: ['Mysticism'],
        weight: 1,
        difficulty: 'beginner'
      },
      {
        category: 'existential',
        statement: 'I believe in some form of higher power or spiritual reality.',
        bucket_tags: ['Mysticism'],
        weight: 1,
        difficulty: 'beginner'
      }
    ];

    for (const statement of sampleStatements) {
      await this.createStatement(statement);
    }
  }
}

export const storage = new MemStorage();
