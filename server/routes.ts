import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { z } from "zod";
import { 
  insertSessionSchema, 
  insertUserResponseSchema, 
  updateSessionResultsSchema 
} from "@shared/schema";
import { nanoid } from "nanoid";
import { setupAuth, isAuthenticated } from "./auth";

export async function registerRoutes(app: Express): Promise<Server> {
  // Set up authentication
  setupAuth(app);
  // Seed database with sample data (for development)
  app.post("/api/seed", async (req, res) => {
    try {
      await storage.seedSampleData();
      res.status(200).json({ success: true, message: "Database seeded successfully" });
    } catch (error) {
      console.error("Failed to seed database:", error);
      res.status(500).json({ error: "Failed to seed database" });
    }
  });

  // Get all statements with optional filtering
  app.get("/api/statements", async (req, res) => {
    const difficulty = req.query.difficulty as string || 'beginner';
    const categoriesString = req.query.categories as string || '';
    const categories = categoriesString ? categoriesString.split(',') : [];
    
    try {
      const statements = await storage.getStatements(difficulty, categories);
      res.json(statements);
    } catch (error) {
      res.status(500).json({ error: "Failed to retrieve statements" });
    }
  });

  // Create a new session
  app.post("/api/sessions", async (req, res) => {
    try {
      console.log("Session creation request body:", req.body);
      console.log("Expected schema shape:", insertSessionSchema.shape);
      
      // Check if session_id is missing from the request body but required by the schema
      if (!req.body.session_id && insertSessionSchema.shape.session_id) {
        console.log("Adding session_id to request body");
        req.body.session_id = nanoid(10);
      }
      
      const parseResult = insertSessionSchema.safeParse(req.body);
      
      if (!parseResult.success) {
        console.error("Validation error:", parseResult.error.errors);
        return res.status(400).json({ error: "Invalid session data", details: parseResult.error });
      }
      
      const sessionId = req.body.session_id || nanoid(10);
      const session = await storage.createSession({
        categories: parseResult.data.categories,
        difficulty: parseResult.data.difficulty,
        user_id: parseResult.data.user_id,
        session_id: sessionId
      });
      
      res.status(201).json({ sessionId });
    } catch (error) {
      console.error("Error creating session:", error);
      res.status(500).json({ error: "Failed to create session" });
    }
  });

  // Get session by ID
  app.get("/api/sessions/:sessionId", async (req, res) => {
    try {
      const session = await storage.getSessionBySessionId(req.params.sessionId);
      
      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }
      
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to retrieve session" });
    }
  });

  // Save user responses
  app.post("/api/responses", async (req, res) => {
    try {
      const responseSchema = z.object({
        responses: z.array(insertUserResponseSchema)
      });
      
      const parseResult = responseSchema.safeParse(req.body);
      
      if (!parseResult.success) {
        return res.status(400).json({ error: "Invalid response data", details: parseResult.error });
      }
      
      const { responses } = parseResult.data;
      
      for (const response of responses) {
        await storage.saveResponse(response);
      }
      
      res.status(201).json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to save responses" });
    }
  });

  // Get results for a session
  app.get("/api/results/:sessionId", async (req, res) => {
    try {
      const sessionId = req.params.sessionId;
      
      // Get session, statements, and responses
      const session = await storage.getSessionBySessionId(sessionId);
      
      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }
      
      // Return cached results if available
      if (session.results) {
        return res.json({ 
          scores: session.results,
          sessionId
        });
      }
      
      // Calculate results if not cached
      const statements = await storage.getStatements(session.difficulty, session.categories);
      const responses = await storage.getResponsesBySessionId(sessionId);
      const buckets = await storage.getAllBuckets();
      
      // Process the results
      const bucketScores: Record<string, { score: number, maxPossible: number }> = {};
      
      // Calculate raw scores
      for (const response of responses) {
        const statement = statements.find(s => s.id === response.statement_id);
        
        if (statement) {
          const weight = statement.weight;
          const normalizedResponse = response.response / 5; // Convert 1-5 to 0-1 scale
          
          for (const bucket of statement.bucket_tags) {
            if (!bucketScores[bucket]) {
              bucketScores[bucket] = { score: 0, maxPossible: 0 };
            }
            
            bucketScores[bucket].score += normalizedResponse * weight;
            bucketScores[bucket].maxPossible += weight;
          }
        }
      }
      
      // Normalize scores to 0-100
      const normalizedScores: Record<string, number> = {};
      
      for (const [bucket, { score, maxPossible }] of Object.entries(bucketScores)) {
        if (maxPossible > 0) {
          normalizedScores[bucket] = Math.round((score / maxPossible) * 100);
        } else {
          normalizedScores[bucket] = 0;
        }
      }
      
      // Save results to session
      await storage.updateSessionResults(sessionId, normalizedScores);
      
      res.json({
        scores: normalizedScores,
        sessionId
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to calculate results" });
    }
  });

  // Get all philosophical buckets
  app.get("/api/buckets", async (req, res) => {
    try {
      const buckets = await storage.getAllBuckets();
      res.json(buckets);
    } catch (error) {
      res.status(500).json({ error: "Failed to retrieve philosophical buckets" });
    }
  });

  // Other routes continue above...

  const httpServer = createServer(app);
  return httpServer;
}
