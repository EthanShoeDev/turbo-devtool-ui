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

type LlmPromptSectionProps = {
  packageName: string;
  scripts: Record<string, string>;
  localTurboConfig: TurboConfig | null;
  rootTurboConfig: TurboConfig | null;
  isWorkspaceRoot: boolean;
};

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
 * Generate the LLM prompt based on collected issues
 */
function generatePrompt(
  packageName: string,
  issues: Array<CollectedIssue>,
  localTurboConfig: TurboConfig | null,
  rootTurboConfig: TurboConfig | null,
  isWorkspaceRoot: boolean,
): string {
  const sections: Array<string> = [];

  // Context section
  sections.push('# Turborepo Configuration Review');
  sections.push('');
  sections.push('## Context');
  sections.push(`- Package: \`${packageName}\``);
  sections.push(`- Is workspace root: ${isWorkspaceRoot ? 'Yes' : 'No'}`);

  if (localTurboConfig) {
    const taskCount = Object.keys(localTurboConfig.tasks ?? {}).length;
    const hasExtends = localTurboConfig.extends?.includes('//') ?? false;
    sections.push(
      `- Local turbo config: ${taskCount} task(s), extends root: ${hasExtends ? 'Yes' : 'No'}`,
    );
  } else {
    sections.push('- Local turbo config: None');
  }

  if (rootTurboConfig && !isWorkspaceRoot) {
    const rootTaskCount = Object.keys(rootTurboConfig.tasks ?? {}).length;
    sections.push(`- Root turbo config: ${rootTaskCount} task(s)`);
  }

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

export function LlmPromptSection({
  packageName,
  scripts,
  localTurboConfig,
  rootTurboConfig,
  isWorkspaceRoot,
}: LlmPromptSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  // Collect all issues
  const issues = collectAllIssues(
    scripts,
    localTurboConfig,
    rootTurboConfig,
    isWorkspaceRoot,
  );

  // Generate the prompt
  const prompt = generatePrompt(
    packageName,
    issues,
    localTurboConfig,
    rootTurboConfig,
    isWorkspaceRoot,
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return (
    <Card className='border-purple-200 bg-purple-50 dark:border-purple-900 dark:bg-purple-950/30'>
      <CardHeader className='pb-3'>
        <div className='flex items-center justify-between'>
          <div className='flex items-center gap-2'>
            <Bot className='size-5 text-purple-600 dark:text-purple-400' />
            <CardTitle className='text-base'>AI Assistant Prompt</CardTitle>
          </div>
          <div className='flex items-center gap-2'>
            {/* Issue counts */}
            <div className='flex items-center gap-1.5 text-xs'>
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
                      Copy Prompt
                    </>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>
                  Copy prompt to clipboard for use with AI coding assistants
                </p>
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
        <CardDescription>
          Generate a prompt with detected issues and best practices for your AI
          coding assistant
        </CardDescription>
      </CardHeader>

      <CardContent className='pt-0'>
        {/* Expand/collapse toggle */}
        <button
          className='flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-purple-100 dark:hover:bg-purple-900/30'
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
          <div className='mt-2 max-h-96 overflow-auto rounded-md border border-border bg-slate-50 p-4 dark:bg-slate-900'>
            <pre className='whitespace-pre-wrap font-mono text-xs'>
              {prompt}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
