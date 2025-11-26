import { FetchHttpClient, HttpApiClient } from '@effect/platform';
import { Effect, ManagedRuntime } from 'effect';
import { createEffectQueryFromManagedRuntime } from 'effect-query';
import { ApiHttpApiContract } from '@/services/api-contract';

export class ApiClient extends Effect.Service<ApiClient>()(
  'Listening/ApiClient',
  {
    dependencies: [FetchHttpClient.layer],
    effect: HttpApiClient.make(ApiHttpApiContract, {
      baseUrl: 'http://localhost:3005',
    }),
  },
) {}

const managedRuntime = ManagedRuntime.make(ApiClient.Default);
export const eq = createEffectQueryFromManagedRuntime(managedRuntime);
