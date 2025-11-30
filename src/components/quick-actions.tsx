import { FileJson2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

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
    <Card className='border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'>
      <CardHeader className='pb-2'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <FileJson2 className='size-4 text-amber-600' />
          Quick Actions
        </CardTitle>
      </CardHeader>
      <CardContent className='space-y-3'>
        {needsConversion && (
          <div className='space-y-2'>
            <p className='text-muted-foreground text-sm'>
              {configType === 'none' ? (
                <>
                  <strong>{packageName}</strong> has no turbo config. Create one
                  with JSONC support for comments.
                </>
              ) : (
                <>
                  <strong>{packageName}</strong> uses <code>turbo.json</code>.
                  Convert to JSONC for comment support.
                </>
              )}
            </p>
            <Button
              className='w-full'
              disabled={isConverting}
              onClick={handleConvert}
              size='sm'
              variant='outline'
            >
              {isConverting ? (
                <>
                  <Loader2 className='mr-2 size-4 animate-spin' />
                  Converting...
                </>
              ) : (
                <>
                  <FileJson2 className='mr-2 size-4' />
                  {configType === 'none'
                    ? 'Create turbo.jsonc'
                    : 'Convert to turbo.jsonc'}
                </>
              )}
            </Button>
          </div>
        )}
        {conversionSuccess && (
          <p className='text-green-600 text-sm dark:text-green-400'>
            Successfully converted to turbo.jsonc!
          </p>
        )}
      </CardContent>
    </Card>
  );
}
