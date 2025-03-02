import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Menu } from "lucide-react";

export default function Header() {
  return (
    <header className="bg-white shadow-sm py-3">
      <div className="container mx-auto px-4 flex justify-between items-center">
        <Link href="/">
          <a className="flex items-center space-x-2">
            <svg className="w-8 h-8 text-primary" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 2a8 8 0 100 16 8 8 0 000-16zm0 14a6 6 0 110-12 6 6 0 010 12zm-1-7a1 1 0 112 0v3a1 1 0 11-2 0V9z" clipRule="evenodd"></path>
            </svg>
            <h1 className="text-xl font-heading font-bold text-primary">PhiloSelfAssess</h1>
          </a>
        </Link>
        
        {/* Desktop Navigation */}
        <nav className="hidden md:flex space-x-6">
          <Link href="#how-it-works">
            <a className="text-neutral-600 hover:text-primary transition-colors">How It Works</a>
          </Link>
          <Link href="#resources">
            <a className="text-neutral-600 hover:text-primary transition-colors">Resources</a>
          </Link>
          <Link href="#about">
            <a className="text-neutral-600 hover:text-primary transition-colors">About</a>
          </Link>
          <Button className="bg-primary text-white hover:bg-primary-dark transition-colors">
            Sign In
          </Button>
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
              <Link href="#how-it-works">
                <a className="text-lg font-medium">How It Works</a>
              </Link>
              <Link href="#resources">
                <a className="text-lg font-medium">Resources</a>
              </Link>
              <Link href="#about">
                <a className="text-lg font-medium">About</a>
              </Link>
              <Button className="bg-primary text-white hover:bg-primary-dark w-full mt-4">
                Sign In
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
