import { useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { 
  Chart as ChartJS, 
  RadialLinearScale, 
  PointElement, 
  LineElement, 
  Filler, 
  Tooltip, 
  Legend,
  RadarController 
} from 'chart.js';
import { RefreshCcw, BookOpen, Share } from "lucide-react";

// Register ChartJS components
ChartJS.register(
  RadarController, 
  RadialLinearScale, 
  PointElement, 
  LineElement, 
  Filler, 
  Tooltip, 
  Legend
);

interface Philosopher {
  name: string;
}

export default function Results() {
  const { sessionId } = useParams();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstance = useRef<ChartJS | null>(null);

  // Define types for API responses
  interface ResultsData {
    scores: Record<string, number>;
    sessionId: string;
    summary?: string;
  }
  
  interface BucketData {
    id: number;
    name: string;
    description: string;
    resources: { title: string, url: string }[];
  }

  // Fetch results
  const { data: results, isLoading } = useQuery<ResultsData>({
    queryKey: [`/api/results/${sessionId}`],
    enabled: !!sessionId,
  });

  // Fetch buckets data (for descriptions and resources)
  const { data: buckets } = useQuery<BucketData[]>({
    queryKey: [`/api/buckets`],
    enabled: !!results,
  });

  // Create chart when data is available
  useEffect(() => {
    if (!chartRef.current || !results || !results.scores || chartInstance.current) return;
    
    const ctx = chartRef.current.getContext('2d');
    if (!ctx) return;

    // Sort buckets by score (descending)
    const sortedBuckets = Object.entries(results.scores)
      .sort(([, a], [, b]) => (b as number) - (a as number))
      .slice(0, 7); // Limit to top 7 buckets
    
    const labels = sortedBuckets.map(([name]) => name);
    const data = sortedBuckets.map(([, score]) => score);
    
    chartInstance.current = new ChartJS(ctx, {
      type: 'radar',
      data: {
        labels,
        datasets: [{
          label: 'Your Philosophical Profile',
          data,
          backgroundColor: 'rgba(74, 111, 165, 0.2)',
          borderColor: 'rgba(74, 111, 165, 1)',
          borderWidth: 2,
          pointBackgroundColor: 'rgba(74, 111, 165, 1)',
          pointBorderColor: '#fff',
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: 'rgba(74, 111, 165, 1)'
        }]
      },
      options: {
        plugins: {
          legend: {
            display: false
          }
        },
        scales: {
          r: {
            angleLines: {
              display: true
            },
            suggestedMin: 0,
            suggestedMax: 100,
            ticks: {
              stepSize: 20
            }
          }
        },
        maintainAspectRatio: false
      }
    });

    return () => {
      if (chartInstance.current) {
        chartInstance.current.destroy();
        chartInstance.current = null;
      }
    };
  }, [results]);

  // Prepare buckets data for display
  const getBucketInfo = (bucketName: string) => {
    if (!buckets) return null;
    return buckets.find((b: any) => b.name === bucketName);
  };

  // Get top 3 philosophical buckets
  const getTopBuckets = () => {
    if (!results || !results.scores) return [];
    
    return Object.entries(results.scores)
      .sort(([, a], [, b]) => (b as number) - (a as number))
      .slice(0, 3)
      .map(([name, score]) => ({
        name,
        score: score as number,
        info: getBucketInfo(name)
      }));
  };

  const topBuckets = getTopBuckets();
  
  // Loading state
  if (isLoading) {
    return <div className="flex justify-center items-center h-64">Loading your results...</div>;
  }

  // Error state
  if (!results) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold mb-4">Results not found</h2>
        <p className="mb-6">We couldn't find results for this session.</p>
        <Button onClick={() => navigate("/")}>Start a New Assessment</Button>
      </div>
    );
  }

  const handleDownloadReport = () => {
    toast({
      title: "Report download started",
      description: "Your philosophical profile report is being generated and will download shortly."
    });
    // This would be implemented with a backend PDF generation service
  };

  const handleShareResults = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({
      title: "Link copied to clipboard",
      description: "Share this link with others to show them your philosophical profile."
    });
  };

  return (
    <div className="w-full max-w-4xl">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-heading font-bold mb-2">Your Philosophical Profile</h2>
        <p className="text-neutral-600 max-w-2xl mx-auto">
          Here's an overview of your philosophical leanings based on your responses. 
          This is meant as a starting point for further exploration and reflection.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
        {/* Chart Card */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Your Results</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <canvas ref={chartRef}></canvas>
            </div>
          </CardContent>
        </Card>

        {/* Summary Card */}
        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose">
              {results.summary ? (
                <div dangerouslySetInnerHTML={{ __html: results.summary }} />
              ) : (
                <>
                  {topBuckets.length > 0 && (
                    <>
                      <p>
                        You strongly align with <strong className="text-primary">{topBuckets[0].name}</strong>
                        {topBuckets.length > 1 && <> and <strong className="text-primary">{topBuckets[1].name}</strong></>}, 
                        suggesting {topBuckets[0].score > 75 ? "a strong preference" : "a preference"} for
                        {topBuckets[0].info ? ` ${topBuckets[0].info.description.split('.')[0].toLowerCase()}.` : "."}
                      </p>
                      
                      {topBuckets.length > 2 && (
                        <p>
                          Your moderate alignment with <strong className="text-secondary">{topBuckets[2].name}</strong> indicates
                          {topBuckets[2].info ? ` ${topBuckets[2].info.description.split('.')[0].toLowerCase()}.` : "."}
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
            <div className="mt-6 border-t border-neutral-100 pt-4">
              <Button 
                className="w-full bg-primary hover:bg-primary/90 text-white font-medium" 
                onClick={handleDownloadReport}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                Download Full Report
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Breakdown */}
      <Card className="mb-10">
        <CardHeader>
          <CardTitle>Philosophical Buckets Explained</CardTitle>
        </CardHeader>
        <CardContent>
          {topBuckets.map((bucket, index) => (
            <div key={bucket.name} className={index < topBuckets.length - 1 ? "border-b border-neutral-100 pb-6 mb-6" : ""}>
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-heading font-bold text-lg">
                  {bucket.name} <span className="text-primary">({bucket.score}%)</span>
                </h4>
                <Button variant="link" className="text-primary hover:text-primary-dark text-sm font-medium">
                  Learn More
                </Button>
              </div>
              <p className="text-neutral-700">{bucket.info?.description || "Loading..."}</p>
              
              {bucket.info?.resources && bucket.info.resources.length > 0 && (
                <div className="mt-4 bg-neutral-50 p-4 rounded-lg">
                  <h5 className="font-medium mb-2">Notable {bucket.name}s:</h5>
                  <div className="flex flex-wrap gap-2">
                    {bucket.info.resources.slice(0, 3).map((resource: any) => (
                      <div key={resource.title} className="bg-white border border-neutral-200 py-1 px-3 rounded-full text-sm">
                        {resource.title}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row justify-center gap-4 mb-8">
        <Button 
          className="bg-primary hover:bg-primary/90 text-white font-medium"
          onClick={() => navigate("/")}
        >
          <RefreshCcw className="mr-2 h-4 w-4" />
          Retake Assessment
        </Button>
        <Button 
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium"
        >
          <BookOpen className="mr-2 h-4 w-4" />
          Explore Resources
        </Button>
        <Button 
          variant="outline"
          className="border-gray-300 text-gray-800 hover:bg-gray-100 font-medium"
          onClick={handleShareResults}
        >
          <Share className="mr-2 h-4 w-4" />
          Share Results
        </Button>
      </div>
    </div>
  );
}
