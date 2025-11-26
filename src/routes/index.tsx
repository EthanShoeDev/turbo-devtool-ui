import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Effect } from 'effect';
import { ApiClient, eq } from '@/services/client-runtime';

export const Route = createFileRoute('/')({ component: App });

function App() {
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
