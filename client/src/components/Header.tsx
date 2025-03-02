import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, User, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export default function Header() {
  const { user, logoutMutation } = useAuth();
  const [location] = useLocation();

  const handleLogout = () => {
    logoutMutation.mutate();
  };

  return (
    <header className="bg-white shadow-sm py-3">
      <div className="container mx-auto px-4 flex justify-between items-center">
        <Link href="/" className="flex items-center space-x-2">
          <svg className="w-8 h-8 text-primary" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 2a8 8 0 100 16 8 8 0 000-16zm0 14a6 6 0 110-12 6 6 0 010 12zm-1-7a1 1 0 112 0v3a1 1 0 11-2 0V9z" clipRule="evenodd"></path>
          </svg>
          <h1 className="text-xl font-heading font-bold text-primary">PhiloSelfAssess</h1>
        </Link>
        
        {/* Desktop Navigation */}
        <nav className="hidden md:flex space-x-6 items-center">
          <Link href="/" className={`text-neutral-600 hover:text-primary transition-colors ${location === "/" ? "text-primary font-medium" : ""}`}>
            Home
          </Link>
          <Link href="/questionnaire" className={`text-neutral-600 hover:text-primary transition-colors ${location === "/questionnaire" ? "text-primary font-medium" : ""}`}>
            Take Assessment
          </Link>
          
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="flex items-center gap-2">
                  <User className="h-4 w-4" />
                  <span>{user.username}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile" className="cursor-pointer w-full">
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/my-assessments" className="cursor-pointer w-full">
                    My Assessments
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link href="/auth">
              <Button>Sign In</Button>
            </Link>
          )}
        </nav>
        
        {/* Mobile Navigation */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" className="md:hidden p-0">
              <Menu className="h-6 w-6 text-neutral-600" />
            </Button>
          </SheetTrigger>
          <SheetContent>
            <div className="flex flex-col space-y-4 mt-8">
              <Link href="/" className={`text-lg font-medium ${location === "/" ? "text-primary" : ""}`}>
                Home
              </Link>
              <Link href="/questionnaire" className={`text-lg font-medium ${location === "/questionnaire" ? "text-primary" : ""}`}>
                Take Assessment
              </Link>
              
              {user ? (
                <>
                  <div className="text-lg font-medium mt-4 py-2 border-t">
                    Signed in as <span className="font-bold">{user.username}</span>
                  </div>
                  <Link href="/profile" className="text-lg font-medium">
                    Profile
                  </Link>
                  <Link href="/my-assessments" className="text-lg font-medium">
                    My Assessments
                  </Link>
                  <Button 
                    variant="destructive" 
                    className="mt-4" 
                    onClick={handleLogout}
                    disabled={logoutMutation.isPending}
                  >
                    {logoutMutation.isPending ? "Logging out..." : "Logout"}
                  </Button>
                </>
              ) : (
                <Link href="/auth">
                  <Button className="bg-primary text-white hover:bg-primary-dark w-full mt-4">
                    Sign In
                  </Button>
                </Link>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
