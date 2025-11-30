import { FolderOpen, Package } from 'lucide-react';

type PageHeaderProps = {
  cwd: string;
  packageManager: string;
};

export function PageHeader({ cwd, packageManager }: PageHeaderProps) {
  return (
    <header className='border-border border-b bg-card px-6 py-4'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-3'>
          <div className='flex size-10 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600'>
            <Package className='size-5 text-white' />
          </div>
          <div>
            <h1 className='font-bold text-xl tracking-tight'>Turbo Devtools</h1>
            <p className='text-muted-foreground text-sm'>
              Visual configuration manager for Turborepo
            </p>
          </div>
        </div>
        <div className='flex items-center gap-6'>
          <div className='flex items-center gap-2 rounded-lg bg-muted px-3 py-2'>
            <FolderOpen className='size-4 text-muted-foreground' />
            <code className='max-w-[400px] truncate font-mono text-sm'>
              {cwd}
            </code>
          </div>
          <div className='flex items-center gap-2 text-muted-foreground text-sm'>
            <span>Package Manager:</span>
            <span className='font-medium text-foreground'>
              {packageManager}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
