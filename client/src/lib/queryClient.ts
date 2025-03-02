import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  console.log(`[API] ${method} request to ${url}`, data ? data : '');
  
  try {
    const res = await fetch(url, {
      method,
      headers: data ? { "Content-Type": "application/json" } : {},
      body: data ? JSON.stringify(data) : undefined,
      credentials: "include",
    });
    
    console.log(`[API] ${method} response from ${url}:`, { 
      status: res.status, 
      statusText: res.statusText,
      headers: Object.fromEntries([...res.headers.entries()])
    });
    
    await throwIfResNotOk(res);
    return res;
  } catch (error) {
    console.error(`[API] ${method} error for ${url}:`, error);
    throw error;
  }
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    console.log(`[API] GET request to ${queryKey[0]}`);
    
    try {
      const res = await fetch(queryKey[0] as string, {
        credentials: "include",
      });
      
      console.log(`[API] GET response from ${queryKey[0]}:`, { 
        status: res.status, 
        statusText: res.statusText,
        headers: Object.fromEntries([...res.headers.entries()])
      });

      if (unauthorizedBehavior === "returnNull" && res.status === 401) {
        console.log(`[API] Returning null for 401 response from ${queryKey[0]}`);
        return null;
      }

      await throwIfResNotOk(res);
      const data = await res.json();
      console.log(`[API] GET data from ${queryKey[0]}:`, data);
      return data;
    } catch (error) {
      console.error(`[API] GET error for ${queryKey[0]}:`, error);
      throw error;
    }
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
