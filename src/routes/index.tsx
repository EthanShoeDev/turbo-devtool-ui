import { debounceStrategy, usePacedMutations } from '@tanstack/react-db';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { detailsCollection } from '@/services/client-runtime';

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
//   const { data: packages } = useLiveQuery((q) =>
//     q.from({ pkg: packagesCollection }).select(({ pkg }) => ({
//       ...pkg,
//     })),
//   );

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

function PackageConfigSection() {
  return (
    <PageSection>
      <PackageConfigTips />
      <ConfigFormUi />
    </PageSection>
  );
}

function PackageConfigTips() {
  return (
    <TipsContainer>
      <Card>
        <CardHeader>Package Config Tips</CardHeader>
        <CardContent>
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
  //https://tanstack.com/db/latest/docs/guides/mutations#debounce-strategy

  const mutate = usePacedMutations<{ scriptName: string; value: string }>({
    onMutate: ({ scriptName, value }) => {
      // Apply optimistic update immediately
      detailsCollection.update('todo-pkg-name', (draft) => {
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

  const dummyData = {
    dev: 'bun run dev',
    build: 'bun run build',
    start: 'bun run start',
    test: 'bun run test',
    lint: 'bun run lint',
    format: 'bun run format',
    commit: 'bun run commit',
    push: 'bun run push',
    pull: 'bun run pull',
  };

  const pending = lastTx?.isPersisted.isPending();

  return (
    <div>
      {pending && <div>Saving...</div>}
      {Object.entries(dummyData).map(([scriptName, value]) => (
        <div key={scriptName}>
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
      ))}
    </div>
  );
}

function TurboJsonForm() {
  return <div>TurboJsonForm</div>;
}

function PageSection({ children }: { children: React.ReactNode }) {
  return <div className='flex gap-4'>{children}</div>;
}
