import {
  debounceStrategy,
  eq,
  type PacedMutationsConfig,
  type Transaction,
  type TransactionWithMutations,
  useLiveQuery,
  usePacedMutations,
} from '@tanstack/react-db';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PackageDetailsResponseSchema } from '@/services/api-contract';
import {
  clientManagedRuntime,
  detailsCollection,
  packagesCollection,
  persistPackageDetailsUpdate,
} from '@/services/client-runtime';

export const Route = createFileRoute('/')({ component: App });

function App() {
  return (
    <div className='flex flex-col gap-4'>
      {/* TODO: Fix Tanstack DB SSR */}
      <ClientOnly>
        <RootConfigSection />
        <PackageConfigSection />
      </ClientOnly>
    </div>
  );
}

function RootConfigSection() {
  return (
    <PageSection>
      <RootConfigTips />
      <ConfigFormUi />
    </PageSection>
  );
}

function RootConfigTips() {
  return (
    <TipsContainer>
      <Card>
        <CardHeader>Root Config Tips</CardHeader>
        <CardContent>
          The root turbo config has two important responsibilities:
          <ul>
            <li>
              Define preset tasks configurations that packages will inherit
              from.
            </li>
            <li>
              Define any root specific tasks that you want to link to any other
              turbo recipe.
            </li>
          </ul>
        </CardContent>
      </Card>
    </TipsContainer>
  );
}

const PackageConfigSectionContext = createContext<{
  selectedPackageName: string;
  setSelectedPackageName: (packageName: string) => void;
}>({
  selectedPackageName: '',
  setSelectedPackageName: (packageName: string) => {
    console.log('setSelectedPackageName', packageName);
  },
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
  const [selectedPackageName, setSelectedPackageName] = useState<string>('');
  return (
    <PackageConfigSectionContext.Provider
      value={{ selectedPackageName, setSelectedPackageName }}
    >
      <PageSection>
        <PackageConfigTips />
        <ConfigFormUi />
      </PageSection>
    </PackageConfigSectionContext.Provider>
  );
}

function PackageConfigTips() {
  return (
    <TipsContainer>
      <Card>
        <CardHeader>Package Config Tips</CardHeader>
        <CardContent>
          <PackageSelector />
          The package config does not need to define a turbo config at all. If
          it does, it should:
          <ul>
            <li>Extend the root turbo config.</li>
            <li>Override any of the root defaults.</li>
            <li>
              Define any package specific tasks that you want to link to any
              other turbo recipe.
            </li>
          </ul>
        </CardContent>
      </Card>
    </TipsContainer>
  );
}

function PackageSelector() {
  const { data: packages } = useLiveQuery((q) =>
    q.from({ pkg: packagesCollection }).select(({ pkg }) => ({
      ...pkg,
    })),
  );

  const { selectedPackageName, setSelectedPackageName } = useContext(
    PackageConfigSectionContext,
  );

  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    const firstPackageName = packages?.[0]?.name;
    if (initialized || !firstPackageName) return;
    setInitialized(true);
    setSelectedPackageName(firstPackageName);
  }, [initialized, packages, setSelectedPackageName]);

  return (
    <Select onValueChange={setSelectedPackageName} value={selectedPackageName}>
      <SelectTrigger>
        <SelectValue placeholder='Select a package' />
      </SelectTrigger>
      <SelectContent>
        {packages?.map((pkg) => (
          <SelectItem key={pkg.name} value={pkg.name}>
            {pkg.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ConfigFormUi() {
  return (
    <Tabs className='flex-1' defaultValue='package.json'>
      <TabsList>
        <TabsTrigger value='package.json'>package.json</TabsTrigger>
        <TabsTrigger value='turbo.json'>turbo.json</TabsTrigger>
      </TabsList>
      <TabsContent value='package.json'>
        <PackageJsonForm />
      </TabsContent>
      <TabsContent value='turbo.json'>
        <TurboJsonForm />
      </TabsContent>
    </Tabs>
  );
}

function TipsContainer({ children }: { children: React.ReactNode }) {
  return <div className='flex-1 flex-col gap-4'>{children}</div>;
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

  const handleChange = (scriptName: string, value: string) => {
    mutate({ scriptName, value });
  };

  return (
    <div>
      {pending && <div>Saving...</div>}
      <div className='flex flex-col gap-2'>
        {Object.entries(details?.packageJson.scripts ?? {}).map(
          ([scriptName, value]) => (
            <div className='flex gap-2' key={scriptName}>
              <Input
                onChange={(e) => handleChange(scriptName, e.target.value)}
                type='text'
                value={scriptName}
              />
              <span>:</span>
              <Input
                onChange={(e) => handleChange(scriptName, e.target.value)}
                type='text'
                value={value}
              />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function TurboJsonForm() {
  return <div>TurboJsonForm</div>;
}

function PageSection({ children }: { children: React.ReactNode }) {
  return <div className='flex gap-4'>{children}</div>;
}
