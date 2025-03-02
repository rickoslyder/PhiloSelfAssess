import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocalStorage } from './useLocalStorage';
import { apiRequest } from '@/lib/queryClient';

interface StatementResponse {
  statementId: number;
  response: number;
}

export function usePhilosophyAssessment(sessionId: string | null) {
  const [responses, setResponses] = useLocalStorage<Record<number, number>>(
    `responses-${sessionId}`,
    {}
  );
  
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch session data
  const { data: sessionData } = useQuery({
    queryKey: [`/api/sessions/${sessionId}`],
    enabled: !!sessionId,
  });

  // Fetch statements for the selected categories and difficulty
  const { data: statements } = useQuery({
    queryKey: [`/api/statements?difficulty=${sessionData?.difficulty}&categories=${sessionData?.categories.join(',')}`],
    enabled: !!sessionData,
  });

  // Group statements by category
  const statementsByCategory = statements
    ? sessionData?.categories.map(category => ({
        category,
        statements: statements.filter((s: any) => s.category === category)
      }))
    : [];

  // Current category statements
  const currentCategoryStatements = 
    statementsByCategory[currentCategoryIndex]?.statements || [];

  // Handle answering a statement
  const answerStatement = (statementId: number, value: number) => {
    setResponses(prev => ({
      ...prev,
      [statementId]: value
    }));
  };

  // Calculate completion percentage
  const calculateProgress = () => {
    if (!statements || statements.length === 0) return 0;
    const answered = Object.keys(responses).length;
    return Math.floor((answered / statements.length) * 100);
  };

  // Navigate to next category
  const nextCategory = () => {
    if (currentCategoryIndex < statementsByCategory.length - 1) {
      setCurrentCategoryIndex(prev => prev + 1);
    }
  };

  // Navigate to previous category
  const previousCategory = () => {
    if (currentCategoryIndex > 0) {
      setCurrentCategoryIndex(prev => prev - 1);
    }
  };

  // Save responses to the server
  const saveResponses = async () => {
    if (!sessionId || Object.keys(responses).length === 0) return;
    
    setIsSubmitting(true);
    
    try {
      const responseData = Object.entries(responses).map(([statementId, response]) => ({
        statement_id: parseInt(statementId),
        response,
        session_id: sessionId
      }));
      
      await apiRequest("POST", "/api/responses", { responses: responseData });
      return true;
    } catch (error) {
      console.error("Error saving responses:", error);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit the assessment and get results
  const submitAssessment = async (): Promise<string | null> => {
    if (!sessionId) return null;
    
    const saved = await saveResponses();
    if (!saved) return null;
    
    return sessionId;
  };

  return {
    sessionData,
    statements,
    currentCategoryIndex,
    statementsByCategory,
    currentCategoryStatements,
    responses,
    progress: calculateProgress(),
    isSubmitting,
    answerStatement,
    nextCategory,
    previousCategory,
    saveResponses,
    submitAssessment
  };
}
