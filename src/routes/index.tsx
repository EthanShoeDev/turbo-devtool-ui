import {
  debounceStrategy,
  eq,
  type PacedMutationsConfig,
  type Transaction,
  type TransactionWithMutations,
  useLiveQuery,
  usePacedMutations,
} from '@tanstack/react-db';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { AlertTriangle, FileJson2, Loader2 } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GlobalProblemsPanel } from '@/components/global-problems-panel';
import { PageHeader } from '@/components/page-header';
import { QuickActions } from '@/components/quick-actions';
import { ColorLegend, ScriptTaskRow } from '@/components/script-task-row';
import {
  GlobalTaskTips,
  RootConfigTips,
  TipsSection,
} from '@/components/tips-card';
import {
  TurboTaskColorLegend,
  TurboTaskRow,
} from '@/components/turbo-task-row';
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
import {
  analyzeScriptTasks,
  analyzeTurboTasks,
  checkTurboConfigIssues,
  collectAllIssues,
  type TurboConfig,
  type TurboTask,
} from '@/lib/task-matching';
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
  const queryClient = useQueryClient();

  // Get workspace metadata from the primary packages query
  // This is the same cache that packagesCollection reads from via ensureQueryData
  // so there's only ONE network request
  const { data: packagesData } = useQuery(packagesQueryOptions);

  const cwd = packagesData?.path ?? 'Loading...';
  const packageManager = packagesData?.packageManager ?? '...';

  const handleCwdChange = useCallback(
    async (newCwd: string) => {
      // Invalidate all queries to reload data with new CWD
      await queryClient.invalidateQueries();
      console.log('CWD changed to:', newCwd);
    },
    [queryClient],
  );

  return (
    <div className='flex flex-col'>
      <PageHeader
        cwd={cwd}
        onCwdChange={handleCwdChange}
        packageManager={packageManager}
      />
      <main className='container mx-auto flex flex-col gap-8 px-6 py-8'>
        {/* Main split layout: Root config always visible on left, package config on right */}
        <div className='grid gap-6 xl:grid-cols-[400px_1fr]'>
          <RootConfigPanel />
          <PackageConfigSection />
        </div>
        <FutureFeaturesSection />
      </main>
    </div>
  );
}

