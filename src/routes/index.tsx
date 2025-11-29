import {
  debounceStrategy,
  eq,
  useLiveQuery,
  usePacedMutations,
} from '@tanstack/react-db';
import { createFileRoute } from '@tanstack/react-router';
import { createContext, useContext, useState } from 'react';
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
import {
  detailsCollection,
  packagesCollection,
} from '@/services/client-runtime';

export const Route = createFileRoute('/')({ component: App });

function App() {
  return (
    <div className='flex flex-col gap-4'>
      {/* <EffectQueryDemo />
      <EffectQueryPlusTanStackDBDemo /> */}
      <RootConfigSection />
      <PackageConfigSection />
    </div>
  );
}

// function EffectQueryDemo() {
//   const packagesQuery = useQuery(
//     eq.queryOptions({
//       queryKey: ['packages'],
//       queryFn: () =>
//         Effect.gen(function* () {
//           const api = yield* ApiClient;
//           return yield* api.packages.ListPackages();
//         }),
//     }),
//   );

//   return (
//     <div>
//       <h1>Packages</h1>
//       <pre>{JSON.stringify(packagesQuery.data, null, 2)}</pre>
//     </div>
//   );
// }

// function EffectQueryPlusTanStackDBDemo() {
//   // useLiveQuery returns { data, ... } - destructure to get the actual data
// const { data: packages } = useLiveQuery((q) =>
//   q.from({ pkg: packagesCollection }).select(({ pkg }) => ({
//     ...pkg,
//   })),
// );

//   return (
//     <div>
//       <h1>Packages (TanStack DB)</h1>
//       <pre>{JSON.stringify(packages, null, 2)}</pre>
//     </div>
//   );
// }

function RootConfigSection() {
  return (
    <PageSection>
      <ConfigFormUi />
      <RootConfigTips />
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
  const { data: details } = useLiveQuery((q) =>
    q
      .from({ details: detailsCollection })
      .where(({ details }) => eq(details.packageJson.name, selectedPackageName))
      .select(({ details }) => ({
        ...details,
      })),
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

function PackageJsonForm() {
  const [details] = useSelectedPackageDetails();
  //https://tanstack.com/db/latest/docs/guides/mutations#debounce-strategy
  const mutate = usePacedMutations<{ scriptName: string; value: string }>({
    onMutate: ({ scriptName, value }) => {
      // Apply optimistic update immediately
      detailsCollection.update('todo-pkg-name', (draft) => {
        if (!draft.packageJson.scripts) return;
        draft.packageJson.scripts[scriptName] = value;
      });
    },
    mutationFn: ({ transaction }) => {
      // // Persist the final merged state to the backend
      // await api.forms.save(transaction.mutations);
      console.log('TODO: persist pkg json scripts', transaction);
      return Promise.resolve();
    },
    // Wait 500ms after the last change before persisting
    strategy: debounceStrategy({ wait: 500 }),
  });

  const [lastTx, setLastTx] = useState<ReturnType<typeof mutate> | null>(null);
  const handleChange = (scriptName: string, value: string) => {
    const tx = mutate({ scriptName, value });
    setLastTx(tx);
  };

  const pending = lastTx?.isPersisted.isPending();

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
