import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express, Request, Response, NextFunction } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { 
  userRegistrationSchema, 
  userLoginSchema, 
  type User as SchemaUser, 
  type InsertUser, 
  type UserRegistration, 
  type UserLogin 
} from "@shared/schema";
import { log } from "./vite";
import pgSession from "connect-pg-simple";
import { pool } from "./db";

// Extend Express.User interface to work with our User type
declare global {
  namespace Express {
    interface User extends SchemaUser {}
  }
}

// Password hashing utilities using Node.js crypto module
const scryptAsync = promisify(scrypt);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

export async function comparePasswords(supplied: string, stored: string): Promise<boolean> {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

// Set up passport authentication
export function setupAuth(app: Express) {
  // Generate a secure random string for session secret
  const SESSION_SECRET = process.env.SESSION_SECRET || randomBytes(32).toString("hex");
  
  // Create a PostgreSQL session store
  const PostgresStore = pgSession(session);
  const sessionStore = new PostgresStore({
    pool,
    createTableIfMissing: true
  });
  
  // Configure session middleware
  app.use(
    session({
      secret: SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store: sessionStore,
      cookie: {
        secure: process.env.NODE_ENV === "production",
        httpOnly: true,
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      },
    })
  );
  
  // Initialize passport
  app.use(passport.initialize());
  app.use(passport.session());
  
  // Configure local strategy
  passport.use(
    new LocalStrategy(
      {
        usernameField: "email",
        passwordField: "password",
      },
      async (email, password, done) => {
        try {
          const user = await storage.getUserByEmail(email);
          
          if (!user) {
            log(`Login failed: User with email ${email} not found`, "auth");
            return done(null, false, { message: "Invalid email or password" });
          }
          
          const isPasswordValid = await comparePasswords(password, user.password_hash);
          if (!isPasswordValid) {
            log(`Login failed: Invalid password for ${email}`, "auth");
            return done(null, false, { message: "Invalid email or password" });
          }
          
          // Update last login time
          const updatedUser = await storage.updateUserLastLogin(user.id);
          log(`User ${email} logged in successfully`, "auth");
          return done(null, updatedUser);
        } catch (error) {
          log(`Login error: ${error}`, "auth");
          return done(error);
        }
      }
    )
  );
  
  // Serialize user to session
  passport.serializeUser((user, done) => {
    done(null, user.id);
  });
  
  // Deserialize user from session
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      done(null, user);
    } catch (error) {
      done(error);
    }
  });
  
  // Register user
  app.post("/api/register", async (req: Request, res: Response) => {
    try {
      // Validate registration data
      const result = userRegistrationSchema.safeParse(req.body);
      
      if (!result.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid registration data",
          errors: result.error.format()
        });
      }
      
      const registrationData = result.data as UserRegistration;
      
      // Check if user with email already exists
      const existingUserEmail = await storage.getUserByEmail(registrationData.email);
      if (existingUserEmail) {
        return res.status(400).json({
          success: false,
          message: "Email already in use"
        });
      }
      
      // Check if username is already taken
      const existingUsername = await storage.getUserByUsername(registrationData.username);
      if (existingUsername) {
        return res.status(400).json({
          success: false,
          message: "Username already taken"
        });
      }
      
      // Hash password
      const hashedPassword = await hashPassword(registrationData.password);
      
      // Create user in database
      const user = await storage.createUser({
        username: registrationData.username,
        email: registrationData.email,
        password_hash: hashedPassword
      });
      
      // Create empty profile for the user
      await storage.createUserProfile({
        user_id: user.id,
        display_name: registrationData.username,
        bio: null,
        avatar_url: null,
        philosophical_interests: []
      });
      
      // Log in the user after registration
      req.login(user, (err) => {
        if (err) {
          log(`Registration login error: ${err}`, "auth");
          return res.status(500).json({
            success: false,
            message: "Error during registration login"
          });
        }
        
        // Return success response with user data (excluding password)
        const { password_hash, ...userData } = user;
        log(`User registered and logged in: ${user.email}`, "auth");
        return res.status(201).json({
          success: true,
          message: "Registration successful",
          user: userData
        });
      });
    } catch (error) {
      log(`Registration error: ${error}`, "auth");
      return res.status(500).json({
        success: false,
        message: "Error during registration"
      });
    }
  });
  
  // Login user
  app.post("/api/login", (req: Request, res: Response, next: NextFunction) => {
    // Validate login data
    const result = userLoginSchema.safeParse(req.body);
    
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid login data",
        errors: result.error.format()
      });
    }
    
    passport.authenticate("local", (err: any, user: any, info: any) => {
      if (err) {
        log(`Login error: ${err}`, "auth");
        return next(err);
      }
      
      if (!user) {
        return res.status(401).json({
          success: false,
          message: info?.message || "Invalid email or password"
        });
      }
      
      req.login(user, (err: any) => {
        if (err) {
          log(`Login session error: ${err}`, "auth");
          return next(err);
        }
        
        // Return success response with user data (excluding password)
        const { password_hash, ...userData } = user;
        log(`User logged in: ${user.email}`, "auth");
        return res.status(200).json({
          success: true,
          message: "Login successful",
          user: userData
        });
      });
    })(req, res, next);
  });
  
  // Logout user
  app.post("/api/logout", (req: Request, res: Response) => {
    const email = (req.user as SchemaUser)?.email;
    req.logout((err: any) => {
      if (err) {
        log(`Logout error: ${err}`, "auth");
        return res.status(500).json({
          success: false,
          message: "Error during logout"
        });
      }
      
      log(`User logged out: ${email || 'unknown'}`, "auth");
      return res.status(200).json({
        success: true,
        message: "Logout successful"
      });
    });
  });
  
  // Get current user
  app.get("/api/user", (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }
    
    // Return user data (excluding password)
    const { password_hash, ...userData } = req.user as SchemaUser;
    return res.status(200).json({
      success: true,
      user: userData
    });
  });
  
  // Get user profile
  app.get("/api/user/profile", async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }
    
    try {
      const user = req.user as SchemaUser;
      const profile = await storage.getUserProfile(user.id);
      
      return res.status(200).json({
        success: true,
        profile
      });
    } catch (error) {
      log(`Get profile error: ${error}`, "auth");
      return res.status(500).json({
        success: false,
        message: "Error retrieving profile"
      });
    }
  });
  
  // Update user profile
  app.patch("/api/user/profile", async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }
    
    try {
      const user = req.user as SchemaUser;
      const updatedProfile = await storage.updateUserProfile(user.id, req.body);
      
      return res.status(200).json({
        success: true,
        profile: updatedProfile
      });
    } catch (error) {
      log(`Update profile error: ${error}`, "auth");
      return res.status(500).json({
        success: false,
        message: "Error updating profile"
      });
    }
  });
  
  // Get user sessions
  app.get("/api/user/sessions", async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }
    
    try {
      const user = req.user as SchemaUser;
      const sessions = await storage.getUserSessions(user.id);
      
      return res.status(200).json({
        success: true,
        sessions
      });
    } catch (error) {
      log(`Get sessions error: ${error}`, "auth");
      return res.status(500).json({
        success: false,
        message: "Error retrieving sessions"
      });
    }
  });
  
  // Link current session to user (for anonymous sessions)
  app.post("/api/sessions/:sessionId/claim", async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }
    
    try {
      const { sessionId } = req.params;
      const user = req.user as SchemaUser;
      
      // Check if session exists
      const session = await storage.getSessionBySessionId(sessionId);
      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Session not found"
        });
      }
      
      // Link session to user
      const updatedSession = await storage.linkSessionToUser(sessionId, user.id);
      
      return res.status(200).json({
        success: true,
        session: updatedSession
      });
    } catch (error) {
      log(`Claim session error: ${error}`, "auth");
      return res.status(500).json({
        success: false,
        message: "Error claiming session"
      });
    }
  });
}

// Authentication middleware
export function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({
    success: false,
    message: "Not authenticated"
  });
}