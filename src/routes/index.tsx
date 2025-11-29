import { useLiveQuery } from '@tanstack/react-db';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Effect } from 'effect';
import { ApiClient, eq, packagesCollection } from '@/services/client-runtime';

export const Route = createFileRoute('/')({ component: App });

function App() {
  return (
    <>
      <EffectQueryDemo />
      <EffectQueryPlusTanStackDBDemo />
    </>
  );
}

function EffectQueryDemo() {
  const packagesQuery = useQuery(
    eq.queryOptions({
      queryKey: ['packages'],
      queryFn: () =>
        Effect.gen(function* () {
          const api = yield* ApiClient;
          return yield* api.packages.ListPackages();
        }),
    }),
  );

  return (
    <div>
      <h1>Packages</h1>
      <pre>{JSON.stringify(packagesQuery.data, null, 2)}</pre>
    </div>
  );
}

function EffectQueryPlusTanStackDBDemo() {
  // useLiveQuery returns { data, ... } - destructure to get the actual data
  const { data: packages } = useLiveQuery((q) =>
    q.from({ pkg: packagesCollection }).select(({ pkg }) => ({
      ...pkg,
    })),
  );

  return (
    <div>
      <h1>Packages (TanStack DB)</h1>
      <pre>{JSON.stringify(packages, null, 2)}</pre>
    </div>
  );
}
