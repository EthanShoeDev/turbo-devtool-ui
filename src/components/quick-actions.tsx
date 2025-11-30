import { Check, FileJson2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type QuickActionsProps = {
  packageName: string;
  configType: 'none' | 'json' | 'jsonc';
  onConvertToJsonc: () => Promise<void>;
};

export function QuickActions({
  packageName,
  configType,
  onConvertToJsonc,
}: QuickActionsProps) {
  const [isConverting, setIsConverting] = useState(false);
  const [conversionSuccess, setConversionSuccess] = useState(false);

  const handleConvert = async () => {
    setIsConverting(true);
    setConversionSuccess(false);
    try {
      await onConvertToJsonc();
      setConversionSuccess(true);
      setTimeout(() => setConversionSuccess(false), 3000);
    } finally {
      setIsConverting(false);
    }
  };

  const needsConversion = configType === 'none' || configType === 'json';

  if (!(needsConversion || conversionSuccess)) {
    return null;
  }

  return (
    <div className='flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900 dark:bg-amber-950/30'>
      <FileJson2 className='size-4 shrink-0 text-amber-600' />
      <span className='flex-1 truncate text-muted-foreground text-sm'>
        {conversionSuccess ? (
          <span className='flex items-center gap-1.5 text-green-600 dark:text-green-400'>
            <Check className='size-4' />
            Converted to turbo.jsonc
          </span>
        ) : configType === 'none' ? (
          <>
            <span className='font-medium'>{packageName}</span> has no turbo
            config
          </>
        ) : (
          <>
            <span className='font-medium'>{packageName}</span> uses turbo.json
          </>
        )}
      </span>
      {needsConversion && (
        <Button
          disabled={isConverting}
          onClick={handleConvert}
          size='sm'
          variant='outline'
        >
          {isConverting ? (
            <>
              <Loader2 className='mr-1.5 size-3 animate-spin' />
              Converting
            </>
          ) : configType === 'none' ? (
            'Create .jsonc'
          ) : (
            'Convert to .jsonc'
          )}
        </Button>
      )}
    </div>
  );
}
