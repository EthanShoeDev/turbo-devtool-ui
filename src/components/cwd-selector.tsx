import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Folder, Loader2, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  clientManagedRuntime,
  listDirectoryQueryOptions,
  packagesQueryKey,
  setWorkingDirectoryEffect,
} from '@/services/client-runtime';

// Regex for stripping trailing slashes - defined at top level for performance
const TRAILING_SLASH_REGEX = /\/$/;

type CwdSelectorProps = {
  currentCwd: string;
  onCwdChange?: ((newCwd: string) => void) | undefined;
};

export function CwdSelector({ currentCwd, onCwdChange }: CwdSelectorProps) {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState(currentCwd);
  const [isChanging, setIsChanging] = useState(false);
  const queryClient = useQueryClient();

  // Update input value when currentCwd changes
  useEffect(() => {
    setInputValue(currentCwd);
  }, [currentCwd]);

  // Determine which directory to list based on input
  const directoryToList = useMemo(() => {
    if (!inputValue) return '/';
    // If input ends with /, list that directory
    if (inputValue.endsWith('/')) {
      return inputValue;
    }
    // Otherwise, list the parent directory
    const lastSlashIndex = inputValue.lastIndexOf('/');
    return lastSlashIndex > 0 ? inputValue.slice(0, lastSlashIndex + 1) : '/';
  }, [inputValue]);

  // Query for directory listing
  const { data: dirListing, isLoading: isLoadingDir } = useQuery(
    listDirectoryQueryOptions(directoryToList),
  );

  // Filter directories based on input
  const filteredEntries = useMemo(() => {
    if (!dirListing?.entries) return [];
    const entries = dirListing.entries.filter((e) => e.isDirectory);

    // If input doesn't end with /, filter by prefix
    if (!inputValue.endsWith('/')) {
      const basename = inputValue.slice(inputValue.lastIndexOf('/') + 1);
      return entries.filter((e) =>
        e.name.toLowerCase().startsWith(basename.toLowerCase()),
      );
    }

    return entries;
  }, [dirListing?.entries, inputValue]);

  const handleSelectDirectory = useCallback(
    (dirName: string) => {
      const newPath = directoryToList + dirName;
      setInputValue(`${newPath}/`);
    },
    [directoryToList],
  );

  const handleSetCwd = async () => {
    setIsChanging(true);
    try {
      const result = await clientManagedRuntime.runPromise(
        setWorkingDirectoryEffect(inputValue.replace(TRAILING_SLASH_REGEX, '')),
      );

      if (result.isValidTurboWorkspace) {
        // Invalidate all queries to reload data with new CWD
        await queryClient.invalidateQueries({ queryKey: packagesQueryKey });
        onCwdChange?.(result.path);
        setOpen(false);
      } else {
        // Show error - not a valid turbo workspace
        console.error('Not a valid turbo workspace');
      }
    } catch (error) {
      console.error('Failed to set CWD:', error);
    } finally {
      setIsChanging(false);
    }
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-expanded={open}
          className='w-full justify-between font-mono text-sm'
          role='combobox'
          variant='outline'
        >
          <span className='truncate'>{currentCwd}</span>
          <Search className='ml-2 size-4 shrink-0 opacity-50' />
        </Button>
      </PopoverTrigger>
      <PopoverContent align='start' className='w-[400px] p-0'>
        <Command shouldFilter={false}>
          <CommandInput
            onValueChange={setInputValue}
            placeholder='Type a path...'
            value={inputValue}
          />
          <CommandList>
            {isLoadingDir ? (
              <div className='flex items-center justify-center py-6'>
                <Loader2 className='size-4 animate-spin text-muted-foreground' />
              </div>
            ) : filteredEntries.length === 0 ? (
              <CommandEmpty>No directories found.</CommandEmpty>
            ) : (
              <CommandGroup heading={`Directories in ${directoryToList}`}>
                {filteredEntries.map((entry) => (
                  <CommandItem
                    key={entry.name}
                    onSelect={() => handleSelectDirectory(entry.name)}
                    value={entry.name}
                  >
                    <Folder className='mr-2 size-4 text-muted-foreground' />
                    <span className='font-mono text-sm'>{entry.name}</span>
                    {inputValue
                      .replace(TRAILING_SLASH_REGEX, '')
                      .endsWith(entry.name) && (
                      <Check className='ml-auto size-4' />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>

          {/* Set CWD button */}
          <div className='border-border border-t p-2'>
            <Button
              className='w-full'
              disabled={isChanging || !inputValue}
              onClick={handleSetCwd}
              size='sm'
            >
              {isChanging ? (
                <>
                  <Loader2 className='mr-2 size-4 animate-spin' />
                  Setting...
                </>
              ) : (
                'Set as Working Directory'
              )}
            </Button>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
