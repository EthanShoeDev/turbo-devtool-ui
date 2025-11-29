import { queryCollectionOptions } from '@tanstack/query-db-collection';
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from '@tanstack/react-query';
import type { Effect } from 'effect';
import type { EffectQuery } from 'effect-query';

/**
 * Configuration for creating an Effect-powered Query Collection.
 * This bridges effect-query's Effect-based queryFn with TanStack DB collections.
 *
 * @template TItem - The type of items stored in the collection
 * @template TQueryFnData - The raw data type returned by the Effect
 * @template TError - The Effect error type (must have _tag for discriminated unions)
 * @template TRequirements - The Effect requirements/dependencies
 * @template TQueryKey - The query key type
 * @template TKey - The type of item keys (string | number)
 */
export type EffectQueryCollectionConfig<
  TItem extends object,
  TQueryFnData,
  TError extends { _tag: string },
  TRequirements,
  TQueryKey extends QueryKey,
  TKey extends string | number,
> = {
  /** The effect-query instance created from createEffectQueryFromManagedRuntime */
  eq: EffectQuery<TRequirements>;
  /** The query key used by TanStack Query to identify this query */
  queryKey: TQueryKey;
  /** Effect-returning function that fetches data from the server */
  queryFn: (
    context: QueryFunctionContext<TQueryKey>,
  ) => Effect.Effect<TQueryFnData, TError, TRequirements>;
  /** Function that extracts array items from the query response */
  select: (data: TQueryFnData) => Array<TItem>;
  /** Function to extract a unique key from each item */
  getKey: (item: TItem) => TKey;
  /** The TanStack Query client instance */
  queryClient: QueryClient;
  /** Whether the query should automatically run (default: true) */
  enabled?: boolean;
  /** How often to refetch in milliseconds */
  refetchInterval?: number | false;
  /** Number of retry attempts on failure */
  retry?: boolean | number;
  /** Delay between retries in milliseconds */
  retryDelay?: number | ((attempt: number, error: unknown) => number);
  /** Time in milliseconds after which data is considered stale */
  staleTime?: number;
  /** Metadata to pass to the query */
  meta?: Record<string, unknown>;
};

/**
 * Creates collection options that integrate effect-query with TanStack DB collections.
 *
 * This helper:
 * 1. Uses effect-query to wrap the Effect, providing proper abort signal handling
 * 2. Preserves typed errors (EffectQueryFailure | EffectQueryDefect)
 * 3. Maintains full type inference for the collection items
 *
 * @example
 * ```typescript
 * const packagesCollection = createCollection(
 *   effectQueryCollectionOptions({
 *     eq,
 *     queryKey: ['packages'] as const,
 *     queryFn: () =>
 *       Effect.gen(function* () {
 *         const api = yield* ApiClient;
 *         return yield* api.packages.ListPackages();
 *       }),
 *     select: (data) => [...data.packages.items],
 *     getKey: (item) => item.name,
 *     queryClient,
 *   }),
 * );
 * ```
 */
export function effectQueryCollectionOptions<
  TItem extends object,
  TQueryFnData,
  TError extends { _tag: string },
  TRequirements,
  TQueryKey extends QueryKey,
  TKey extends string | number,
>(
  config: EffectQueryCollectionConfig<
    TItem,
    TQueryFnData,
    TError,
    TRequirements,
    TQueryKey,
    TKey
  >,
) {
  const {
    eq,
    queryKey,
    queryFn: effectQueryFn,
    select,
    getKey,
    queryClient,
    enabled,
    refetchInterval,
    retry,
    retryDelay,
    staleTime,
    meta,
  } = config;

  // Use effect-query to wrap the Effect, getting proper abort signal handling
  // and error wrapping (EffectQueryFailure | EffectQueryDefect)
  const wrappedOptions = eq.queryOptions({
    queryKey,
    queryFn: effectQueryFn,
  });

  // Build config object conditionally to avoid exactOptionalPropertyTypes issues
  const collectionConfig: Parameters<typeof queryCollectionOptions>[0] = {
    queryKey,
    queryFn: wrappedOptions.queryFn,
    select,
    getKey,
    queryClient,
  };

  if (enabled !== undefined) collectionConfig.enabled = enabled;
  if (refetchInterval !== undefined)
    collectionConfig.refetchInterval = refetchInterval;
  if (retry !== undefined) collectionConfig.retry = retry;
  if (retryDelay !== undefined) collectionConfig.retryDelay = retryDelay;
  if (staleTime !== undefined) collectionConfig.staleTime = staleTime;
  if (meta !== undefined) collectionConfig.meta = meta;

  // Create the collection config with the wrapped queryFn
  return queryCollectionOptions(collectionConfig);
}
