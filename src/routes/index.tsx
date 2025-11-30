import {
  debounceStrategy,
  eq,
  type PacedMutationsConfig,
  type Transaction,
  type TransactionWithMutations,
  useLiveQuery,
  usePacedMutations,
} from '@tanstack/react-db';
import { useQuery } from '@tanstack/react-query';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { FileJson2, Loader2 } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PageHeader } from '@/components/page-header';
import { QuickActions } from '@/components/quick-actions';
import { ColorLegend, ScriptTaskRow } from '@/components/script-task-row';
import {
  GlobalTaskTips,
  PackageConfigTips,
  RootConfigTips,
  TipsSection,
} from '@/components/tips-card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { analyzeScriptTasks, type TurboConfig } from '@/lib/task-matching';
import type { PackageDetailsResponseSchema } from '@/services/api-contract';
import {
  clientManagedRuntime,
  detailsCollection,
  packagesCollection,
  packagesQueryOptions,
  persistPackageDetailsUpdate,
} from '@/services/client-runtime';

export const Route = createFileRoute('/')({ component: App });

function App() {
  return (
    <div className='min-h-screen bg-background'>
      <ClientOnly fallback={<LoadingState />}>
        <AppContent />
      </ClientOnly>
    </div>
  );
}

function LoadingState() {
  return (
    <div className='flex min-h-screen items-center justify-center'>
      <Loader2 className='size-8 animate-spin text-muted-foreground' />
    </div>
  );
}

function AppContent() {
  // Get workspace metadata from the primary packages query
  // This is the same cache that packagesCollection reads from via ensureQueryData
  // so there's only ONE network request
  const { data: packagesData } = useQuery(packagesQueryOptions);

  const cwd = packagesData?.path ?? 'Loading...';
  const packageManager = packagesData?.packageManager ?? '...';

  return (
    <div className='flex flex-col'>
      <PageHeader cwd={cwd} packageManager={packageManager} />
      <main className='container mx-auto flex flex-col gap-8 px-6 py-8'>
        <RootConfigSection />
        <PackageConfigSection />
        <FutureFeaturesSection />
      </main>
    </div>
  );
}

function RootConfigSection() {
  return (
    <section>
      <h2 className='mb-4 font-semibold text-lg'>Root Configuration Tips</h2>
      <div className='grid gap-6 lg:grid-cols-[1fr_1fr]'>
        <RootConfigTips />
        <GlobalTaskTips />
      </div>
    </section>
  );
}

const PackageConfigSectionContext = createContext<{
  selectedPackageName: string;
  selectedPackageConfigType: 'none' | 'json' | 'jsonc';
  setSelectedPackageName: (packageName: string) => void;
}>({
  selectedPackageName: '',
  selectedPackageConfigType: 'none',
  // biome-ignore lint/suspicious/noEmptyBlockStatements: Default context value
  setSelectedPackageName: () => {},
});

const useSelectedPackageDetails = () => {
  const { selectedPackageName } = useContext(PackageConfigSectionContext);
  const { data: details } = useLiveQuery(
    (q) =>
      q
        .from({ details: detailsCollection })
        .where(({ details }) =>
          eq(details.packageJson.name, selectedPackageName),
        )
        .select(({ details }) => ({
          ...details,
        })),
    [selectedPackageName],
  );
  return details;
};

