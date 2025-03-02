import { useState, useEffect, useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import StatementCard from "@/components/StatementCard";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { InfoIcon, ArrowLeft, ArrowRight, Save } from "lucide-react";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";

interface Statement {
  id: number;
  category: string;
  statement: string;
  bucket_tags: string[];
  weight: number;
  difficulty: string;
}

export default function Questionnaire() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const sessionId = useMemo(() => new URLSearchParams(search).get("sessionId"), [search]);
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0);
  const [responses, setResponses] = useLocalStorage<Record<number, number>>(
    `responses-${sessionId}`,
    {}
  );
  const [isSaving, setIsSaving] = useState(false);
  const [infoDialogOpen, setInfoDialogOpen] = useState(false);
  
  // Define TypeScript interfaces
  interface SessionData {
    id: number;
    session_id: string;
    user_id?: number;
    difficulty: string;
    categories: string[];
    created_at: string;
    results?: Record<string, number>;
  }

  // Fetch session data
  const { data: sessionData, isLoading: isLoadingSession } = useQuery<SessionData>({
    queryKey: [`/api/sessions/${sessionId}`],
    enabled: !!sessionId,
  });

  // Fetch statements for the session
  const { data: statements, isLoading: isLoadingStatements } = useQuery<Statement[]>({
    queryKey: [`/api/statements?difficulty=${sessionData?.difficulty}&categories=${sessionData?.categories?.join(',')}`],
    enabled: !!sessionData,
  });

  // Define category type
  interface CategoryGroup {
    category: string;
    statements: Statement[];
  }
  
  // Group statements by category
  const statementsByCategory = useMemo<CategoryGroup[]>(() => {
    if (!statements) return [];
    
    const categoriesInOrder = sessionData?.categories || [];
    const grouped = categoriesInOrder.map((category: string) => ({
      category,
      statements: statements.filter((s: Statement) => s.category === category)
    }));
    
    return grouped;
  }, [statements, sessionData]);

  // Current category data
  const currentCategory = useMemo<CategoryGroup | null>(() => {
    if (!statementsByCategory.length) return null;
    return statementsByCategory[currentCategoryIndex];
  }, [statementsByCategory, currentCategoryIndex]);

  // Progress calculation
  const progress = useMemo(() => {
    if (!statements || statements.length === 0) return 0;
    
    const totalStatements = statements.length;
    const answeredStatements = Object.keys(responses).length;
    return Math.round((answeredStatements / totalStatements) * 100);
  }, [statements, responses]);

  // Save responses mutation
  const saveResponseMutation = useMutation({
    mutationFn: async () => {
      const responseData = Object.entries(responses).map(([statementId, response]) => ({
        statement_id: parseInt(statementId),
        response,
        session_id: sessionId
      }));
      
      await apiRequest("POST", "/api/responses", { responses: responseData });
    },
    onSuccess: () => {
      toast({
        title: "Progress saved",
        description: "Your responses have been saved successfully."
      });
      setIsSaving(false);
    },
    onError: () => {
      toast({
        title: "Error saving progress",
        description: "There was an error saving your progress. Please try again.",
        variant: "destructive"
      });
      setIsSaving(false);
    }
  });

  // Handle response change
  const handleResponseChange = (statementId: number, value: number) => {
    setResponses(prev => ({
      ...prev,
      [statementId]: value
    }));
  };

  const saveAndExit = async () => {
    setIsSaving(true);
    await saveResponseMutation.mutateAsync();
    navigate("/");
  };

  // Handle navigation
  const handlePrevious = () => {
    if (currentCategoryIndex > 0) {
      setCurrentCategoryIndex(prev => prev - 1);
    }
  };

  const handleNext = async () => {
    // Auto-save responses
    await saveResponseMutation.mutateAsync();
    
    if (currentCategoryIndex < statementsByCategory.length - 1) {
      setCurrentCategoryIndex(prev => prev + 1);
    } else {
      navigate(`/results/${sessionId}`);
    }
  };

  // Loading state
  if (isLoadingSession || isLoadingStatements || !currentCategory) {
    return <div className="flex justify-center items-center h-64">Loading...</div>;
  }

  // Format category name for display
  const formatCategoryName = (category: string) => {
    const categoryDisplayNames: Record<string, string> = {
      "knowledge": "Knowledge",
      "morality": "Morality",
      "politics": "Politics & Society",
      "existential": "Existential Views"
    };
    
    return categoryDisplayNames[category] || category;
  };

  // Get category description
  const getCategoryDescription = (category: string) => {
    const descriptions: Record<string, string> = {
      "knowledge": "How we understand and acquire knowledge",
      "morality": "How we determine right from wrong",
      "politics": "How society should be organized",
      "existential": "Questions about meaning, existence, and purpose"
    };
    
    return descriptions[category] || "";
  };

  return (
    <div className="w-full max-w-4xl">
      <div className="mb-4 flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-heading font-bold text-neutral-800">
            {formatCategoryName(currentCategory.category)}
          </h2>
          <p className="text-neutral-600">
            {getCategoryDescription(currentCategory.category)}
          </p>
        </div>
        <Button 
          variant="ghost" 
          className="text-blue-600 hover:bg-blue-50 flex items-center text-sm font-medium"
          onClick={() => setInfoDialogOpen(true)}
        >
          <InfoIcon className="h-4 w-4 mr-1" />
          <span>What is this category about?</span>
        </Button>
      </div>

      {/* Progress bar */}
      <div className="w-full mb-8">
        <Progress value={progress} className="h-2.5" />
      </div>

      {/* Category info dialog */}
      <Dialog open={infoDialogOpen} onOpenChange={setInfoDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{formatCategoryName(currentCategory.category)}</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-muted-foreground mt-2">
            {currentCategory.category === "knowledge" && (
              <div>
                <div className="mb-2">This category explores how we acquire knowledge and what counts as truth.</div>
                <div className="mb-2">Key concepts include:</div>
                <ul className="list-disc pl-5 mb-4">
                  <li><strong>Rationalism:</strong> The view that reason is the primary source of knowledge</li>
                  <li><strong>Empiricism:</strong> The view that experience and observation are the primary sources of knowledge</li>
                  <li><strong>Skepticism:</strong> The view that questions our ability to know anything with certainty</li>
                </ul>
              </div>
            )}
            {currentCategory.category === "morality" && (
              <div>
                <div className="mb-2">This category explores how we determine right from wrong and the nature of ethical decisions.</div>
                <div className="mb-2">Key concepts include:</div>
                <ul className="list-disc pl-5 mb-4">
                  <li><strong>Consequentialism:</strong> The view that the outcomes of actions determine their moral value</li>
                  <li><strong>Deontology:</strong> The view that actions should follow moral rules regardless of consequences</li>
                  <li><strong>Virtue Ethics:</strong> The view that developing good character traits is central to ethics</li>
                </ul>
              </div>
            )}
            {currentCategory.category === "politics" && (
              <div>
                <div className="mb-2">This category explores how society should be organized and the role of government.</div>
                <div className="mb-2">Key concepts include:</div>
                <ul className="list-disc pl-5 mb-4">
                  <li><strong>Liberalism:</strong> Emphasizes individual liberty and rights</li>
                  <li><strong>Communitarianism:</strong> Emphasizes the importance of community and shared values</li>
                  <li><strong>Social Contract Theory:</strong> Views political legitimacy as deriving from agreement among people</li>
                </ul>
              </div>
            )}
            {currentCategory.category === "existential" && (
              <div>
                <div className="mb-2">This category explores questions about meaning, purpose, and the human condition.</div>
                <div className="mb-2">Key concepts include:</div>
                <ul className="list-disc pl-5 mb-4">
                  <li><strong>Existentialism:</strong> Emphasizes individual existence, freedom, and choice</li>
                  <li><strong>Nihilism:</strong> The view that life has no inherent meaning or value</li>
                  <li><strong>Religious perspectives:</strong> Views on meaning derived from religious or spiritual frameworks</li>
                </ul>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Statements */}
      {currentCategory.statements.map((statement: Statement) => (
        <StatementCard
          key={statement.id}
          statement={statement}
          response={responses[statement.id] || 0}
          onChange={(value) => handleResponseChange(statement.id, value)}
        />
      ))}

      <div className="flex justify-between mt-8">
        <Button
          variant="outline"
          onClick={handlePrevious}
          disabled={currentCategoryIndex === 0}
          className="border-gray-300 text-gray-800 hover:bg-gray-100 font-medium flex items-center"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Previous
        </Button>
        <div className="flex space-x-3">
          <Button
            variant="outline"
            className="border-blue-400 text-blue-600 hover:bg-blue-50 font-medium"
            onClick={saveAndExit}
            disabled={isSaving || saveResponseMutation.isPending}
          >
            <Save className="h-4 w-4 mr-2" />
            Save & Exit
          </Button>
          <Button
            onClick={handleNext}
            className="bg-primary hover:bg-primary/90 text-white font-medium flex items-center"
          >
            {currentCategoryIndex < statementsByCategory.length - 1 ? (
              <>
                Next
                <ArrowRight className="h-4 w-4 ml-2" />
              </>
            ) : (
              "See Results"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
