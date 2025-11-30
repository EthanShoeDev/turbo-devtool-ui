import { FetchHttpClient, HttpApiClient } from '@effect/platform';
import {
  createCollection,
  parseLoadSubsetOptions,
  type TransactionWithMutations,
} from '@tanstack/react-db';
import type { QueryFunctionContext, QueryKey } from '@tanstack/react-query';
import { Effect, ManagedRuntime } from 'effect';
import { createEffectQueryFromManagedRuntime } from 'effect-query';
import { getContext } from '@/integrations/tanstack-query/root-provider';
import {
  ApiHttpApiContract,
  type ListPackagesResponseSchema,
  type PackageDetailsResponseSchema,
  type PackageItemSchema,
} from '@/services/api-contract';
import { effectQueryWithCollection } from '@/services/effect-query-collection';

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

// Type aliases for cleaner code
type PackageItem = typeof PackageItemSchema.Type;
type ListPackagesResponse = typeof ListPackagesResponseSchema.Type;
type PackageDetails = typeof PackageDetailsResponseSchema.Type;

const listPackagesEffect = Effect.gen(function* () {
  const api = yield* ApiClient;
  return yield* api.packages.ListPackages();
});

// Create packages query and collection with shared data
// - primaryQueryOptions: Access full API response (including packageManager, path)
// - collectionOptions: TanStack DB collection of package items
// Only ONE network request - collection reads from primary cache via ensureQueryData
const {
  primaryQueryOptions: packagesQueryOptions,
  collectionOptions: packagesCollectionOptions,
} = effectQueryWithCollection<
  PackageItem,
  ListPackagesResponse,
  { _tag: string },
  ApiClient,
  typeof packagesQueryKey,
  string
>({
  eq,
  runtime: clientManagedRuntime,
  queryKey: packagesQueryKey,
  queryFn: () => listPackagesEffect,
  selectItems: (data) => [...data.packages.items],
  getKey: (item) => item.name,
  queryClient,
});

// Export for use with useQuery() to access workspace metadata
// This reads from the same cache as packagesCollection, no extra request
export { packagesQueryOptions };

const urlEncode = (str: string) => encodeURIComponent(str);

// https://tanstack.com/db/latest/docs/collections/query-collection
// Create collection with effect-query integration for proper abort signal and error handling
export const packagesCollection = createCollection(packagesCollectionOptions);

export const persistPackageDetailsUpdate = (
  transaction: TransactionWithMutations<PackageDetails, 'update'>,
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

const detailsQueryKey = ['details'] as const;

const { collectionOptions: detailsCollectionOptions } =
  effectQueryWithCollection<
    PackageDetails,
    Array<PackageDetails>,
    { _tag: string },
    ApiClient,
    typeof detailsQueryKey,
    string
  >({
    eq,
    runtime: clientManagedRuntime,
    queryKey: detailsQueryKey,
    queryFn: (ctx: QueryFunctionContext<QueryKey>) =>
      Effect.gen(function* () {
        const api = yield* ApiClient;
        const { client: qc, meta } = ctx;
        const options = parseLoadSubsetOptions(meta?.loadSubsetOptions);
        yield* Effect.log('detailsCollection parseLoadSubsetOptions', options);

        // Get packages from the packages query cache (no extra network request)
        const packagesData = (yield* Effect.tryPromise({
          try: () =>
            qc.ensureQueryData(
              packagesQueryOptions as Parameters<typeof qc.ensureQueryData>[0],
            ),
          catch: () => Effect.die('Failed to ensure packages query data'),
        })) as ListPackagesResponse;

        // Fetch details for each package
        const details = yield* Effect.all(
          packagesData.packages.items.map((p) =>
            api.packages.GetPackageDetails({
              path: {
                packageName: urlEncode(p.name),
              },
            }),
          ),
        );
        return details;
      }).pipe(Effect.orDie),
    selectItems: (data) => data,
    getKey: (item) => item.packageJson.name,
    onUpdate: ({ transaction }) =>
      persistPackageDetailsUpdate(
        transaction as TransactionWithMutations<PackageDetails, 'update'>,
      ),
    queryClient,
  });

export const detailsCollection = createCollection(detailsCollectionOptions);

// Filesystem API functions
export const listDirectoryQueryKey = (path: string) =>
  ['fs', 'list', path] as const;

export const listDirectoryEffect = (path: string) =>
  Effect.gen(function* () {
    const api = yield* ApiClient;
    return yield* api.filesystem.ListDirectory({
      urlParams: { path },
    });
  });

export const listDirectoryQueryOptions = (path: string) =>
  eq.queryOptions({
    queryKey: listDirectoryQueryKey(path),
    queryFn: () => listDirectoryEffect(path),
    staleTime: 30_000, // Cache for 30 seconds
  });

export const setWorkingDirectoryEffect = (path: string) =>
  Effect.gen(function* () {
    const api = yield* ApiClient;
    return yield* api.filesystem.SetWorkingDirectory({
      payload: { path },
    });
  });
