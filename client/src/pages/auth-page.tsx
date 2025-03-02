import { useState, useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// Helper function for OAuth provider authentication
const initiateOAuth = (provider: 'google' | 'replit') => {
  // Enhanced tracking with both timestamp and random request ID
  const clientTs = Date.now();
  const requestId = Math.random().toString(36).substring(2, 15);
  
  // Create cookie for client-side tracking (30 minute expiry)
  document.cookie = `auth_flow_track=${provider}_${clientTs}_${requestId};path=/;max-age=1800;SameSite=Lax`;
  
  // Build auth URL with tracking parameters
  const authUrl = `/api/auth/${provider}?clientTs=${clientTs}&requestId=${requestId}`;
  
  // Comprehensive logging for better debugging
  console.log(`Starting ${provider} OAuth flow at ${new Date().toISOString()}:`, {
    provider,
    clientTs,
    requestId,
    url: authUrl,
    userAgent: navigator.userAgent,
    referrer: document.referrer,
    cookiesEnabled: navigator.cookieEnabled
  });
  
  // Redirect to auth endpoint
  window.location.href = authUrl;
};

const loginSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address" }),
  password: z.string().min(1, { message: "Password is required" }),
});

const registerSchema = z.object({
  username: z.string().min(3, { message: "Username must be at least 3 characters" }),
  email: z.string().email({ message: "Please enter a valid email address" }),
  password: z.string()
    .min(8, { message: "Password must be at least 8 characters" })
    .regex(/[A-Z]/, { message: "Password must contain at least one uppercase letter" })
    .regex(/[a-z]/, { message: "Password must contain at least one lowercase letter" })
    .regex(/[0-9]/, { message: "Password must contain at least one number" }),
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export default function AuthPage() {
  const [activeTab, setActiveTab] = useState<string>("login");
  const { user, loginMutation, registerMutation } = useAuth();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();

  // Check for OAuth error parameters in the URL
  useEffect(() => {
    // Parse the URL search parameters
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get('error');
    
    if (errorCode) {
      // Show appropriate error message based on the error code
      switch (errorCode) {
        case 'invalid_state':
          toast({
            title: "Authentication Error",
            description: "Invalid OAuth state. Please try again.",
            variant: "destructive",
          });
          break;
        case 'token_exchange_failed':
          toast({
            title: "Authentication Error",
            description: "Failed to exchange authorization code. Please try again.",
            variant: "destructive",
          });
          break;
        case 'api_fetch_failed':
          toast({
            title: "Authentication Error",
            description: "Failed to fetch user data. Please try again.",
            variant: "destructive",
          });
          break;
        case 'no_email':
          toast({
            title: "Authentication Error",
            description: "No email provided by the authentication provider. Email is required.",
            variant: "destructive",
          });
          break;
        case 'login_failed':
          toast({
            title: "Authentication Error",
            description: "Failed to log in. Please try again.",
            variant: "destructive",
          });
          break;
        case 'oauth_error':
          toast({
            title: "Authentication Error",
            description: "An error occurred during authentication. Please try again.",
            variant: "destructive",
          });
          break;
        default:
          toast({
            title: "Authentication Error",
            description: "An unknown error occurred. Please try again.",
            variant: "destructive",
          });
      }
      
      // Remove the error parameter from the URL to prevent showing the error on refresh
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete('error');
      window.history.replaceState({}, document.title, newUrl.toString());
    }
  }, [location, toast]);

  // Redirect if user is already logged in
  if (user) {
    setLocation("/");
    return null;
  }

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  function onLoginSubmit(data: LoginFormValues) {
    loginMutation.mutate(data);
  }

  function onRegisterSubmit(data: RegisterFormValues) {
    const { confirmPassword, ...registerData } = data;
    registerMutation.mutate(registerData);
  }

  return (
    <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 my-8">
      <div className="flex flex-col justify-center">
        <Tabs defaultValue="login" value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-2 mb-6">
            <TabsTrigger value="login">Login</TabsTrigger>
            <TabsTrigger value="register">Register</TabsTrigger>
          </TabsList>
          
          <TabsContent value="login">
            <Card>
              <CardHeader>
                <CardTitle>Login to Your Account</CardTitle>
                <CardDescription>
                  Access your philosophy profile and saved assessments
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...loginForm}>
                  <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
                    <FormField
                      control={loginForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input placeholder="you@example.com" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={loginForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Password</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="••••••••" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button 
                      type="submit" 
                      className="w-full" 
                      disabled={loginMutation.isPending}
                    >
                      {loginMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Logging in...
                        </>
                      ) : (
                        "Login"
                      )}
                    </Button>
                    
                    <div className="relative my-4">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t border-gray-300" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
                      </div>
                    </div>

                    <div className="flex flex-col space-y-2">
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="flex items-center justify-center"
                        onClick={() => initiateOAuth("google")}
                      >
                        <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                          <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                          />
                          <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                          />
                          <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                          />
                          <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                          />
                          <path d="M1 1h22v22H1z" fill="none" />
                        </svg>
                        Sign in with Google
                      </Button>
                      
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="flex items-center justify-center bg-[#1e1e1e] text-white hover:bg-[#2d2d2d]"
                        onClick={() => initiateOAuth("replit")}
                      >
                        <svg className="mr-2 h-4 w-4" width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path fillRule="evenodd" clipRule="evenodd" d="M6.93823 20.4074C6.78314 20.2523 6.78314 20 6.93823 19.8449L11.9164 14.8668C12.0715 14.7117 12.3238 14.7117 12.4789 14.8668L13.6031 15.991C13.7582 16.1461 13.7582 16.3984 13.6031 16.5535L9.3007 20.8559C9.14561 21.011 9.14561 21.2633 9.3007 21.4184L13.6031 25.7208C13.7582 25.8759 13.7582 26.1282 13.6031 26.2833L12.4789 27.4075C12.3238 27.5626 12.0715 27.5626 11.9164 27.4075L6.93823 22.4294C6.78314 22.2743 6.78314 22.022 6.93823 21.8669L7.30526 21.4999C7.15017 21.3448 7.15017 21.0925 7.30526 20.9374L6.93823 20.4074Z" fill="white"/>
                          <path fillRule="evenodd" clipRule="evenodd" d="M25.0618 11.5926C25.2169 11.7477 25.2169 12 25.0618 12.1551L20.0836 17.1332C19.9285 17.2883 19.6762 17.2883 19.5211 17.1332L18.3969 16.009C18.2418 15.8539 18.2418 15.6016 18.3969 15.4465L22.6993 11.1441C22.8544 10.989 22.8544 10.7367 22.6993 10.5816L18.3969 6.27916C18.2418 6.12407 18.2418 5.87177 18.3969 5.71668L19.5211 4.59248C19.6762 4.43739 19.9285 4.43739 20.0836 4.59248L25.0618 9.57063C25.2169 9.72572 25.2169 9.97802 25.0618 10.1331L24.6947 10.5001C24.8498 10.6552 24.8498 10.9075 24.6947 11.0626L25.0618 11.5926Z" fill="white"/>
                          <path fillRule="evenodd" clipRule="evenodd" d="M14.1189 26.0198C13.9242 26.1089 13.6972 26.0196 13.608 25.8249L8.63292 14.1751C8.54375 13.9804 8.6331 13.7534 8.82781 13.6642L10.1248 13.0753C10.3195 12.9861 10.5465 13.0755 10.6357 13.2702L15.6108 24.9199C15.6999 25.1147 15.6106 25.3417 15.4159 25.4308L14.1189 26.0198Z" fill="white"/>
                        </svg>
                        Sign in with Replit
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="register">
            <Card>
              <CardHeader>
                <CardTitle>Create an Account</CardTitle>
                <CardDescription>
                  Join us to save your results and track your philosophical journey
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...registerForm}>
                  <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
                    <FormField
                      control={registerForm.control}
                      name="username"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Username</FormLabel>
                          <FormControl>
                            <Input placeholder="philosophylover" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input placeholder="you@example.com" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Password</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="••••••••" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirm Password</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="••••••••" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button 
                      type="submit" 
                      className="w-full" 
                      disabled={registerMutation.isPending}
                    >
                      {registerMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Creating account...
                        </>
                      ) : (
                        "Create Account"
                      )}
                    </Button>
                    
                    <div className="relative my-4">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t border-gray-300" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card px-2 text-muted-foreground">Or sign up with</span>
                      </div>
                    </div>

                    <div className="flex flex-col space-y-2">
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="flex items-center justify-center"
                        onClick={() => initiateOAuth("google")}
                      >
                        <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                          <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                          />
                          <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                          />
                          <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                          />
                          <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                          />
                          <path d="M1 1h22v22H1z" fill="none" />
                        </svg>
                        Sign up with Google
                      </Button>
                      
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="flex items-center justify-center bg-[#1e1e1e] text-white hover:bg-[#2d2d2d]"
                        onClick={() => initiateOAuth("replit")}
                      >
                        <svg className="mr-2 h-4 w-4" width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path fillRule="evenodd" clipRule="evenodd" d="M6.93823 20.4074C6.78314 20.2523 6.78314 20 6.93823 19.8449L11.9164 14.8668C12.0715 14.7117 12.3238 14.7117 12.4789 14.8668L13.6031 15.991C13.7582 16.1461 13.7582 16.3984 13.6031 16.5535L9.3007 20.8559C9.14561 21.011 9.14561 21.2633 9.3007 21.4184L13.6031 25.7208C13.7582 25.8759 13.7582 26.1282 13.6031 26.2833L12.4789 27.4075C12.3238 27.5626 12.0715 27.5626 11.9164 27.4075L6.93823 22.4294C6.78314 22.2743 6.78314 22.022 6.93823 21.8669L7.30526 21.4999C7.15017 21.3448 7.15017 21.0925 7.30526 20.9374L6.93823 20.4074Z" fill="white"/>
                          <path fillRule="evenodd" clipRule="evenodd" d="M25.0618 11.5926C25.2169 11.7477 25.2169 12 25.0618 12.1551L20.0836 17.1332C19.9285 17.2883 19.6762 17.2883 19.5211 17.1332L18.3969 16.009C18.2418 15.8539 18.2418 15.6016 18.3969 15.4465L22.6993 11.1441C22.8544 10.989 22.8544 10.7367 22.6993 10.5816L18.3969 6.27916C18.2418 6.12407 18.2418 5.87177 18.3969 5.71668L19.5211 4.59248C19.6762 4.43739 19.9285 4.43739 20.0836 4.59248L25.0618 9.57063C25.2169 9.72572 25.2169 9.97802 25.0618 10.1331L24.6947 10.5001C24.8498 10.6552 24.8498 10.9075 24.6947 11.0626L25.0618 11.5926Z" fill="white"/>
                          <path fillRule="evenodd" clipRule="evenodd" d="M14.1189 26.0198C13.9242 26.1089 13.6972 26.0196 13.608 25.8249L8.63292 14.1751C8.54375 13.9804 8.6331 13.7534 8.82781 13.6642L10.1248 13.0753C10.3195 12.9861 10.5465 13.0755 10.6357 13.2702L15.6108 24.9199C15.6999 25.1147 15.6106 25.3417 15.4159 25.4308L14.1189 26.0198Z" fill="white"/>
                        </svg>
                        Sign up with Replit
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      
      <div className="flex flex-col justify-center">
        <div className="bg-gradient-to-br from-primary/20 to-primary/10 p-8 rounded-lg">
          <h2 className="text-2xl font-bold mb-4">Discover Your Philosophical Identity</h2>
          <p className="mb-4">
            PhiloSelfAssess helps you explore your philosophical leanings through an interactive assessment experience.
          </p>
          <ul className="space-y-2 mb-6">
            <li className="flex items-start">
              <svg className="w-5 h-5 text-primary mr-2 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path>
              </svg>
              <span>Explore Western, Eastern, African, and Indigenous philosophical traditions</span>
            </li>
            <li className="flex items-start">
              <svg className="w-5 h-5 text-primary mr-2 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path>
              </svg>
              <span>Get personalized insights about your philosophical leanings</span>
            </li>
            <li className="flex items-start">
              <svg className="w-5 h-5 text-primary mr-2 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path>
              </svg>
              <span>Track your philosophical evolution over time</span>
            </li>
            <li className="flex items-start">
              <svg className="w-5 h-5 text-primary mr-2 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path>
              </svg>
              <span>Connect with resources that match your philosophical interests</span>
            </li>
          </ul>
          <p className="text-sm opacity-80">
            Create an account to save your results and track your philosophical journey over time. All your data is private and secure.
          </p>
        </div>
      </div>
    </div>
  );
}