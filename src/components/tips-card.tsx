import { ChevronDown, ChevronRight, Lightbulb } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type TipsCardProps = {
  title: string;
  children: ReactNode;
  defaultExpanded?: boolean;
  variant?: 'default' | 'info' | 'warning';
};

export function TipsCard({
  title,
  children,
  defaultExpanded = true,
  variant = 'default',
}: TipsCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const variantStyles = {
    default: 'border-border bg-card',
    info: 'border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30',
    warning:
      'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30',
  };

  return (
    <Card className={cn(variantStyles[variant])}>
      <CardHeader
        className='cursor-pointer select-none pb-2'
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <CardTitle className='flex items-center gap-2 text-base'>
          <Lightbulb
            className={cn(
              'size-4',
              variant === 'info' && 'text-blue-600',
              variant === 'warning' && 'text-amber-600',
              variant === 'default' && 'text-muted-foreground',
            )}
          />
          <span className='flex-1'>{title}</span>
          {isExpanded ? (
            <ChevronDown className='size-4 text-muted-foreground' />
          ) : (
            <ChevronRight className='size-4 text-muted-foreground' />
          )}
        </CardTitle>
      </CardHeader>
      {isExpanded && (
        <CardContent className='prose prose-sm dark:prose-invert max-w-none'>
          {children}
        </CardContent>
      )}
    </Card>
  );
}

type TipsSectionProps = {
  children: ReactNode;
  className?: string;
};

export function TipsSection({ children, className }: TipsSectionProps) {
  return <div className={cn('flex flex-col gap-3', className)}>{children}</div>;
}

// Pre-built tip content components
export function RootConfigTips() {
  return (
    <TipsCard title='Root Config Guidelines' variant='info'>
      <p>
        The root <code>turbo.json</code> has two important responsibilities:
      </p>
      <ul>
        <li>
          <strong>Define preset task configurations</strong> that packages will
          inherit from. These become the default behaviors for all packages.
        </li>
        <li>
          <strong>Define root-specific tasks</strong> with the{' '}
          <code>{'//#taskname'}</code> prefix for tasks that should only run at
          the workspace root.
        </li>
      </ul>
      <h4>Best Practices</h4>
      <ul>
        <li>
          Set sensible defaults for <code>cache</code>, <code>inputs</code>, and{' '}
          <code>outputs</code>
        </li>
        <li>
          Use <code>dependsOn</code> to define task relationships (e.g.,{' '}
          <code>build</code> depends on <code>^build</code>)
        </li>
        <li>
          Define environment variables that affect builds in the{' '}
          <code>env</code> array
        </li>
      </ul>
    </TipsCard>
  );
}

export function PackageConfigTips() {
  return (
    <TipsCard title='Package Config Guidelines' variant='info'>
      <p>
        Package-level <code>turbo.json</code> files are{' '}
        <strong>optional</strong>. Only create one when you need to:
      </p>
      <ul>
        <li>
          <strong>Extend</strong> the root config with additional tasks specific
          to this package
        </li>
        <li>
          <strong>Override</strong> root defaults (e.g., different outputs or
          cache settings)
        </li>
        <li>
          Define <strong>transient tasks</strong> that don't correspond to
          package.json scripts
        </li>
      </ul>
      <h4>Task Matching</h4>
      <p>
        Turbo tasks can reference scripts in <code>package.json</code>. The
        color coding below shows:
      </p>
      <ul>
        <li>
          <span className='inline-block size-3 rounded bg-emerald-500' />{' '}
          <strong>Green:</strong> Script matches a turbo task
        </li>
        <li>
          <span className='inline-block size-3 rounded bg-blue-500' />{' '}
          <strong>Blue:</strong> Task inherited from root config
        </li>
        <li>
          <span className='inline-block size-3 rounded bg-orange-500' />{' '}
          <strong>Orange:</strong> Local task overrides root config
        </li>
        <li>
          <span className='inline-block size-3 rounded bg-slate-400' />{' '}
          <strong>Gray:</strong> Script has no turbo task configured
        </li>
      </ul>
    </TipsCard>
  );
}

export function GlobalTaskTips() {
  return (
    <TipsCard
      defaultExpanded={false}
      title='Global Workspace Tasks'
      variant='default'
    >
      <p>
        Tasks prefixed with <code>{'//#'}</code> are{' '}
        <strong>workspace root tasks</strong>. These run only at the monorepo
        root level and are useful for:
      </p>
      <ul>
        <li>Repository-wide linting or formatting</li>
        <li>Generating documentation across all packages</li>
        <li>Running integration tests that span packages</li>
        <li>Deployment scripts that coordinate multiple packages</li>
      </ul>
      <p>
        Example: <code>{'//#lint'}</code> runs a lint task defined only in the
        root <code>package.json</code>.
      </p>
    </TipsCard>
  );
}
