import { pgTable, text, serial, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table (kept from original)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Statements table
export const statements = pgTable("statements", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(), // "Knowledge", "Morality", "Politics & Society", "Existential Views"
  statement: text("statement").notNull(),
  bucket_tags: jsonb("bucket_tags").notNull().$type<string[]>(), // Array of philosophical bucket tags
  weight: integer("weight").notNull().default(1), // Default weight of 1
  difficulty: text("difficulty").notNull().default("beginner"), // "beginner" or "advanced"
});

export const insertStatementSchema = createInsertSchema(statements).omit({
  id: true,
});

export type InsertStatement = z.infer<typeof insertStatementSchema>;
export type Statement = typeof statements.$inferSelect;

// Philosophical buckets table
export const philosophicalBuckets = pgTable("philosophical_buckets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  description: text("description").notNull(), 
  resources: jsonb("resources").notNull().$type<{ title: string, url: string }[]>(), // Additional learning resources
});

export const insertPhilosophicalBucketSchema = createInsertSchema(philosophicalBuckets).omit({
  id: true,
});

export type InsertPhilosophicalBucket = z.infer<typeof insertPhilosophicalBucketSchema>;
export type PhilosophicalBucket = typeof philosophicalBuckets.$inferSelect;

// User responses table
export const userResponses = pgTable("user_responses", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id"), // Optional user_id (can be null for anonymous users)
  statement_id: integer("statement_id").notNull(),
  response: integer("response").notNull(), // 1-5 Likert scale
  session_id: text("session_id").notNull(), // To group responses from one attempt
  completed_at: timestamp("completed_at").notNull().defaultNow(),
});

export const insertUserResponseSchema = createInsertSchema(userResponses).omit({
  id: true,
  completed_at: true,
});

export type InsertUserResponse = z.infer<typeof insertUserResponseSchema>;
export type UserResponse = typeof userResponses.$inferSelect;

// Sessions table to store completed assessments
export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  session_id: text("session_id").notNull().unique(),
  user_id: integer("user_id"), // Optional user_id for logged in users
  created_at: timestamp("created_at").notNull().defaultNow(),
  difficulty: text("difficulty").notNull().default("beginner"),
  categories: jsonb("categories").notNull().$type<string[]>(), // Categories selected for this session
  results: jsonb("results").$type<Record<string, number>>(), // Final results map of bucket to score
});

export const insertSessionSchema = createInsertSchema(sessions).omit({
  id: true,
  created_at: true,
  results: true
});

export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessions.$inferSelect;

// Update the session results schema
export const updateSessionResultsSchema = z.object({
  results: z.record(z.string(), z.number()),
});

export type UpdateSessionResults = z.infer<typeof updateSessionResultsSchema>;
