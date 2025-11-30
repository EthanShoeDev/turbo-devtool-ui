import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type {
  TurboTask,
  TurboTaskInfo,
  TurboTaskStatus,
} from '@/lib/task-matching';
import {
  turboTaskStatusLabels,
  turboTaskStatusToBadgeVariant,
} from '@/lib/task-matching';
import { cn } from '@/lib/utils';

type TurboTaskRowProps = {
  info: TurboTaskInfo;
  onTaskChange?: (
    taskName: string,
    field: keyof TurboTask,
    value: unknown,
  ) => void;
  disabled?: boolean;
  /** Hide the status badge (useful when all tasks have the same status like rootTask) */
  hideBadge?: boolean;
};

const statusBgColors: Record<TurboTaskStatus, string> = {
  local: 'bg-emerald-50 dark:bg-emerald-950/20',
  inherits: 'bg-blue-50 dark:bg-blue-950/20',
  overrides: 'bg-orange-50 dark:bg-orange-950/20',
  rootTask: 'bg-yellow-50 dark:bg-yellow-950/20',
};

const statusBorderColors: Record<TurboTaskStatus, string> = {
  local: 'border-l-emerald-500',
  inherits: 'border-l-blue-500',
  overrides: 'border-l-orange-500',
  rootTask: 'border-l-yellow-500',
};

