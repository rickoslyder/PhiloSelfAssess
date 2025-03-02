import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import express, { Express, Request, Response, NextFunction, CookieOptions } from "express";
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

// Extend express-session with oauthState property
declare module 'express-session' {
  interface SessionData {
    oauthState?: string;
  }
}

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

// Generate a valid username from a display name or email
function generateUsername(input: string): string {
  // Remove the email domain if input is an email
  const username = input.includes('@') ? input.split('@')[0] : input;
  
  // Remove special characters and replace spaces with underscores
  return username
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 20); // Limit length to 20 characters
}

// Set up passport authentication
export function setupAuth(app: Express) {
  // Generate a secure random string for session secret
  const SESSION_SECRET = process.env.SESSION_SECRET || randomBytes(32).toString("hex");
  
  // Create a PostgreSQL session store
  const PostgresStore = pgSession(session);
  log(`Setting up PostgresStore for session management`, "auth");
  
  // Create session store instance
  const sessionStore = new PostgresStore({
    pool,
    createTableIfMissing: true
  });
  
  log(`PostgresStore initialized successfully`, "auth");
  
  // Test the session store connection
  sessionStore.get("test-session", (err, session) => {
    if (err) {
      log(`Session store test failed: ${err}`, "auth");
    } else {
      log(`Session store test successful. Results: ${session ? "Session found" : "No session found (expected)"}`, "auth");
    }
  });
  
  // Determine if we're in production
  // In Replit, we can check the REPL_ENVIRONMENT or REPL_SLUG to determine if we're in production
  const isReplitProduction = process.env.REPL_ENVIRONMENT === 'production' || 
                            (process.env.REPL_SLUG && !process.env.REPL_OWNER);
  const isProduction = process.env.NODE_ENV === "production" || isReplitProduction;
  
  log(`Auth environment: NODE_ENV=${process.env.NODE_ENV}, REPL_ENVIRONMENT=${process.env.REPL_ENVIRONMENT}, isProduction=${isProduction}`, "auth");
  
  // Trust proxy (needed for cookies to work through Replit proxy)
  app.set('trust proxy', 1);
  
  // Configure session middleware
  app.use(
    session({
      secret: SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store: sessionStore,
      cookie: {
        secure: isProduction, // Only use secure cookies in production
        httpOnly: true,
        sameSite: isProduction ? 'none' : 'lax', // 'none' for cross-site requests in production
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      } as session.CookieOptions,
      proxy: isProduction // Trust the reverse proxy when running in production
    })
  );
  
  // Initialize passport
  app.use(passport.initialize());
  app.use(passport.session());
  
  // Configure Google OAuth strategy if credentials are available
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    // Get the host from environment or use default localhost
    // Determine environment
    const isDevelopment = process.env.NODE_ENV !== "production";
    
    // In development, use localhost or .replit.dev domain
    // In production, use the current hostname from the request
    let host = "http://localhost:5000";
    
    if (!isDevelopment) {
      // Check if we have req.headers.host to determine the actual host
      const domain = process.env.REPL_SLUG || "philoselfassess";
      
      // Support both replit.app and replit.dev domains
      if (process.env.REPL_ENVIRONMENT === "development") {
        host = `https://${domain}.replit.dev`;
      } else {
        host = `https://${domain}.replit.app`;
      }
    }
    
    // Use fixed callback URL for Google OAuth
    // IMPORTANT: This must match exactly what's configured in Google Cloud Console
    // In production, this must be the exact URL registered in Google Cloud Console
    const callbackURL = `${host}/api/auth/google/callback`;
    
    log(`Google OAuth using callback URL: ${callbackURL}`, "auth");
      
    passport.use(
      new GoogleStrategy(
        {
          clientID: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          callbackURL,
          scope: ["profile", "email"],
        },
        async (accessToken, refreshToken, profile, done) => {
          try {
            const email = profile.emails?.[0]?.value;
            
            if (!email) {
              log("Google login failed: No email provided in profile", "auth");
              return done(null, false, { message: "No email provided by Google" });
            }
            
            // Check if user exists
            let user = await storage.getUserByEmail(email);
            
            if (!user) {
              // Create new user from Google profile
              const username = generateUsername(profile.displayName || email);
              
              // Check if generated username is taken
              const existingUsername = await storage.getUserByUsername(username);
              const finalUsername = existingUsername 
                ? `${username}${Math.floor(Math.random() * 1000)}`
                : username;
              
              // Create random password for OAuth users
              const randomPassword = randomBytes(16).toString("hex");
              const hashedPassword = await hashPassword(randomPassword);
              
              // Create user
              user = await storage.createUser({
                username: finalUsername,
                email,
                password_hash: hashedPassword,
              });
              
              // Create profile
              await storage.createUserProfile({
                user_id: user.id,
                display_name: profile.displayName || finalUsername,
                bio: null,
                avatar_url: profile.photos?.[0]?.value || null,
                philosophical_interests: []
              });
              
              log(`New user created from Google login: ${email}`, "auth");
            }
            
            // Update last login time
            const updatedUser = await storage.updateUserLastLogin(user.id);
            log(`User ${email} logged in via Google successfully`, "auth");
            return done(null, updatedUser);
          } catch (error) {
            log(`Google login error: ${error}`, "auth");
            return done(error);
          }
        }
      )
    );
  } else {
    log("Google OAuth credentials not found, Google login will not be available", "auth");
  }
  
  // Configure Replit OAuth strategy with custom implementation
  // Since there's no official passport-replit package, we'll use our own implementation
  // for the Replit login button and handle the OAuth flow in separate routes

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
  
  // Google OAuth routes
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    // Initiate Google OAuth login
    app.get(
      "/api/auth/google",
      passport.authenticate("google", { scope: ["profile", "email"] })
    );
    
    // Google OAuth callback
    app.get(
      "/api/auth/google/callback",
      (req: Request, res: Response, next: NextFunction) => {
        log(`Google OAuth callback received. Query: ${JSON.stringify(req.query)}`, "auth");
        log(`Cookies received: ${JSON.stringify(req.headers.cookie)}`, "auth");
        log(`Session info: ${req.session.id}`, "auth");
        log(`Full session data: ${JSON.stringify(req.session)}`, "auth");
        log(`Request headers: ${JSON.stringify(req.headers)}`, "auth");
        log(`Hostname: ${req.hostname}, Original URL: ${req.originalUrl}`, "auth");
        
        // Add detailed error handling for passport authentication
        passport.authenticate("google", { failureRedirect: "/auth" }, (err, user, info) => {
          if (err) {
            log(`Google OAuth error: ${err}`, "auth");
            return res.redirect("/auth?error=auth_error");
          }
          
          if (!user) {
            log(`Google OAuth failed to return user. Info: ${JSON.stringify(info)}`, "auth");
            return res.redirect("/auth?error=no_user");
          }
          
          // Log in the user
          req.login(user, (loginErr) => {
            if (loginErr) {
              log(`Google OAuth login error: ${loginErr}`, "auth");
              return res.redirect("/auth?error=login_error");
            }
            
            log(`Google OAuth login successful for user: ${user.email}`, "auth");
            // This header helps debug possible cookie issues
            res.setHeader('X-Auth-Callback-Success', 'true');
            
            // Set a specific cookie for testing cookie functionality
            res.cookie('auth_test', 'success', { 
              maxAge: 60000, // 1 minute
              httpOnly: true,
              secure: isProduction,
              sameSite: isProduction ? 'none' : 'lax'
            } as CookieOptions);
            
            return res.redirect("/");
          });
        })(req, res, next);
      }
    );
  }
  
  // Replit OAuth implementation
  if (process.env.REPLIT_CLIENT_ID && process.env.REPLIT_CLIENT_SECRET) {
    // Replit does not have an official passport strategy, so we implement it manually
    
    // Initiate Replit OAuth login
    app.get("/api/auth/replit", (req: Request, res: Response) => {
      // Use the same host logic as Google OAuth for consistency
      // Determine environment
      const isDevelopment = process.env.NODE_ENV !== "production";
      
      // In development, use localhost or .replit.dev domain
      // In production, use the current hostname from the request
      let host = "http://localhost:5000";
      
      if (!isDevelopment) {
        // Check if we have req.headers.host to determine the actual host
        const domain = process.env.REPL_SLUG || "philoselfassess";
        
        // Support both replit.app and replit.dev domains
        if (process.env.REPL_ENVIRONMENT === "development") {
          host = `https://${domain}.replit.dev`;
        } else {
          host = `https://${domain}.replit.app`;
        }
      }
      
      // Use fixed callback URL for Replit OAuth
      // IMPORTANT: This must match exactly what's configured in Replit OAuth settings
      const redirectUri = `${host}/api/auth/replit/callback`;
      
      log(`Replit OAuth using callback URL: ${redirectUri}`, "auth");
      
      // Save state in session to prevent CSRF attacks
      const state = randomBytes(16).toString("hex");
      req.session.oauthState = state;
      
      // Redirect to Replit's authorization endpoint
      const authUrl = new URL("https://replit.com/auth/authorize");
      authUrl.searchParams.append("client_id", process.env.REPLIT_CLIENT_ID || "");
      authUrl.searchParams.append("redirect_uri", redirectUri);
      authUrl.searchParams.append("scope", "profile:read");
      authUrl.searchParams.append("response_type", "code");
      authUrl.searchParams.append("state", state);
      
      res.redirect(authUrl.toString());
    });
    
    // Replit OAuth callback
    app.get("/api/auth/replit/callback", async (req: Request, res: Response) => {
      try {
        log(`Replit OAuth callback received. Query: ${JSON.stringify(req.query)}`, "auth");
        log(`Cookies received: ${JSON.stringify(req.headers.cookie)}`, "auth");
        log(`Session info: ${req.session.id}`, "auth");
        
        const { code, state } = req.query;
        
        // Verify state to prevent CSRF attacks
        if (!state || state !== req.session.oauthState) {
          log(`Replit OAuth callback: Invalid state. Expected: ${req.session.oauthState}, Got: ${state}`, "auth");
          return res.redirect("/auth?error=invalid_state");
        }
        
        // Delete state from session
        delete req.session.oauthState;
        
        // Exchange authorization code for access token
        // Use the same host logic as before for consistency
        // Determine environment
        const isDevelopment = process.env.NODE_ENV !== "production";
        
        // In development, use localhost or .replit.dev domain
        // In production, use the current hostname from the request
        let host = "http://localhost:5000";
        
        if (!isDevelopment) {
          // Check if we have req.headers.host to determine the actual host
          const domain = process.env.REPL_SLUG || "philoselfassess";
          
          // Support both replit.app and replit.dev domains
          if (process.env.REPL_ENVIRONMENT === "development") {
            host = `https://${domain}.replit.dev`;
          } else {
            host = `https://${domain}.replit.app`;
          }
        }
        
        // Use fixed callback URL for Replit OAuth
        const redirectUri = `${host}/api/auth/replit/callback`;
        
        log(`Replit OAuth callback with redirect URI: ${redirectUri}`, "auth");
        
        const tokenUrl = "https://replit.com/auth/token";
        const tokenResponse = await fetch(tokenUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            client_id: process.env.REPLIT_CLIENT_ID || "",
            client_secret: process.env.REPLIT_CLIENT_SECRET || "",
            grant_type: "authorization_code",
            code: code as string,
            redirect_uri: redirectUri,
          }),
        });
        
        if (!tokenResponse.ok) {
          log(`Replit OAuth token error: ${await tokenResponse.text()}`, "auth");
          return res.redirect("/auth?error=token_exchange_failed");
        }
        
        const tokenData = await tokenResponse.json();
        const accessToken = tokenData.access_token;
        
        // Fetch user info
        const userResponse = await fetch("https://replit.com/api/v1/user/info", {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
        
        if (!userResponse.ok) {
          log(`Replit API error: ${await userResponse.text()}`, "auth");
          return res.redirect("/auth?error=api_fetch_failed");
        }
        
        const userData = await userResponse.json();
        const username = userData.username;
        const email = userData.email;
        
        if (!email) {
          log("Replit login failed: No email provided", "auth");
          return res.redirect("/auth?error=no_email");
        }
        
        // Check if user exists
        let user = await storage.getUserByEmail(email);
        
        if (!user) {
          // Create new user from Replit profile
          const appUsername = generateUsername(username || email);
          
          // Check if generated username is taken
          const existingUsername = await storage.getUserByUsername(appUsername);
          const finalUsername = existingUsername 
            ? `${appUsername}${Math.floor(Math.random() * 1000)}`
            : appUsername;
          
          // Create random password for OAuth users
          const randomPassword = randomBytes(16).toString("hex");
          const hashedPassword = await hashPassword(randomPassword);
          
          // Create user
          user = await storage.createUser({
            username: finalUsername,
            email,
            password_hash: hashedPassword,
          });
          
          // Create profile
          await storage.createUserProfile({
            user_id: user.id,
            display_name: username || finalUsername,
            bio: null,
            avatar_url: userData.profile?.avatar || null,
            philosophical_interests: []
          });
          
          log(`New user created from Replit login: ${email}`, "auth");
        }
        
        // Update last login time
        const updatedUser = await storage.updateUserLastLogin(user.id);
        
        // Login the user
        req.login(updatedUser, (err) => {
          if (err) {
            log(`Replit OAuth login error: ${err}`, "auth");
            return res.redirect("/auth?error=login_failed");
          }
          
          log(`User ${email} logged in via Replit successfully`, "auth");
          
          // This header helps debug possible cookie issues
          res.setHeader('X-Auth-Callback-Success', 'true');
          
          // Set a specific cookie for testing cookie functionality
          res.cookie('auth_test', 'success', { 
            maxAge: 60000, // 1 minute
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'none' : 'lax'
          } as CookieOptions);
          
          return res.redirect("/");
        });
      } catch (error) {
        log(`Replit OAuth error: ${error}`, "auth");
        res.redirect("/auth?error=oauth_error");
      }
    });
  } else {
    log("Replit OAuth credentials not found, Replit login will not be available", "auth");
  }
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