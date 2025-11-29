import { FetchHttpClient, HttpApiClient } from '@effect/platform';
import { createCollection } from '@tanstack/react-db';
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

// https://tanstack.com/db/latest/docs/collections/query-collection
// Create collection with effect-query integration for proper abort signal and error handling
export const packagesCollection = createCollection(
  effectQueryCollectionOptions({
    eq,
    queryKey: ['packages'] as const,
    queryFn: () =>
      Effect.gen(function* () {
        const api = yield* ApiClient;
        return yield* api.packages.ListPackages();
      }),
    select: (data) => [...data.packages.items],
    getKey: (item) => item.name,
    queryClient: getContext().queryClient,
  }),
);
