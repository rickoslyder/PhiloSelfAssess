import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { HelpCircle } from "lucide-react";

interface StatementProps {
  statement: {
    id: number;
    statement: string;
    bucket_tags: string[];
  };
  response: number;
  onChange: (value: number) => void;
}

const likertOptions = [
  { value: 1, emoji: "😕", label: "Strongly Disagree" },
  { value: 2, emoji: "🙁", label: "Disagree" },
  { value: 3, emoji: "😐", label: "Neutral" },
  { value: 4, emoji: "🙂", label: "Agree" },
  { value: 5, emoji: "😄", label: "Strongly Agree" },
];

// Map statement to tooltip explanation
const getTooltipContent = (statement: string, bucketTags: string[]) => {
  // Knowledge-related tooltips
  if (bucketTags.includes("Rationalism") || bucketTags.includes("Empiricism")) {
    return (
      <>
        <strong>Rationalism vs. Empiricism:</strong> This explores whether you think knowledge comes primarily from reason (rationalism) or from sensory experience (empiricism).
      </>
    );
  }
  
  // Morality-related tooltips
  if (bucketTags.includes("Utilitarianism") || bucketTags.includes("Deontology") || bucketTags.includes("Virtue Ethics")) {
    return (
      <>
        <strong>Consequentialism vs. Deontology:</strong> This contrasts whether the results of an action (consequentialism) or following moral rules (deontology) should determine what is right.
      </>
    );
  }
  
  // Politics-related tooltips
  if (bucketTags.includes("Liberalism") || bucketTags.includes("Communitarianism")) {
    return (
      <>
        <strong>Individual vs. Community:</strong> This explores whether individual rights or community values should take precedence in political decisions.
      </>
    );
  }
  
  // Existential-related tooltips
  if (bucketTags.includes("Existentialism") || bucketTags.includes("Nihilism")) {
    return (
      <>
        <strong>Meaning and Purpose:</strong> This explores questions about whether life has inherent meaning or if we must create our own meaning.
      </>
    );
  }
  
  // Default tooltip for any statement
  return (
    <>
      <strong>Philosophical Concept:</strong> This statement explores your views on an important philosophical concept.
    </>
  );
};

export default function StatementCard({ statement, response, onChange }: StatementProps) {
  return (
    <Card className="mb-6 shadow-sm">
      <CardContent className="p-6">
        <div className="mb-4">
          <p className="text-lg font-medium">
            {statement.statement}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex ml-1 cursor-help">
                    <HelpCircle className="h-4 w-4 text-neutral-400" />
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  {getTooltipContent(statement.statement, statement.bucket_tags)}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </p>
        </div>
        <div className="flex flex-col sm:flex-row justify-between items-center bg-neutral-50 p-4 rounded-lg">
          <div className="text-sm text-neutral-500 mb-2 sm:mb-0">Your answer:</div>
          <div className="flex flex-wrap gap-2 justify-center sm:justify-end">
            {likertOptions.map((option) => (
              <label key={option.value} className="relative cursor-pointer group">
                <input
                  type="radio"
                  name={`statement-${statement.id}`}
                  value={option.value}
                  checked={response === option.value}
                  onChange={() => onChange(option.value)}
                  className="sr-only peer"
                />
                <div className="w-18 sm:w-20 p-2 text-center rounded-md peer-checked:bg-primary peer-checked:text-white bg-white border border-neutral-200 group-hover:border-primary-light transition-colors">
                  <div className="text-2xl sm:text-3xl mb-1">{option.emoji}</div>
                  <div className="text-xs font-medium break-words h-8 flex items-center justify-center">{option.label}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
