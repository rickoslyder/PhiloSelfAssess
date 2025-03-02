import { createContext, ReactNode, useContext } from "react";
import {
  useQuery,
  useMutation,
  UseMutationResult,
} from "@tanstack/react-query";
import { insertUserSchema, type User } from "@shared/schema";
import { getQueryFn, apiRequest, queryClient } from "../lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  error: Error | null;
  loginMutation: UseMutationResult<User, Error, LoginData>;
  logoutMutation: UseMutationResult<void, Error, void>;
  registerMutation: UseMutationResult<User, Error, RegisterData>;
};

type LoginData = {
  email: string;
  password: string;
};

type RegisterData = {
  username: string;
  email: string;
  password: string;
};

export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const {
    data: user,
    error,
    isLoading,
  } = useQuery<User | null, Error>({
    queryKey: ["/api/user"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    onSuccess: (userData) => {
      console.log("[Auth] User data loaded:", userData ? "Authenticated" : "Not authenticated");
    },
    onError: (err) => {
      console.error("[Auth] Failed to load user data:", err);
    }
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginData) => {
      console.log("[Auth] Attempting login for:", credentials.email);
      try {
        const res = await apiRequest("POST", "/api/login", credentials);
        const data = await res.json();
        console.log("[Auth] Login response:", data);
        
        // Check if the response indicates an error
        if (!data.success) {
          console.error("[Auth] Login failed:", data.message);
          throw new Error(data.message || "Invalid email or password");
        }
        
        console.log("[Auth] Login successful for:", data.user?.email);
        return data.user;
      } catch (error) {
        console.error("[Auth] Login request error:", error);
        throw error;
      }
    },
    onSuccess: (user: User) => {
      queryClient.setQueryData(["/api/user"], user);
      toast({
        title: "Login successful",
        description: `Welcome back, ${user.username}!`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Login failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (credentials: RegisterData) => {
      console.log("[Auth] Attempting registration for:", credentials.email);
      try {
        const res = await apiRequest("POST", "/api/register", credentials);
        const data = await res.json();
        console.log("[Auth] Registration response:", data);
        
        // Check if the response indicates an error
        if (!data.success) {
          console.error("[Auth] Registration failed:", data);
          
          // Handle validation errors
          if (data.errors) {
            const errorMessages: string[] = [];
            
            // Extract validation error messages
            Object.entries(data.errors).forEach(([field, fieldErrors]: [string, any]) => {
              console.log("[Auth] Validation error in field:", field, fieldErrors);
              if (field === "_errors" && Array.isArray(fieldErrors) && fieldErrors.length) {
                errorMessages.push(...fieldErrors);
              } else if (typeof fieldErrors === "object") {
                // Handle nested errors (e.g., password errors)
                Object.entries(fieldErrors).forEach(([nestedField, nestedErrors]: [string, any]) => {
                  console.log("[Auth] Nested validation error:", nestedField, nestedErrors);
                  if (nestedErrors._errors && Array.isArray(nestedErrors._errors)) {
                    errorMessages.push(...nestedErrors._errors);
                  }
                });
              }
            });
            
            // Create a readable error message
            const errorMessage = errorMessages.length > 0 
              ? errorMessages.join(" ") 
              : data.message || "Registration failed";
            
            console.error("[Auth] Formatted registration error:", errorMessage);  
            throw new Error(errorMessage);
          }
          
          throw new Error(data.message || "Registration failed");
        }
        
        console.log("[Auth] Registration successful for:", data.user?.email);
        return data.user;
      } catch (error) {
        console.error("[Auth] Registration request error:", error);
        throw error;
      }
    },
    onSuccess: (user: User) => {
      queryClient.setQueryData(["/api/user"], user);
      toast({
        title: "Registration successful",
        description: `Welcome, ${user.username}! Your account has been created.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Registration failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/logout");
    },
    onSuccess: () => {
      queryClient.setQueryData(["/api/user"], null);
      toast({
        title: "Logged out",
        description: "You have been successfully logged out.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Logout failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return (
    <AuthContext.Provider
      value={{
        user: user || null,
        isLoading,
        error,
        loginMutation,
        logoutMutation,
        registerMutation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}