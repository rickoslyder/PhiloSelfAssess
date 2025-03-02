import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const CATEGORIES = [
  { id: "knowledge", label: "Knowledge" },
  { id: "morality", label: "Morality" },
  { id: "politics", label: "Politics & Society" },
  { id: "existential", label: "Existential Views" },
];

export default function Home() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [difficulty, setDifficulty] = useState<"beginner" | "advanced">("beginner");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    CATEGORIES.map((category) => category.id)
  );

  const handleCategoryChange = (categoryId: string, checked: boolean) => {
    if (checked) {
      setSelectedCategories((prev) => [...prev, categoryId]);
    } else {
      setSelectedCategories((prev) => prev.filter((id) => id !== categoryId));
    }
  };

  const handleStartAssessment = async () => {
    if (selectedCategories.length === 0) {
      toast({
        title: "Please select at least one category",
        description: "You need to select at least one category to start the assessment.",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await apiRequest("POST", "/api/sessions", {
        difficulty,
        categories: selectedCategories,
      });
      
      const { sessionId } = await response.json();
      navigate(`/questionnaire?sessionId=${sessionId}`);
    } catch (error) {
      toast({
        title: "Error starting assessment",
        description: "An error occurred while starting the assessment. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="w-full max-w-4xl">
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="flex flex-col md:flex-row">
          <div className="md:w-1/2 bg-primary p-8 text-white flex flex-col justify-center">
            <h2 className="text-3xl font-heading font-bold mb-6">
              Discover Your Philosophical Profile
            </h2>
            <p className="mb-6">
              Answer a series of statements to uncover your philosophical leanings, learn key concepts, 
              and see where you stand on major debates in ethics, knowledge, and more.
            </p>
            <div className="flex flex-col space-y-3 mb-6">
              <div className="flex items-center">
                <CheckIcon className="h-5 w-5 text-accent mr-2" />
                <span>Understand your moral foundation</span>
              </div>
              <div className="flex items-center">
                <CheckIcon className="h-5 w-5 text-accent mr-2" />
                <span>Learn about different philosophical traditions</span>
              </div>
              <div className="flex items-center">
                <CheckIcon className="h-5 w-5 text-accent mr-2" />
                <span>Compare your views with philosophical schools</span>
              </div>
            </div>
            <p className="text-sm opacity-80">
              This assessment takes about 10-15 minutes to complete.
            </p>
          </div>
          <div className="md:w-1/2 p-8">
            <h3 className="text-2xl font-heading font-bold mb-6">Start Your Journey</h3>
            <p className="mb-6 text-neutral-600">
              This is not a definitive test but a starting point for self-reflection. 
              You can save your progress and come back anytime.
            </p>
            <div className="mb-8">
              <div className="mb-4">
                <label className="block text-sm font-medium text-neutral-700 mb-1">
                  Choose difficulty:
                </label>
                <div className="flex p-1 bg-neutral-100 rounded-lg w-full max-w-xs relative">
                  <div 
                    className="absolute bg-white w-1/2 h-8 rounded-md shadow-sm transition-transform duration-300" 
                    style={{ transform: difficulty === "beginner" ? "translateX(0%)" : "translateX(100%)" }}
                  />
                  <button 
                    className={`relative z-10 w-1/2 py-1.5 rounded-md font-medium ${difficulty === "beginner" ? "text-primary" : "text-neutral-400"}`}
                    onClick={() => setDifficulty("beginner")}
                  >
                    Beginner
                  </button>
                  <button 
                    className={`relative z-10 w-1/2 py-1.5 rounded-md font-medium ${difficulty === "advanced" ? "text-primary" : "text-neutral-400"}`}
                    onClick={() => setDifficulty("advanced")}
                  >
                    Advanced
                  </button>
                </div>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-neutral-700 mb-1">
                  Choose categories:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((category) => (
                    <label 
                      key={category.id}
                      className="flex items-center p-2 bg-neutral-50 rounded-md hover:bg-primary-light/10 cursor-pointer"
                    >
                      <Checkbox 
                        className="mr-2 text-primary" 
                        checked={selectedCategories.includes(category.id)}
                        onCheckedChange={(checked) => 
                          handleCategoryChange(category.id, checked as boolean)
                        }
                      />
                      <span>{category.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-3">
              <Button 
                className="flex-grow bg-primary hover:bg-primary-dark text-white transition-colors" 
                onClick={handleStartAssessment}
              >
                <span>Start Assessment</span>
                <ArrowRightIcon className="ml-2 h-4 w-4" />
              </Button>
              <Button variant="secondary" className="flex-grow-0">
                Learn More
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ArrowRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}