function PackageConfigSection() {
  const { data: packages } = useLiveQuery(
    (q) =>
      q.from({ pkg: packagesCollection }).select(({ pkg }) => ({
        ...pkg,
      })),
    [],
  );

  const [selectedPackageName, setSelectedPackageName] = useState<string>('');

  const selectedPackage = packages?.find((p) => p.name === selectedPackageName);
  const selectedPackageConfigType = selectedPackage?.configType ?? 'none';

  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    const firstPackageName = packages?.[0]?.name;
    if (initialized || !firstPackageName) return;
    setInitialized(true);
    setSelectedPackageName(firstPackageName);
  }, [initialized, packages]);

  const handleConvertToJsonc = () => {
    // TODO: Call API to convert to JSONC
    console.log('Convert to JSONC:', selectedPackageName);
    return Promise.resolve();
  };

  return (
    <PackageConfigSectionContext.Provider
      value={{
        selectedPackageName,
        selectedPackageConfigType,
        setSelectedPackageName,
      }}
    >
      <section>
        <h2 className='mb-4 font-semibold text-lg'>Package Configuration</h2>
        <div className='grid gap-6 lg:grid-cols-[350px_1fr]'>
          <div className='flex flex-col gap-4'>
            <PackageSelector packages={packages ?? []} />
            <TipsSection>
              <PackageConfigTips />
            </TipsSection>
            {selectedPackageName && (
              <QuickActions
                configType={selectedPackageConfigType}
                onConvertToJsonc={handleConvertToJsonc}
                packageName={selectedPackageName}
              />
            )}
          </div>
          <ConfigFormUi />
        </div>
      </section>
    </PackageConfigSectionContext.Provider>
  );
}

type PackageSelectorProps = {
  packages: Array<{
    name: string;
    path: string;
    configType: string;
    isWorkspaceRoot: boolean;
  }>;
};

