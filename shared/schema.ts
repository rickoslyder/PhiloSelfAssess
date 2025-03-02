import { pgTable, text, serial, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table - enhanced for authentication
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  password_hash: text("password_hash").notNull(),
  created_at: timestamp("created_at").notNull().defaultNow(),
  last_login: timestamp("last_login"),
  is_active: integer("is_active").notNull().default(1),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  email: true,
  password_hash: true,
});

// Registration schema with password confirmation
export const userRegistrationSchema = z.object({
  username: z.string().min(3, { message: "Username must be at least 3 characters" }).max(50),
  email: z.string().email({ message: "Please enter a valid email address" }),
  password: z.string()
    .min(8, { message: "Password must be at least 8 characters" })
    .regex(/[A-Z]/, { message: "Password must contain at least one uppercase letter" })
    .regex(/[a-z]/, { message: "Password must contain at least one lowercase letter" })
    .regex(/[0-9]/, { message: "Password must contain at least one number" }),
  confirm_password: z.string()
}).refine(data => data.password === data.confirm_password, {
  message: "Passwords don't match",
  path: ["confirm_password"]
});

// Login schema
export const userLoginSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address" }),
  password: z.string().min(1, { message: "Password is required" })
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type UserRegistration = z.infer<typeof userRegistrationSchema>;
export type UserLogin = z.infer<typeof userLoginSchema>;

// User profiles table for additional user information
export const userProfiles = pgTable("user_profiles", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id").notNull().unique(),
  display_name: text("display_name"),
  bio: text("bio"),
  avatar_url: text("avatar_url"),
  philosophical_interests: jsonb("philosophical_interests").$type<string[]>(),
  updated_at: timestamp("updated_at").notNull().defaultNow(),
});

export const insertUserProfileSchema = createInsertSchema(userProfiles).omit({
  id: true,
  updated_at: true,
});

export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type UserProfile = typeof userProfiles.$inferSelect;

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

// Auth sessions table for user authentication (separate from assessment sessions)
export const authSessions = pgTable("auth_sessions", {
  id: serial("id").primaryKey(),
  sid: text("sid").notNull().unique(),
  sess: jsonb("sess").notNull(),
  expire: timestamp("expire").notNull(),
});

export const insertAuthSessionSchema = createInsertSchema(authSessions).omit({
  id: true,
});

export type InsertAuthSession = z.infer<typeof insertAuthSessionSchema>;
export type AuthSession = typeof authSessions.$inferSelect;
