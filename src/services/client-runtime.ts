import { FetchHttpClient, HttpApiClient } from '@effect/platform';
import {
  createCollection,
  parseLoadSubsetOptions,
  type TransactionWithMutations,
} from '@tanstack/react-db';
import { Effect, ManagedRuntime } from 'effect';
import { createEffectQueryFromManagedRuntime } from 'effect-query';
import { getContext } from '@/integrations/tanstack-query/root-provider';
import {
  ApiHttpApiContract,
  type PackageDetailsResponseSchema,
} from '@/services/api-contract';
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

export const clientManagedRuntime = ManagedRuntime.make(ApiClient.Default);
export const eq = createEffectQueryFromManagedRuntime(clientManagedRuntime);

const { queryClient } = getContext();

export const packagesQueryKey = ['packages'] as const;

const listPackagesEffect = Effect.gen(function* () {
  const api = yield* ApiClient;
  return yield* api.packages.ListPackages();
});

const {
  collectionOptions: packagesCollectionOptions,
  queryOptions: packagesQueryOptions,
} = effectQueryCollectionOptions({
  eq,
  runtime: clientManagedRuntime,
  queryKey: packagesQueryKey,
  queryFn: () => listPackagesEffect,
  select: (data) => [...data.packages.items],
  getKey: (item) => item.name,
  queryClient,
});

const urlEncode = (str: string) => encodeURIComponent(str);

// https://tanstack.com/db/latest/docs/collections/query-collection
// Create collection with effect-query integration for proper abort signal and error handling
export const packagesCollection = createCollection(packagesCollectionOptions);

export const persistPackageDetailsUpdate = (
  transaction: TransactionWithMutations<
    typeof PackageDetailsResponseSchema.Type,
    'update'
  >,
) =>
  Effect.gen(function* () {
    yield* Effect.log('Persisting package detail updates');
    const api = yield* ApiClient;
    const responses = yield* Effect.all(
      transaction.mutations.map((mutation) =>
        Effect.gen(function* () {
          return yield* api.packages.UpdatePackageDetails({
            path: {
              packageName: urlEncode(mutation.original.packageJson.name),
            },
            payload: {
              packageJsonScripts: mutation.changes.packageJson?.scripts,
              turboConfig: mutation.changes.turboConfig ?? undefined,
            },
          });
        }),
      ),
    );

    // Sync the server response directly to the collection (no extra request!)
    detailsCollection.utils.writeBatch(() => {
      for (const response of responses) {
        detailsCollection.utils.writeUpdate(response);
      }
    });
  });

const { collectionOptions: detailsCollectionOptions } =
  effectQueryCollectionOptions({
    eq,
    runtime: clientManagedRuntime,
    queryKey: ['details'] as const,
    queryFn: (ctx) =>
      Effect.gen(function* () {
        const api = yield* ApiClient;
        const { client: queryClient, meta } = ctx;
        const options = parseLoadSubsetOptions(meta?.loadSubsetOptions);
        yield* Effect.log('detailsCollection parseLoadSubsetOptions', options);

        const packages = yield* Effect.tryPromise({
          try: () => queryClient.ensureQueryData(packagesQueryOptions),
          catch: () => Effect.die('Failed to ensure query data'),
        });

        const details = yield* Effect.all(
          packages.map((p) =>
            api.packages.GetPackageDetails({
              path: {
                packageName: urlEncode(p.name),
              },
            }),
          ),
        );
        return details;
      }).pipe(Effect.orDie),
    select: (data) => data,
    getKey: (item) => item.packageJson.name,
    onUpdate: ({ transaction }) => persistPackageDetailsUpdate(transaction),
    queryClient,
  });

export const detailsCollection = createCollection(detailsCollectionOptions);
