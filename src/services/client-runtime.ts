import { FetchHttpClient, HttpApiClient } from '@effect/platform';
import { createCollection, parseLoadSubsetOptions } from '@tanstack/react-db';
import { Effect, ManagedRuntime } from 'effect';
import { createEffectQueryFromManagedRuntime } from 'effect-query';
import { getContext } from '@/integrations/tanstack-query/root-provider';
import { ApiHttpApiContract } from '@/services/api-contract';
import { effectQueryCollectionOptions } from '@/services/effect-query-collection';

export class ApiClient extends Effect.Service<ApiClient>()(
  'Listening/ApiClient',
  {
    dependencies: [FetchHttpClient.layer],
    effect: HttpApiClient.make(ApiHttpApiContract, {
      baseUrl: 'http://localhost:3000',
    }),
  },
) {}

const managedRuntime = ManagedRuntime.make(ApiClient.Default);
export const eq = createEffectQueryFromManagedRuntime(managedRuntime);

const { queryClient } = getContext();

export const packagesQueryKey = ['packages'] as const;

const listPackagesEffect = Effect.gen(function* () {
  const api = yield* ApiClient;
  return yield* api.packages.ListPackages();
});

const listPackagesQuery = eq.queryOptions({
  queryKey: packagesQueryKey,
  queryFn: () => listPackagesEffect,
});

// https://tanstack.com/db/latest/docs/collections/query-collection
// Create collection with effect-query integration for proper abort signal and error handling
export const packagesCollection = createCollection(
  effectQueryCollectionOptions({
    eq,
    queryKey: listPackagesQuery.queryKey,
    queryFn: () => listPackagesEffect,
    select: (data) => [...data.packages.items],
    getKey: (item) => item.name,
    queryClient,
  }),
);

export const detailsCollection = createCollection(
  effectQueryCollectionOptions({
    eq,
    queryKey: ['details'] as const,
    queryFn: (ctx) =>
      Effect.gen(function* () {
        const api = yield* ApiClient;
        const { client: queryClient, meta } = ctx;
        const options = parseLoadSubsetOptions(meta?.loadSubsetOptions);
        yield* Effect.log('detailsCollection parseLoadSubsetOptions', options);

        const packages = yield* Effect.tryPromise({
          try: () => queryClient.ensureQueryData(listPackagesQuery),
          catch: () => Effect.die('Failed to ensure query data'),
        });

        const details = yield* Effect.all(
          packages.packages.items.map((p) =>
            api.packages.GetPackageDetails({
              path: {
                packageName: p.name,
              },
            }),
          ),
        );
        return details;
      }).pipe(Effect.orDie),
    select: (data) => data,
    getKey: (item) => item.packageJson.name,
    queryClient,
  }),
);
