import {
  AlertCircle,
  AlertTriangle,
  Bot,
  ChevronRight,
  Info,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { LlmPromptSection } from '@/components/llm-prompt-section';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CollectedIssue, TurboConfig } from '@/lib/task-matching';
import { collectAllIssues } from '@/lib/task-matching';
import { cn } from '@/lib/utils';

type PackageIssues = {
  packageName: string;
  isWorkspaceRoot: boolean;
  issues: Array<CollectedIssue>;
};

type GlobalProblemsPanelProps = {
  allPackageDetails: Array<{
    packageJson: {
      name: string;
      scripts?: Record<string, string>;
    };
    turboConfig: TurboConfig | null;
    isWorkspaceRoot: boolean;
  }>;
  rootTurboConfig: TurboConfig | null;
  selectedPackageName: string;
  onSelectPackage: (packageName: string) => void;
};

export function GlobalProblemsPanel({
  allPackageDetails,
  rootTurboConfig,
  selectedPackageName,
  onSelectPackage,
}: GlobalProblemsPanelProps) {
  const [activeTab, setActiveTab] = useState<string>('all');

  // Compute issues for all packages
  const allPackageIssues: Array<PackageIssues> = useMemo(
    () =>
      allPackageDetails.map((details) => {
        const issues = collectAllIssues(
          (details.packageJson.scripts as Record<string, string>) ?? {},
          details.turboConfig,
          rootTurboConfig,
          details.isWorkspaceRoot,
        );

        return {
          packageName: details.packageJson.name,
          isWorkspaceRoot: details.isWorkspaceRoot,
          issues,
        };
      }),
    [allPackageDetails, rootTurboConfig],
  );

  // Filter packages with issues
  const packagesWithIssues = allPackageIssues.filter(
    (pkg) => pkg.issues.length > 0,
  );

  // Get issues for current package
  const currentPackageIssues = allPackageIssues.find(
    (pkg) => pkg.packageName === selectedPackageName,
  );

  // Calculate totals
  const totalErrors = allPackageIssues.reduce(
    (acc, pkg) => acc + pkg.issues.filter((i) => i.severity === 'error').length,
    0,
  );
  const totalWarnings = allPackageIssues.reduce(
    (acc, pkg) =>
      acc + pkg.issues.filter((i) => i.severity === 'warning').length,
    0,
  );
  const currentErrors =
    currentPackageIssues?.issues.filter((i) => i.severity === 'error').length ??
    0;
  const currentWarnings =
    currentPackageIssues?.issues.filter((i) => i.severity === 'warning')
      .length ?? 0;

  return (
    <Card className='border-border bg-card'>
      <CardHeader className='pb-2'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <AlertCircle className='size-4 text-muted-foreground' />
          Problems
        </CardTitle>
      </CardHeader>
      <CardContent className='p-0'>
        <Tabs onValueChange={setActiveTab} value={activeTab}>
          <div className='border-border border-b px-4'>
            <TabsList className='h-10 bg-transparent p-0'>
              <TabsTrigger
                className='relative rounded-none border-transparent border-b-2 px-3 py-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none'
                value='all'
              >
                All Issues
                {(totalErrors > 0 || totalWarnings > 0) && (
                  <span className='ml-2 flex items-center gap-1'>
                    {totalErrors > 0 && (
                      <Badge className='h-5 px-1.5' variant='destructive'>
                        {totalErrors}
                      </Badge>
                    )}
                    {totalWarnings > 0 && (
                      <Badge className='h-5 bg-amber-500 px-1.5 hover:bg-amber-600'>
                        {totalWarnings}
                      </Badge>
                    )}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                className='relative rounded-none border-transparent border-b-2 px-3 py-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none'
                value='current'
              >
                Current Package
                {(currentErrors > 0 || currentWarnings > 0) && (
                  <span className='ml-2 flex items-center gap-1'>
                    {currentErrors > 0 && (
                      <Badge className='h-5 px-1.5' variant='destructive'>
                        {currentErrors}
                      </Badge>
                    )}
                    {currentWarnings > 0 && (
                      <Badge className='h-5 bg-amber-500 px-1.5 hover:bg-amber-600'>
                        {currentWarnings}
                      </Badge>
                    )}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                className='relative rounded-none border-transparent border-b-2 px-3 py-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none'
                value='ai'
              >
                <Bot className='mr-1.5 size-4' />
                AI Assistant
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent className='m-0' value='all'>
            <div className='max-h-80 overflow-y-auto p-4'>
              {packagesWithIssues.length === 0 ? (
                <div className='py-8 text-center text-muted-foreground'>
                  <AlertCircle className='mx-auto mb-2 size-8 opacity-30' />
                  <p>No issues detected across all packages</p>
                </div>
              ) : (
                <div className='space-y-4'>
                  {packagesWithIssues.map((pkg) => (
                    <div key={pkg.packageName}>
                      <button
                        className='mb-2 flex w-full items-center gap-2 text-left font-medium text-sm hover:text-primary'
                        onClick={() => {
                          onSelectPackage(pkg.packageName);
                          setActiveTab('current');
                        }}
                        type='button'
                      >
                        <ChevronRight className='size-4' />
                        {pkg.packageName}
                        {pkg.isWorkspaceRoot && (
                          <Badge className='text-xs' variant='secondary'>
                            root
                          </Badge>
                        )}
                      </button>
                      <div className='ml-6 space-y-1'>
                        {pkg.issues.map((issue, idx) => (
                          <IssueRow
                            issue={issue}
                            key={`${issue.type}-${idx}`}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent className='m-0' value='current'>
            <div className='max-h-80 overflow-y-auto p-4'>
              {!currentPackageIssues ||
              currentPackageIssues.issues.length === 0 ? (
                <div className='py-8 text-center text-muted-foreground'>
                  <AlertCircle className='mx-auto mb-2 size-8 opacity-30' />
                  <p>
                    No issues in {selectedPackageName || 'selected package'}
                  </p>
                </div>
              ) : (
                <div className='space-y-2'>
                  {currentPackageIssues.issues.map((issue, idx) => (
                    <IssueRow issue={issue} key={`${issue.type}-${idx}`} />
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent className='m-0' value='ai'>
            <div className='p-4'>
              <LlmPromptSection
                allPackageIssues={allPackageIssues}
                currentPackageIssues={currentPackageIssues?.issues ?? []}
                selectedPackageName={selectedPackageName}
              />
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function IssueRow({ issue }: { issue: CollectedIssue }) {
  const severityStyles = {
    error: 'text-red-600 dark:text-red-400',
    warning: 'text-amber-600 dark:text-amber-400',
    info: 'text-blue-600 dark:text-blue-400',
  };

  const SeverityIcon = {
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
  }[issue.severity];

  return (
    <div className='flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2'>
      <SeverityIcon
        className={cn('mt-0.5 size-4 shrink-0', severityStyles[issue.severity])}
      />
      <div className='min-w-0 flex-1'>
        <p className='text-sm'>{issue.message}</p>
        {issue.context && (
          <p className='mt-1 truncate text-muted-foreground text-xs'>
            {issue.context}
          </p>
        )}
      </div>
    </div>
  );
}