function PackageSelector({ packages }: PackageSelectorProps) {
  const { selectedPackageName, setSelectedPackageName } = useContext(
    PackageConfigSectionContext,
  );

  return (
    <div className='space-y-2'>
      <span className='font-medium text-sm'>Select Package</span>
      <Select
        onValueChange={setSelectedPackageName}
        value={selectedPackageName}
      >
        <SelectTrigger aria-label='Select package' className='w-full'>
          <SelectValue placeholder='Select a package' />
        </SelectTrigger>
        <SelectContent>
          {packages.map((pkg) => (
            <SelectItem key={pkg.name} value={pkg.name}>
              <div className='flex items-center gap-2'>
                <span className={pkg.isWorkspaceRoot ? 'font-semibold' : ''}>
                  {pkg.name}
                </span>
                {pkg.isWorkspaceRoot ? (
                  <span className='rounded bg-blue-100 px-1.5 py-0.5 text-blue-800 text-xs dark:bg-blue-900 dark:text-blue-300'>
                    root
                  </span>
                ) : (
                  <span className='text-muted-foreground text-xs'>
                    ({pkg.path})
                  </span>
                )}
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ConfigFormUi() {
  const { selectedPackageConfigType, selectedPackageName } = useContext(
    PackageConfigSectionContext,
  );

  const hasTurboConfig = selectedPackageConfigType !== 'none';
  const isJsonc = selectedPackageConfigType === 'jsonc';

  const handleCreateTurboConfig = () => {
    // TODO: Call API to create turbo.jsonc
    console.log('Create turbo.jsonc for:', selectedPackageName);
  };

  const handleConvertToJsonc = () => {
    // TODO: Call API to convert to jsonc
    console.log('Convert to turbo.jsonc for:', selectedPackageName);
  };

  return (
    <Tabs className='flex-1' defaultValue='package.json'>
      <TabsList>
        <TabsTrigger value='package.json'>package.json</TabsTrigger>
        {hasTurboConfig ? (
          isJsonc ? (
            <TabsTrigger value='turbo.json'>turbo.jsonc</TabsTrigger>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <TabsTrigger value='turbo.json'>turbo.json</TabsTrigger>
              </TooltipTrigger>
              <TooltipContent className='flex flex-col gap-2 p-3'>
                <p className='text-sm'>
                  This package uses <code>turbo.json</code>. Convert to JSONC
                  for comment support.
                </p>
                <Button
                  className='text-foreground'
                  onClick={handleConvertToJsonc}
                  size='sm'
                  variant='secondary'
                >
                  <FileJson2 className='mr-2 size-4' />
                  Convert to turbo.jsonc
                </Button>
              </TooltipContent>
            </Tooltip>
          )
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <TabsTrigger disabled value='turbo.json'>
                  turbo.json
                </TabsTrigger>
              </span>
            </TooltipTrigger>
            <TooltipContent className='flex flex-col gap-2 p-3'>
              <p className='text-sm'>
                This package doesn't have a turbo config file.
              </p>
              <Button
                className='text-foreground'
                onClick={handleCreateTurboConfig}
                size='sm'
                variant='secondary'
              >
                <FileJson2 className='mr-2 size-4' />
                Create turbo.jsonc
              </Button>
            </TooltipContent>
          </Tooltip>
        )}
      </TabsList>
      <TabsContent className='mt-4' value='package.json'>
        <PackageJsonForm />
      </TabsContent>
      <TabsContent className='mt-4' value='turbo.json'>
        <TurboJsonForm />
      </TabsContent>
    </Tabs>
  );
}

function assertUpdateTransaction<T extends object>(
  transaction: TransactionWithMutations<T>,
): asserts transaction is TransactionWithMutations<T, 'update'> {
  const nonUpdateMutations = transaction.mutations.filter(
    (m) => m.type !== 'update',
  );
  if (nonUpdateMutations.length > 0) {
    throw new Error(
      `Expected only update mutations, but found: ${nonUpdateMutations.map((m) => m.type).join(', ')}`,
    );
  }
}

export function usePacedMutationsWithPending<
  TVariables = unknown,
  T extends object = Record<string, unknown>,
>(config: PacedMutationsConfig<TVariables, T>) {
  const [pending, setPending] = useState(false);
  const latestTxRef = useRef<Transaction<T> | null>(null);

  const mutate = usePacedMutations<TVariables, T>(config);

  const mutateWithPending = useCallback(
    (variables: TVariables) => {
      const tx = mutate(variables);
      latestTxRef.current = tx;
      setPending(true);
      tx.isPersisted.promise.finally(() => {
        if (latestTxRef.current === tx) {
          setPending(false);
        }
      });
      return tx;
    },
    [mutate],
  );

  return [mutateWithPending, pending] as const;
}

function PackageJsonForm() {
  const { selectedPackageName } = useContext(PackageConfigSectionContext);
  const [details] = useSelectedPackageDetails();

  const [mutate, pending] = usePacedMutationsWithPending<
    { scriptName: string; value: string },
    typeof PackageDetailsResponseSchema.Type
  >({
    onMutate: ({ scriptName, value }) => {
      detailsCollection.update(selectedPackageName, (draft) => {
        if (!draft.packageJson.scripts) return;
        draft.packageJson.scripts[scriptName] = value;
      });
    },
    mutationFn: ({ transaction }) => {
      assertUpdateTransaction(transaction);
      return clientManagedRuntime.runPromise(
        persistPackageDetailsUpdate(transaction),
      );
    },
    strategy: debounceStrategy({ wait: 500 }),
  });

  // Analyze scripts for task matching
  const scriptInfos = useMemo(() => {
    const scripts = details?.packageJson.scripts ?? {};
    const localTurboConfig = details?.turboConfig as TurboConfig | null;
    // TODO: Get root turbo config from API
    const rootTurboConfig: TurboConfig | null = null;

    return analyzeScriptTasks(scripts, localTurboConfig, rootTurboConfig);
  }, [details?.packageJson.scripts, details?.turboConfig]);

  const handleScriptValueChange = (scriptName: string, value: string) => {
    mutate({ scriptName, value });
  };

  if (!details) {
    return (
      <div className='flex items-center justify-center py-12'>
        <Loader2 className='size-6 animate-spin text-muted-foreground' />
      </div>
    );
  }

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-between'>
        <h3 className='font-medium'>Scripts</h3>
        {pending && (
          <div className='flex items-center gap-2 text-muted-foreground text-sm'>
            <Loader2 className='size-4 animate-spin' />
            Saving...
          </div>
        )}
      </div>

      <ColorLegend />

      <div className='flex flex-col gap-2'>
        {scriptInfos.length > 0 ? (
          scriptInfos.map((info) => (
            <ScriptTaskRow
              info={info}
              key={info.scriptName}
              onScriptValueChange={handleScriptValueChange}
            />
          ))
        ) : (
          <p className='py-4 text-center text-muted-foreground text-sm'>
            No scripts defined in package.json
          </p>
        )}
      </div>
    </div>
  );
}

function TurboJsonForm() {
  const [details] = useSelectedPackageDetails();
  const { selectedPackageConfigType } = useContext(PackageConfigSectionContext);

  if (!details) {
    return (
      <div className='flex items-center justify-center py-12'>
        <Loader2 className='size-6 animate-spin text-muted-foreground' />
      </div>
    );
  }

  if (selectedPackageConfigType === 'none') {
    return (
      <div className='rounded-lg border border-border border-dashed bg-muted/30 p-8 text-center'>
        <p className='text-muted-foreground'>
          This package doesn't have a turbo.json file.
        </p>
        <p className='mt-2 text-muted-foreground text-sm'>
          Use the "Quick Actions" panel to create one with JSONC support.
        </p>
      </div>
    );
  }

  const tasks = details.turboConfig?.tasks ?? {};
  const taskEntries = Object.entries(tasks);

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-between'>
        <h3 className='font-medium'>Tasks</h3>
        <span className='text-muted-foreground text-sm'>
          {selectedPackageConfigType === 'jsonc' ? 'turbo.jsonc' : 'turbo.json'}
        </span>
      </div>

      {taskEntries.length > 0 ? (
        <div className='space-y-3'>
          {taskEntries.map(([taskName, task]) => (
            <div
              className='rounded-lg border border-border bg-card p-4'
              key={taskName}
            >
              <div className='flex items-start justify-between'>
                <h4 className='font-medium font-mono text-sm'>{taskName}</h4>
              </div>
              <div className='mt-2 grid gap-2 text-muted-foreground text-sm'>
                {task.dependsOn && task.dependsOn.length > 0 && (
                  <div>
                    <span className='font-medium'>dependsOn:</span>{' '}
                    {task.dependsOn.join(', ')}
                  </div>
                )}
                {task.inputs && task.inputs.length > 0 && (
                  <div>
                    <span className='font-medium'>inputs:</span>{' '}
                    {task.inputs.join(', ')}
                  </div>
                )}
                {task.outputs && task.outputs.length > 0 && (
                  <div>
                    <span className='font-medium'>outputs:</span>{' '}
                    {task.outputs.join(', ')}
                  </div>
                )}
                {task.cache !== undefined && (
                  <div>
                    <span className='font-medium'>cache:</span>{' '}
                    {task.cache ? 'true' : 'false'}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className='py-4 text-center text-muted-foreground text-sm'>
          No tasks defined in turbo config
        </p>
      )}
    </div>
  );
}

function FutureFeaturesSection() {
  return (
    <section className='rounded-lg border border-border border-dashed bg-muted/20 p-6'>
      <h2 className='mb-4 font-semibold text-lg text-muted-foreground'>
        Coming Soon
      </h2>
      <div className='grid gap-4 md:grid-cols-2'>
        <div className='space-y-2'>
          <h3 className='font-medium'>Task Dependency Graph</h3>
          <p className='text-muted-foreground text-sm'>
            Visual graph showing task dependencies across packages. Select a
            task and package to see what other tasks would be invoked.
          </p>
        </div>
        <div className='space-y-2'>
          <h3 className='font-medium'>File Inputs/Outputs Explorer</h3>
          <p className='text-muted-foreground text-sm'>
            See which files are considered inputs and outputs based on turbo
            config glob patterns.
          </p>
        </div>
      </div>
    </section>
  );
}
