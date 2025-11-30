import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { ScriptTaskInfo, ScriptTaskStatus } from '@/lib/task-matching';
import {
  statusLabels,
  statusToBadgeVariant,
  warningDescriptions,
} from '@/lib/task-matching';
import { cn } from '@/lib/utils';

type ScriptTaskRowProps = {
  info: ScriptTaskInfo;
  onScriptNameChange?: (oldName: string, newName: string) => void;
  onScriptValueChange?: (name: string, value: string) => void;
  disabled?: boolean;
};

const statusBgColors: Record<ScriptTaskStatus, string> = {
  turboTask: 'bg-emerald-50 dark:bg-emerald-950/20',
  inherited: 'bg-blue-50 dark:bg-blue-950/20',
  override: 'bg-orange-50 dark:bg-orange-950/20',
  rootOnly: 'bg-yellow-50 dark:bg-yellow-950/20',
  noTask: 'bg-slate-50 dark:bg-slate-900/20',
};

const statusBorderColors: Record<ScriptTaskStatus, string> = {
  turboTask: 'border-l-emerald-500',
  inherited: 'border-l-blue-500',
  override: 'border-l-orange-500',
  rootOnly: 'border-l-yellow-500',
  noTask: 'border-l-slate-300 dark:border-l-slate-600',
};

export function ScriptTaskRow({
  info,
  onScriptNameChange,
  onScriptValueChange,
  disabled = false,
}: ScriptTaskRowProps) {
  const { scriptName, scriptValue, status, tooltipText, warnings } = info;

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg border border-l-4 px-3 py-2',
        statusBgColors[status],
        statusBorderColors[status],
      )}
    >
      <div className='flex min-w-0 flex-1 items-center gap-2'>
        <Input
          className='max-w-[200px] font-mono text-sm'
          disabled={disabled}
          onChange={(e) => onScriptNameChange?.(scriptName, e.target.value)}
          value={scriptName}
        />
        <span className='text-muted-foreground'>:</span>
        <Input
          className='flex-1 font-mono text-sm'
          disabled={disabled}
          onChange={(e) => onScriptValueChange?.(scriptName, e.target.value)}
          value={scriptValue}
        />
      </div>
      <div className='flex items-center gap-2'>
        {warnings.map((warning) => (
          <Tooltip key={warning}>
            <TooltipTrigger asChild>
              <Badge className='cursor-help' variant='warning'>
                <AlertTriangle className='size-3' />
                Anti-pattern
              </Badge>
            </TooltipTrigger>
            <TooltipContent className='max-w-sm'>
              <p>{warningDescriptions[warning]}</p>
            </TooltipContent>
          </Tooltip>
        ))}
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              className='cursor-help'
              variant={
                statusToBadgeVariant[status] as
                  | 'turboTask'
                  | 'inherited'
                  | 'override'
                  | 'rootOnly'
                  | 'noTask'
              }
            >
              {statusLabels[status]}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className='max-w-xs'>
            <p>{tooltipText}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

// Color legend component
export function ColorLegend() {
  const legendItems: Array<{
    status: ScriptTaskStatus;
    label: string;
    description: string;
  }> = [
    {
      status: 'turboTask',
      label: 'Local Task',
      description: 'Script has a turbo task defined in local turbo.json',
    },
    {
      status: 'inherited',
      label: 'Inherited',
      description: 'Task configuration inherited from root turbo.json',
    },
    {
      status: 'override',
      label: 'Override',
      description: 'Local config overrides the root task settings',
    },
    {
      status: 'rootOnly',
      label: 'Root Only',
      description: 'Workspace root task (runs only at monorepo root)',
    },
    {
      status: 'noTask',
      label: 'No Task',
      description: 'Script has no turbo task configured',
    },
  ];

  return (
    <div className='rounded-lg border border-border bg-card p-4'>
      <h4 className='mb-3 font-medium text-sm'>Color Legend</h4>
      <div className='grid gap-2'>
        {legendItems.map(({ status, label, description }) => (
          <div className='flex items-center gap-3' key={status}>
            <div
              className={cn(
                'size-4 rounded border-l-4',
                statusBgColors[status],
                statusBorderColors[status],
              )}
            />
            <Badge
              variant={
                statusToBadgeVariant[status] as
                  | 'turboTask'
                  | 'inherited'
                  | 'override'
                  | 'rootOnly'
                  | 'noTask'
              }
            >
              {label}
            </Badge>
            <span className='text-muted-foreground text-sm'>{description}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