function RootConfigPanel() {
  // Get packages to find the workspace root
  const { data: packages } = useLiveQuery(
    (q) =>
      q.from({ pkg: packagesCollection }).select(({ pkg }) => ({
        ...pkg,
      })),
    [],
  );

  const rootPackage = packages?.find((p) => p.isWorkspaceRoot);

  // Get root package details
  const { data: rootDetails } = useLiveQuery(
    (q) =>
      q
        .from({ details: detailsCollection })
        .where(({ details }) =>
          eq(details.packageJson.name, rootPackage?.name ?? ''),
        )
        .select(({ details }) => ({
          ...details,
        })),
    [rootPackage?.name],
  );

  const rootTurboConfig = rootDetails?.[0]?.turboConfig as TurboConfig | null;
  const rootTasks = rootTurboConfig?.tasks ?? {};
  const taskEntries = Object.entries(rootTasks);

  return (
    <div className='flex flex-col gap-4'>
      <div className='rounded-lg border border-border bg-card'>
        <div className='border-border border-b px-4 py-3'>
          <h2 className='font-semibold text-lg'>Root turbo.json</h2>
          <p className='text-muted-foreground text-sm'>
            Default task configurations inherited by all packages
          </p>
        </div>

        <div className='p-4'>
          {!rootDetails || rootDetails.length === 0 ? (
            <div className='flex items-center justify-center py-8'>
              <Loader2 className='size-6 animate-spin text-muted-foreground' />
            </div>
          ) : taskEntries.length > 0 ? (
            <div className='space-y-1'>
              {taskEntries.map(([taskName, task]) => (
                <div
                  className='flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2'
                  key={taskName}
                >
                  <span className='font-medium font-mono text-sm'>
                    {taskName}
                  </span>
                  <div className='ml-auto flex flex-wrap gap-1 text-xs'>
                    {taskName.startsWith('//#') && (
                      <span className='rounded bg-yellow-100 px-1.5 py-0.5 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'>
                        root only
                      </span>
                    )}
                    {task.dependsOn && task.dependsOn.length > 0 && (
                      <span className='rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800'>
                        dependsOn: {task.dependsOn.length}
                      </span>
                    )}
                    {task.with && task.with.length > 0 && (
                      <span className='rounded bg-purple-100 px-1.5 py-0.5 text-purple-800 dark:bg-purple-900 dark:text-purple-300'>
                        with: {task.with.length}
                      </span>
                    )}
                    {task.cache === false && (
                      <span className='rounded bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-900 dark:text-red-300'>
                        no cache
                      </span>
                    )}
                    {task.persistent && (
                      <span className='rounded bg-blue-100 px-1.5 py-0.5 text-blue-800 dark:bg-blue-900 dark:text-blue-300'>
                        persistent
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className='py-4 text-center text-muted-foreground text-sm'>
              No tasks defined in root turbo config
            </p>
          )}
        </div>
      </div>

      {/* Tips section below root config */}
      <TipsSection>
        <RootConfigTips />
        <GlobalTaskTips />
      </TipsSection>
    </div>
  );
}

type AllPackageDetails = Array<{
  packageJson: {
    name: string;
    scripts?: Record<string, string>;
  };
  turboConfig: TurboConfig | null;
  isWorkspaceRoot: boolean;
}>;

export const PackageConfigSectionContext = createContext<{
  selectedPackageName: string;
  selectedPackageConfigType: 'none' | 'json' | 'jsonc';
  isWorkspaceRoot: boolean;
  rootTurboConfig: TurboConfig | null;
  allPackageDetails: AllPackageDetails;
  setSelectedPackageName: (packageName: string) => void;
}>({
  selectedPackageName: '',
  selectedPackageConfigType: 'none',
  isWorkspaceRoot: false,
  rootTurboConfig: null,
  allPackageDetails: [],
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

  // Query all package details to compute issues
  const { data: allDetails } = useLiveQuery(
    (q) =>
      q.from({ details: detailsCollection }).select(({ details }) => ({
        ...details,
      })),
    [],
  );

  const [selectedPackageName, setSelectedPackageName] = useState<string>('');

  const selectedPackage = packages?.find((p) => p.name === selectedPackageName);
  const selectedPackageConfigType = selectedPackage?.configType ?? 'none';
  const isWorkspaceRoot = selectedPackage?.isWorkspaceRoot ?? false;

  // Get root package details for turbo config inheritance comparison
  const rootPackage = packages?.find((p) => p.isWorkspaceRoot);
  const rootDetails = allDetails?.find(
    (d) => d.packageJson.name === rootPackage?.name,
  );
  const rootTurboConfig = (rootDetails?.turboConfig as TurboConfig) ?? null;

  // Compute all package details for GlobalProblemsPanel
  const allPackageDetails: AllPackageDetails = useMemo(() => {
    if (!(packages && allDetails)) return [];

    return packages.map((pkg) => {
      const details = allDetails.find((d) => d.packageJson.name === pkg.name);
      return {
        packageJson: {
          name: pkg.name,
          scripts:
            (details?.packageJson.scripts as Record<string, string>) ?? {},
        },
        turboConfig: (details?.turboConfig as TurboConfig) ?? null,
        isWorkspaceRoot: pkg.isWorkspaceRoot,
      };
    });
  }, [packages, allDetails]);

  // Compute issues for all packages
  const packagesWithIssues: Array<PackageWithIssues> = useMemo(() => {
    if (!(packages && allDetails)) return [];

    return packages.map((pkg) => {
      const details = allDetails.find((d) => d.packageJson.name === pkg.name);
      if (!details) {
        return { ...pkg, errorCount: 0, warningCount: 0 };
      }

      const issues = collectAllIssues(
        (details.packageJson.scripts as Record<string, string>) ?? {},
        details.turboConfig as TurboConfig | null,
        rootTurboConfig,
        pkg.isWorkspaceRoot,
      );

      const errorCount = issues.filter((i) => i.severity === 'error').length;
      const warningCount = issues.filter(
        (i) => i.severity === 'warning',
      ).length;

      return { ...pkg, errorCount, warningCount };
    });
  }, [packages, allDetails, rootTurboConfig]);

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
        isWorkspaceRoot,
        rootTurboConfig,
        allPackageDetails,
        setSelectedPackageName,
      }}
    >
      <div className='rounded-lg border border-border bg-card'>
        <div className='flex items-center justify-between border-border border-b px-4 py-3'>
          <div>
            <h2 className='font-semibold text-lg'>Package Configuration</h2>
            <p className='text-muted-foreground text-sm'>
              Edit scripts and turbo tasks for selected package
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <PackageSelector packages={packagesWithIssues} />
            {selectedPackageName && !isWorkspaceRoot && (
              <QuickActions
                configType={selectedPackageConfigType}
                onConvertToJsonc={handleConvertToJsonc}
                packageName={selectedPackageName}
              />
            )}
          </div>
        </div>

        <div className='p-4'>
          <ConfigFormUi />
        </div>
      </div>

      {/* Global Problems Panel */}
      <GlobalProblemsPanel
        allPackageDetails={allPackageDetails}
        onSelectPackage={setSelectedPackageName}
        rootTurboConfig={rootTurboConfig}
        selectedPackageName={selectedPackageName}
      />
    </PackageConfigSectionContext.Provider>
  );
}

type PackageWithIssues = {
  name: string;
  path: string;
  configType: string;
  isWorkspaceRoot: boolean;
  errorCount: number;
  warningCount: number;
};

type PackageSelectorProps = {
  packages: Array<PackageWithIssues>;
};

function PackageSelector({ packages }: PackageSelectorProps) {
  const { selectedPackageName, setSelectedPackageName } = useContext(
    PackageConfigSectionContext,
  );

  return (
    <Select onValueChange={setSelectedPackageName} value={selectedPackageName}>
      <SelectTrigger aria-label='Select package' className='w-[280px]'>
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
              {pkg.errorCount > 0 && (
                <span
                  className='size-2 rounded-full bg-red-500'
                  title={`${pkg.errorCount} error(s)`}
                />
              )}
              {pkg.errorCount === 0 && pkg.warningCount > 0 && (
                <span
                  className='size-2 rounded-full bg-amber-500'
                  title={`${pkg.warningCount} warning(s)`}
                />
              )}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
                <span className='inline-flex'>
                  <TabsTrigger value='turbo.json'>turbo.json</TabsTrigger>
                </span>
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
              <span className='inline-flex'>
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

  const { rootTurboConfig } = useContext(PackageConfigSectionContext);

  // Analyze scripts for task matching
  const scriptInfos = useMemo(() => {
    const scripts = details?.packageJson.scripts ?? {};
    const localTurboConfig = details?.turboConfig as TurboConfig | null;

    return analyzeScriptTasks(scripts, localTurboConfig, rootTurboConfig);
  }, [details?.packageJson.scripts, details?.turboConfig, rootTurboConfig]);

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
  const { selectedPackageName } = useContext(PackageConfigSectionContext);
  const [details] = useSelectedPackageDetails();
  const { selectedPackageConfigType, isWorkspaceRoot, rootTurboConfig } =
    useContext(PackageConfigSectionContext);

  // Mutation for updating turbo config
  const [mutateTurbo, pendingTurbo] = usePacedMutationsWithPending<
    { taskName: string; field: keyof TurboTask; value: unknown },
    typeof PackageDetailsResponseSchema.Type
  >({
    onMutate: ({ taskName, field, value }) => {
      detailsCollection.update(selectedPackageName, (draft) => {
        if (!draft.turboConfig?.tasks) return;
        const task = draft.turboConfig.tasks[taskName];
        if (task) {
          (task as Record<string, unknown>)[field] = value;
        }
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

  // Check for turbo config issues
  const configIssues = useMemo(() => {
    if (!details?.turboConfig) return [];
    return checkTurboConfigIssues(
      details.turboConfig as TurboConfig,
      isWorkspaceRoot,
    );
  }, [details?.turboConfig, isWorkspaceRoot]);

  // Analyze tasks for color coding
  const taskInfos = useMemo(() => {
    const localConfig = details?.turboConfig as TurboConfig | null;
    return analyzeTurboTasks(localConfig, rootTurboConfig, isWorkspaceRoot);
  }, [details?.turboConfig, rootTurboConfig, isWorkspaceRoot]);

  const handleTaskChange = (
    taskName: string,
    field: keyof TurboTask,
    value: unknown,
  ) => {
    mutateTurbo({ taskName, field, value });
  };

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

  const turboConfig = details.turboConfig as TurboConfig | null;
  const extendsConfig = turboConfig?.extends ?? [];

  return (
    <div className='space-y-4'>
      {/* Show config issues/warnings */}
      {configIssues.length > 0 && (
        <div className='space-y-2'>
          {configIssues.map((issue) => (
            <div
              className={`flex items-start gap-3 rounded-lg border p-4 ${
                issue.severity === 'error'
                  ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30'
                  : 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
              }`}
              key={issue.type}
            >
              <AlertTriangle
                className={`mt-0.5 size-5 shrink-0 ${
                  issue.severity === 'error'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div>
                <p
                  className={`font-medium text-sm ${
                    issue.severity === 'error'
                      ? 'text-red-800 dark:text-red-200'
                      : 'text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {issue.severity === 'error' ? 'Error' : 'Warning'}:{' '}
                  {issue.type === 'missingExtends'
                    ? 'Missing extends'
                    : 'Invalid extends'}
                </p>
                <p
                  className={`mt-1 text-sm ${
                    issue.severity === 'error'
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {issue.message}
                </p>
                {issue.type === 'missingExtends' && (
                  <code className='mt-2 block rounded bg-slate-100 px-2 py-1 font-mono text-xs dark:bg-slate-800'>
                    {'"extends": ["//"]'}
                  </code>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className='flex items-center justify-between'>
        <h3 className='font-medium'>Configuration</h3>
        <div className='flex items-center gap-2'>
          {pendingTurbo && (
            <div className='flex items-center gap-2 text-muted-foreground text-sm'>
              <Loader2 className='size-4 animate-spin' />
              Saving...
            </div>
          )}
          <span className='text-muted-foreground text-sm'>
            {selectedPackageConfigType === 'jsonc'
              ? 'turbo.jsonc'
              : 'turbo.json'}
          </span>
        </div>
      </div>

      {/* Show extends status */}
      {!isWorkspaceRoot && (
        <div className='rounded-lg border border-border bg-muted/30 p-3'>
          <div className='flex items-center gap-2'>
            <span className='font-medium text-sm'>extends:</span>
            {extendsConfig.length > 0 ? (
              <code className='rounded bg-emerald-100 px-2 py-0.5 font-mono text-emerald-800 text-xs dark:bg-emerald-900 dark:text-emerald-200'>
                {JSON.stringify(extendsConfig)}
              </code>
            ) : (
              <span className='text-muted-foreground text-sm italic'>
                not set
              </span>
            )}
          </div>
        </div>
      )}

      <div className='flex items-center justify-between'>
        <h4 className='font-medium text-sm'>Tasks</h4>
      </div>

      <TurboTaskColorLegend />

      {taskInfos.length > 0 ? (
        <div className='space-y-3'>
          {taskInfos.map((info) => (
            <TurboTaskRow
              hideBadge={isWorkspaceRoot}
              info={info}
              key={info.taskName}
              onTaskChange={handleTaskChange}
            />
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