export function TurboTaskRow({
  info,
  onTaskChange,
  disabled = false,
  hideBadge = false,
}: TurboTaskRowProps) {
  const { taskName, task, status, tooltipText, rootTask } = info;

  const handleArrayFieldChange = (
    field: 'dependsOn' | 'inputs' | 'outputs' | 'env' | 'with',
    value: string,
  ) => {
    const arrayValue = value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onTaskChange?.(taskName, field, arrayValue);
  };

  return (
    <div
      className={cn(
        'rounded-lg border border-l-4 p-4',
        statusBgColors[status],
        statusBorderColors[status],
      )}
    >
      <div className='flex items-center justify-between gap-2'>
        <span className='font-medium font-mono text-sm'>{taskName}</span>
        {!hideBadge && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge
                className='cursor-help'
                variant={
                  turboTaskStatusToBadgeVariant[status] as
                    | 'turboTask'
                    | 'inherited'
                    | 'override'
                    | 'rootOnly'
                }
              >
                {turboTaskStatusLabels[status]}
              </Badge>
            </TooltipTrigger>
            <TooltipContent className='max-w-xs'>
              <p>{tooltipText}</p>
              {rootTask && status === 'overrides' && (
                <div className='mt-2 border-border border-t pt-2'>
                  <p className='mb-1 text-muted-foreground text-xs'>
                    Root config:
                  </p>
                  {rootTask.dependsOn && (
                    <p className='text-xs'>
                      dependsOn: {rootTask.dependsOn.join(', ')}
                    </p>
                  )}
                  {rootTask.outputs && (
                    <p className='text-xs'>
                      outputs: {rootTask.outputs.join(', ')}
                    </p>
                  )}
                </div>
              )}
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className='mt-3 space-y-2'>
        {/* with field */}
        {(task.with !== undefined || !disabled) && (
          <div className='flex items-center gap-2'>
            <span className='w-24 shrink-0 text-muted-foreground text-xs'>
              with:
            </span>
            <Input
              className='h-8 flex-1 font-mono text-xs'
              disabled={disabled}
              onChange={(e) => handleArrayFieldChange('with', e.target.value)}
              placeholder='task1, task2'
              value={task.with?.join(', ') ?? ''}
            />
          </div>
        )}

        {/* dependsOn field */}
        {(task.dependsOn !== undefined || !disabled) && (
          <div className='flex items-center gap-2'>
            <span className='w-24 shrink-0 text-muted-foreground text-xs'>
              dependsOn:
            </span>
            <Input
              className='h-8 flex-1 font-mono text-xs'
              disabled={disabled}
              onChange={(e) =>
                handleArrayFieldChange('dependsOn', e.target.value)
              }
              placeholder='^build, lint'
              value={task.dependsOn?.join(', ') ?? ''}
            />
          </div>
        )}

        {/* inputs field */}
        {(task.inputs !== undefined || !disabled) && (
          <div className='flex items-center gap-2'>
            <span className='w-24 shrink-0 text-muted-foreground text-xs'>
              inputs:
            </span>
            <Input
              className='h-8 flex-1 font-mono text-xs'
              disabled={disabled}
              onChange={(e) => handleArrayFieldChange('inputs', e.target.value)}
              placeholder='src/**/*.ts'
              value={task.inputs?.join(', ') ?? ''}
            />
          </div>
        )}

        {/* outputs field */}
        {(task.outputs !== undefined || !disabled) && (
          <div className='flex items-center gap-2'>
            <span className='w-24 shrink-0 text-muted-foreground text-xs'>
              outputs:
            </span>
            <Input
              className='h-8 flex-1 font-mono text-xs'
              disabled={disabled}
              onChange={(e) =>
                handleArrayFieldChange('outputs', e.target.value)
              }
              placeholder='dist/**'
              value={task.outputs?.join(', ') ?? ''}
            />
          </div>
        )}

        {/* env field */}
        {(task.env !== undefined || !disabled) && (
          <div className='flex items-center gap-2'>
            <span className='w-24 shrink-0 text-muted-foreground text-xs'>
              env:
            </span>
            <Input
              className='h-8 flex-1 font-mono text-xs'
              disabled={disabled}
              onChange={(e) => handleArrayFieldChange('env', e.target.value)}
              placeholder='NODE_ENV, API_URL'
              value={task.env?.join(', ') ?? ''}
            />
          </div>
        )}

        {/* Boolean fields */}
        <div className='flex flex-wrap gap-3 pt-1'>
          {task.cache !== undefined && (
            <label className='flex items-center gap-1.5 text-xs'>
              <input
                checked={task.cache}
                className='rounded border-gray-300'
                disabled={disabled}
                onChange={(e) =>
                  onTaskChange?.(taskName, 'cache', e.target.checked)
                }
                type='checkbox'
              />
              <span className='text-muted-foreground'>cache</span>
            </label>
          )}
          {task.persistent !== undefined && (
            <label className='flex items-center gap-1.5 text-xs'>
              <input
                checked={task.persistent}
                className='rounded border-gray-300'
                disabled={disabled}
                onChange={(e) =>
                  onTaskChange?.(taskName, 'persistent', e.target.checked)
                }
                type='checkbox'
              />
              <span className='text-muted-foreground'>persistent</span>
            </label>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Color legend for turbo task statuses
 */
export function TurboTaskColorLegend() {
  const statuses: Array<{
    status: TurboTaskStatus;
    label: string;
    description: string;
  }> = [
    {
      status: 'local',
      label: 'Local',
      description: 'Task defined only in this package',
    },
    {
      status: 'overrides',
      label: 'Overrides',
      description: 'Overrides root config task',
    },
    {
      status: 'inherits',
      label: 'Inherits',
      description: 'Inherits from root config',
    },
    {
      status: 'rootTask',
      label: 'Root Task',
      description: 'Defined in root turbo.json',
    },
  ];

  return (
    <div className='flex flex-wrap gap-3 rounded-lg border border-border bg-muted/30 p-3'>
      {statuses.map(({ status, label, description }) => (
        <Tooltip key={status}>
          <TooltipTrigger asChild>
            <div className='flex items-center gap-1.5'>
              <div
                className={cn(
                  'size-3 rounded',
                  status === 'local' && 'bg-emerald-500',
                  status === 'overrides' && 'bg-orange-500',
                  status === 'inherits' && 'bg-blue-500',
                  status === 'rootTask' && 'bg-yellow-500',
                )}
              />
              <span className='text-muted-foreground text-xs'>{label}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>{description}</p>
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
