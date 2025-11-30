import { Bot, Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { CollectedIssue, TurboConfig } from '@/lib/task-matching';
import { collectAllIssues } from '@/lib/task-matching';

type PackageIssues = {
  packageName: string;
  isWorkspaceRoot: boolean;
  issues: Array<CollectedIssue>;
};

// New props for integration with GlobalProblemsPanel
type LlmPromptSectionNewProps = {
  allPackageIssues: Array<PackageIssues>;
  currentPackageIssues: Array<CollectedIssue>;
  selectedPackageName: string;
};

// Legacy props for standalone usage
type LlmPromptSectionLegacyProps = {
  packageName: string;
  scripts: Record<string, string>;
  localTurboConfig: TurboConfig | null;
  rootTurboConfig: TurboConfig | null;
  isWorkspaceRoot: boolean;
};

type LlmPromptSectionProps =
  | LlmPromptSectionNewProps
  | LlmPromptSectionLegacyProps;

function isNewProps(
  props: LlmPromptSectionProps,
): props is LlmPromptSectionNewProps {
  return 'allPackageIssues' in props;
}

/**
 * Best practices tips to include in the LLM prompt
 */
const BEST_PRACTICES = `
## Turborepo Best Practices

### Package.json Scripts
- Use targeted, unique script names (e.g., "lint:biome", "lint:jscpd" instead of just "lint")
- Avoid using "&&" to chain commands - this prevents turbo from controlling concurrency
- Split chained commands into separate scripts and use turbo's "with" or "dependsOn" config

### Turbo Configuration
- Package turbo.json files MUST include "extends": ["//"] to inherit from root config
- Use transient tasks (tasks with "with" config) to compose multiple scripts
- Define sensible defaults for cache, inputs, and outputs in root turbo.json
- Use "^" prefix in dependsOn to reference tasks in dependencies (e.g., "^build")

### Task Organization
- Root turbo.json should define preset configurations inherited by all packages
- Only create package-level turbo.json when you need to override or extend root config
- Use //#taskname prefix for workspace root-only tasks
`.trim();

/**
 * Generate the LLM prompt for a single package
 */
function generateSinglePackagePrompt(
  packageName: string,
  issues: Array<CollectedIssue>,
): string {
  const sections: Array<string> = [];

  // Context section
  sections.push('# Turborepo Configuration Review');
  sections.push('');
  sections.push('## Context');
  sections.push(`- Package: \`${packageName}\``);
  sections.push('');

  // Issues section
  if (issues.length > 0) {
    sections.push('## Detected Issues');
    sections.push('');

    const errors = issues.filter((i) => i.severity === 'error');
    const warnings = issues.filter((i) => i.severity === 'warning');
    const infos = issues.filter((i) => i.severity === 'info');

    if (errors.length > 0) {
      sections.push('### Errors (must fix)');
      for (const issue of errors) {
        sections.push(`- ${issue.message}`);
        if (issue.context) {
          sections.push(`  - ${issue.context}`);
        }
      }
      sections.push('');
    }

    if (warnings.length > 0) {
      sections.push('### Warnings (should fix)');
      for (const issue of warnings) {
        sections.push(`- ${issue.message}`);
        if (issue.context) {
          sections.push(`  - ${issue.context}`);
        }
      }
      sections.push('');
    }

    if (infos.length > 0) {
      sections.push('### Suggestions');
      for (const issue of infos) {
        sections.push(`- ${issue.message}`);
        if (issue.context) {
          sections.push(`  - ${issue.context}`);
        }
      }
      sections.push('');
    }
  } else {
    sections.push('## Detected Issues');
    sections.push('');
    sections.push('No issues detected! Configuration looks good.');
    sections.push('');
  }

  // Best practices
  sections.push(BEST_PRACTICES);
  sections.push('');

  // Task
  if (issues.length > 0) {
    sections.push('## Task');
    sections.push('');
    sections.push(
      'Please review the detected issues above and fix them following turborepo best practices.',
    );
    sections.push(
      'Make minimal changes necessary to resolve each issue while maintaining the existing functionality.',
    );
  }

  return sections.join('\n');
}

/**
 * Generate the LLM prompt for all packages
 */
function generateAllPackagesPrompt(
  allPackageIssues: Array<PackageIssues>,
): string {
  const sections: Array<string> = [];

  // Context section
  sections.push('# Turborepo Workspace Configuration Review');
  sections.push('');
  sections.push('## Summary');

  const totalErrors = allPackageIssues.reduce(
    (acc, pkg) => acc + pkg.issues.filter((i) => i.severity === 'error').length,
    0,
  );
  const totalWarnings = allPackageIssues.reduce(
    (acc, pkg) =>
      acc + pkg.issues.filter((i) => i.severity === 'warning').length,
    0,
  );
  const packagesWithIssues = allPackageIssues.filter(
    (p) => p.issues.length > 0,
  );

  sections.push(`- Total packages: ${allPackageIssues.length}`);
  sections.push(`- Packages with issues: ${packagesWithIssues.length}`);
  sections.push(`- Total errors: ${totalErrors}`);
  sections.push(`- Total warnings: ${totalWarnings}`);
  sections.push('');

  // Issues by package
  if (packagesWithIssues.length > 0) {
    sections.push('## Issues by Package');
    sections.push('');

    for (const pkg of packagesWithIssues) {
      sections.push(
        `### ${pkg.packageName}${pkg.isWorkspaceRoot ? ' (root)' : ''}`,
      );
      sections.push('');

      const errors = pkg.issues.filter((i) => i.severity === 'error');
      const warnings = pkg.issues.filter((i) => i.severity === 'warning');
      const infos = pkg.issues.filter((i) => i.severity === 'info');

      if (errors.length > 0) {
        sections.push('**Errors:**');
        for (const issue of errors) {
          sections.push(`- ${issue.message}`);
        }
      }

      if (warnings.length > 0) {
        sections.push('**Warnings:**');
        for (const issue of warnings) {
          sections.push(`- ${issue.message}`);
        }
      }

      if (infos.length > 0) {
        sections.push('**Suggestions:**');
        for (const issue of infos) {
          sections.push(`- ${issue.message}`);
        }
      }

      sections.push('');
    }
  } else {
    sections.push('## Issues by Package');
    sections.push('');
    sections.push('No issues detected across the workspace!');
    sections.push('');
  }

  // Best practices
  sections.push(BEST_PRACTICES);
  sections.push('');

  // Task
  if (packagesWithIssues.length > 0) {
    sections.push('## Task');
    sections.push('');
    sections.push(
      'Please review all detected issues across the workspace and fix them following turborepo best practices.',
    );
    sections.push(
      'Prioritize errors over warnings, and make minimal changes necessary to resolve each issue.',
    );
  }

  return sections.join('\n');
}

export function LlmPromptSection(props: LlmPromptSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [promptScope, setPromptScope] = useState<'current' | 'all'>('current');

  // Determine which set of issues to use
  let issues: Array<CollectedIssue>;
  let allPackageIssues: Array<PackageIssues> | null = null;
  let packageName: string;

  if (isNewProps(props)) {
    issues = props.currentPackageIssues;
    allPackageIssues = props.allPackageIssues;
    packageName = props.selectedPackageName;
  } else {
    issues = collectAllIssues(
      props.scripts,
      props.localTurboConfig,
      props.rootTurboConfig,
      props.isWorkspaceRoot,
    );
    packageName = props.packageName;
  }

  // Generate the prompt based on scope
  const prompt =
    promptScope === 'all' && allPackageIssues
      ? generateAllPackagesPrompt(allPackageIssues)
      : generateSinglePackagePrompt(packageName, issues);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  // Calculate global totals
  const globalErrorCount =
    allPackageIssues?.reduce(
      (acc, pkg) =>
        acc + pkg.issues.filter((i) => i.severity === 'error').length,
      0,
    ) ?? 0;
  const globalWarningCount =
    allPackageIssues?.reduce(
      (acc, pkg) =>
        acc + pkg.issues.filter((i) => i.severity === 'warning').length,
      0,
    ) ?? 0;

  return (
    <div className='space-y-4'>
      {/* Scope selector (only shown when allPackageIssues is available) */}
      {allPackageIssues && (
        <div className='flex items-center gap-2'>
          <span className='text-muted-foreground text-sm'>Prompt scope:</span>
          <div className='flex rounded-md border border-border'>
            <button
              className={`px-3 py-1 text-sm transition-colors ${
                promptScope === 'current'
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted'
              }`}
              onClick={() => setPromptScope('current')}
              type='button'
            >
              Current ({errorCount + warningCount})
            </button>
            <button
              className={`border-border border-l px-3 py-1 text-sm transition-colors ${
                promptScope === 'all'
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted'
              }`}
              onClick={() => setPromptScope('all')}
              type='button'
            >
              All packages ({globalErrorCount + globalWarningCount})
            </button>
          </div>
        </div>
      )}

      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          <Bot className='size-5 text-purple-600 dark:text-purple-400' />
          <span className='font-medium text-sm'>
            {promptScope === 'all'
              ? 'Workspace-wide'
              : packageName || 'Package'}{' '}
            Prompt
          </span>
        </div>
        <div className='flex items-center gap-2'>
          {/* Issue counts */}
          <div className='flex items-center gap-1.5 text-xs'>
            {promptScope === 'current' ? (
              <>
                {errorCount > 0 && (
                  <span className='rounded bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-900 dark:text-red-200'>
                    {errorCount} error{errorCount !== 1 ? 's' : ''}
                  </span>
                )}
                {warningCount > 0 && (
                  <span className='rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-900 dark:text-amber-200'>
                    {warningCount} warning{warningCount !== 1 ? 's' : ''}
                  </span>
                )}
                {infoCount > 0 && (
                  <span className='rounded bg-blue-100 px-1.5 py-0.5 text-blue-800 dark:bg-blue-900 dark:text-blue-200'>
                    {infoCount} suggestion{infoCount !== 1 ? 's' : ''}
                  </span>
                )}
                {issues.length === 0 && (
                  <span className='rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'>
                    No issues
                  </span>
                )}
              </>
            ) : (
              <>
                {globalErrorCount > 0 && (
                  <span className='rounded bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-900 dark:text-red-200'>
                    {globalErrorCount} error{globalErrorCount !== 1 ? 's' : ''}
                  </span>
                )}
                {globalWarningCount > 0 && (
                  <span className='rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-900 dark:text-amber-200'>
                    {globalWarningCount} warning
                    {globalWarningCount !== 1 ? 's' : ''}
                  </span>
                )}
              </>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                className='shrink-0'
                onClick={handleCopy}
                size='sm'
                variant='secondary'
              >
                {copied ? (
                  <>
                    <Check className='mr-1.5 size-4' />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className='mr-1.5 size-4' />
                    Copy
                  </>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Copy prompt to clipboard for use with AI coding assistants</p>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Expand/collapse toggle */}
      <button
        className='flex w-full items-center gap-2 rounded-md border border-border p-2 text-left text-sm hover:bg-muted'
        onClick={() => setIsExpanded(!isExpanded)}
        type='button'
      >
        {isExpanded ? (
          <ChevronDown className='size-4 text-muted-foreground' />
        ) : (
          <ChevronRight className='size-4 text-muted-foreground' />
        )}
        <span className='text-muted-foreground'>
          {isExpanded ? 'Hide' : 'Show'} prompt preview
        </span>
      </button>

      {isExpanded && (
        <div className='max-h-96 overflow-auto rounded-md border border-border bg-slate-50 p-4 dark:bg-slate-900'>
          <pre className='whitespace-pre-wrap font-mono text-xs'>{prompt}</pre>
        </div>
      )}
    </div>
  );
}

// Legacy component for backwards compatibility - renders as a Card
export function LlmPromptCard(props: LlmPromptSectionLegacyProps) {
  return (
    <Card className='border-purple-200 bg-purple-50 dark:border-purple-900 dark:bg-purple-950/30'>
      <CardHeader className='pb-3'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <Bot className='size-5 text-purple-600 dark:text-purple-400' />
          AI Assistant Prompt
        </CardTitle>
        <CardDescription>
          Generate a prompt with detected issues and best practices for your AI
          coding assistant
        </CardDescription>
      </CardHeader>
      <CardContent className='pt-0'>
        <LlmPromptSection {...props} />
      </CardContent>
    </Card>
  );
}
