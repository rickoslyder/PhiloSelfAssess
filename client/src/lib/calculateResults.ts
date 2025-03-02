interface Statement {
  id: number;
  category: string;
  statement: string;
  bucket_tags: string[];
  weight: number;
}

interface Response {
  statement_id: number;
  response: number; // 1-5 scale
}

interface PhilosophicalBucket {
  name: string;
  description: string;
}

interface ResultsData {
  scores: Record<string, number>;
  summary?: string;
  contradictions?: string[];
}

/**
 * Calculates a philosophical profile based on statement responses
 */
export function calculateResults(
  statements: Statement[],
  responses: Response[],
  buckets: PhilosophicalBucket[]
): ResultsData {
  // Create a map of statement IDs to bucket tags and weights
  const statementMap = new Map<number, { bucketTags: string[], weight: number }>();
  statements.forEach(statement => {
    statementMap.set(statement.id, {
      bucketTags: statement.bucket_tags,
      weight: statement.weight
    });
  });

  // Initialize bucket scores
  const bucketScores: Record<string, { score: number, maxPossible: number }> = {};
  
  // Process each response
  responses.forEach(response => {
    const statementInfo = statementMap.get(response.statement_id);
    if (!statementInfo) return;
    
    const { bucketTags, weight } = statementInfo;
    
    // Calculate score contribution based on response (1-5) scaled to 0-1
    const contributionPerBucket = (response.response / 5) * weight;
    
    // Add to each bucket's score
    bucketTags.forEach(bucket => {
      if (!bucketScores[bucket]) {
        bucketScores[bucket] = { score: 0, maxPossible: 0 };
      }
      
      bucketScores[bucket].score += contributionPerBucket;
      bucketScores[bucket].maxPossible += weight;
    });
  });
  
  // Normalize scores to a 0-100 scale
  const normalizedScores: Record<string, number> = {};
  Object.entries(bucketScores).forEach(([bucket, { score, maxPossible }]) => {
    if (maxPossible > 0) {
      normalizedScores[bucket] = Math.round((score / maxPossible) * 100);
    } else {
      normalizedScores[bucket] = 0;
    }
  });
  
  // Check for contradictions (high scores in opposing views)
  const contradictions: string[] = [];
  
  // Known philosophical contradictions
  const opposingViews = [
    ["Rationalism", "Empiricism"],
    ["Utilitarianism", "Deontology"],
    ["Liberalism", "Authoritarianism"],
    ["Theism", "Atheism"],
    ["Determinism", "Free Will"],
  ];
  
  opposingViews.forEach(([view1, view2]) => {
    const score1 = normalizedScores[view1] || 0;
    const score2 = normalizedScores[view2] || 0;
    
    // If both scores are high (>70), flag as contradiction
    if (score1 > 70 && score2 > 70) {
      contradictions.push(`You scored highly on both ${view1} and ${view2}, which are often seen as contrasting positions.`);
    }
  });
  
  // Generate summary (simple template-based)
  let summary = "";
  
  // Get top buckets
  const topBuckets = Object.entries(normalizedScores)
    .sort(([, scoreA], [, scoreB]) => scoreB - scoreA)
    .slice(0, 3);
  
  if (topBuckets.length > 0) {
    const [topBucket, topScore] = topBuckets[0];
    const bucketInfo = buckets.find(b => b.name === topBucket);
    
    if (topScore > 80) {
      summary += `<p>You strongly align with <strong class="text-primary">${topBucket}</strong>`;
    } else if (topScore > 50) {
      summary += `<p>You moderately align with <strong class="text-primary">${topBucket}</strong>`;
    } else {
      summary += `<p>You show some affinity for <strong class="text-primary">${topBucket}</strong>, though it's not your dominant perspective`;
    }
    
    if (topBuckets.length > 1) {
      const [secondBucket, secondScore] = topBuckets[1];
      
      if (secondScore > 70) {
        summary += ` and <strong class="text-primary">${secondBucket}</strong>`;
      }
    }
    
    summary += `, suggesting ${bucketInfo?.description.split('.')[0].toLowerCase() || 'a particular philosophical outlook'}.</p>`;
    
    if (topBuckets.length > 2) {
      const [thirdBucket, thirdScore] = topBuckets[2];
      
      if (thirdScore > 40) {
        summary += `<p>Your ${thirdScore > 70 ? 'strong' : thirdScore > 50 ? 'moderate' : 'slight'} alignment with <strong class="text-secondary">${thirdBucket}</strong> indicates additional nuance in your philosophical outlook.</p>`;
      }
    }
    
    // Add contradiction note if applicable
    if (contradictions.length > 0) {
      summary += `<p>Interestingly, ${contradictions[0].toLowerCase()} This might suggest a nuanced or paradoxical worldview that bridges seemingly opposing perspectives.</p>`;
    }
  }
  
  return {
    scores: normalizedScores,
    summary,
    contradictions
  };
}
