import type {
  CollectionConfig,
  UpdateMutationFnParams,
  UtilsRecord,
} from '@tanstack/db';
import {
  type QueryCollectionConfig,
  type QueryCollectionUtils,
  queryCollectionOptions,
} from '@tanstack/query-db-collection';
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from '@tanstack/react-query';
import type { Effect, ManagedRuntime } from 'effect';
import type {
  EffectQuery,
  EffectQueryDefinedInitialDataOptionsResult,
  EffectQueryUnusedSkipTokenOptionsResult,
  InferQueryErrorResult,
} from 'effect-query';

/**
 * Configuration for creating an Effect-powered Query with optional TanStack DB collection.
 *
 * This creates a two-tier caching setup:
 * 1. Primary query: Fetches raw data from the API, cached at `queryKey`
 * 2. Collection query: Uses `ensureQueryData` on the primary query, then selects items
 *
 * This ensures:
 * - Only ONE network request (via the primary query)
 * - Metadata (like packageManager) is preserved in the primary cache
 * - Collection has its own cache key, so direct writes don't corrupt metadata
 *
 * @template TItem - The type of items stored in the collection
 * @template TQueryFnData - The raw data type returned by the Effect
 * @template TError - The Effect error type (must have _tag for discriminated unions)
 * @template TRequirements - The Effect requirements/dependencies
 * @template TQueryKey - The query key type for the primary query
 * @template TKey - The type of item keys (string | number)
 */
export type EffectQueryWithCollectionConfig<
  TItem extends object,
  TQueryFnData,
  TError extends { _tag: string },
  TRequirements,
  TQueryKey extends QueryKey,
  TKey extends string | number,
> = {
  /** The effect-query instance created from createEffectQueryFromManagedRuntime */
  eq: EffectQuery<TRequirements>;
  /** The managed runtime to execute Effects (same one used to create eq) */
  runtime: ManagedRuntime.ManagedRuntime<TRequirements, never>;
  /** The query key for the PRIMARY query (stores raw API response with metadata) */
  queryKey: TQueryKey;
  /** Effect-returning function that fetches data from the server */
  queryFn: (
    context: QueryFunctionContext<TQueryKey>,
  ) => Effect.Effect<TQueryFnData, TError, TRequirements>;
  /** Function that extracts array items from the query response for the collection */
  selectItems: (data: TQueryFnData) => Array<TItem>;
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
  /** Handler for update mutations */
  onUpdate?: (
    params: UpdateMutationFnParams<TItem, TKey, UtilsRecord>,
  ) => Effect.Effect<void, TError, TRequirements>;
};

/**
 * The return type of effectQueryWithCollection.
 */
export type EffectQueryWithCollectionResult<
  TItem extends object,
  TQueryFnData,
  TError extends { _tag: string },
  TKey extends string | number,
> = {
  /**
   * Query options for the PRIMARY query.
   * This fetches and caches the raw API response (including metadata).
   * Use this with useQuery() to access metadata like packageManager.
   */
  primaryQueryOptions:
    | EffectQueryUnusedSkipTokenOptionsResult<
        TQueryFnData,
        TError,
        TQueryFnData
      >
    | EffectQueryDefinedInitialDataOptionsResult<
        TQueryFnData,
        TError,
        TQueryFnData
      >;

  /**
   * Collection options for TanStack DB.
   * Uses a derived cache key and reads from the primary query via ensureQueryData.
   * Pass this to createCollection().
   */
  collectionOptions: CollectionConfig<
    TItem,
    TKey,
    never,
    QueryCollectionUtils<TItem, TKey, TItem, InferQueryErrorResult<TError>>
  > & {
    schema?: never;
    utils: QueryCollectionUtils<
      TItem,
      TKey,
      TItem,
      InferQueryErrorResult<TError>
    >;
  };

  /**
   * The derived query key used by the collection.
   * Format: [...primaryQueryKey, 'collection']
   */
  collectionQueryKey: readonly [...QueryKey, 'collection'];
};

/**
 * Creates query options and collection options that share data efficiently.
 *
 * Architecture:
 * - Primary query: `queryKey` → Fetches from API, stores full response with metadata
 * - Collection: `[...queryKey, 'collection']` → Reads from primary via ensureQueryData
 *
 * This ensures:
 * - Only ONE network request
 * - Metadata preserved in primary cache (not corrupted by collection direct writes)
 * - Collection can use direct writes without side effects
 *
 * @example
 * ```typescript
 * const {
 *   primaryQueryOptions,
 *   collectionOptions,
 * } = effectQueryWithCollection({
 *   eq,
 *   runtime: clientManagedRuntime,
 *   queryKey: ['packages'] as const,
 *   queryFn: () => Effect.gen(function* () {
 *     const api = yield* ApiClient;
 *     return yield* api.packages.ListPackages();
 *   }),
 *   selectItems: (data) => [...data.packages.items],
 *   getKey: (item) => item.name,
 *   queryClient,
 * });
 *
 * // Use primaryQueryOptions to access metadata
 * const { data } = useQuery(primaryQueryOptions);
 * console.log(data?.packageManager);
 *
 * // Use collectionOptions for TanStack DB
 * const packagesCollection = createCollection(collectionOptions);
 * ```
 */
export function effectQueryWithCollection<
  TItem extends object,
  TQueryFnData,
  TError extends { _tag: string },
  TRequirements,
  TQueryKey extends QueryKey,
  TKey extends string | number,
>(
  config: EffectQueryWithCollectionConfig<
    TItem,
    TQueryFnData,
    TError,
    TRequirements,
    TQueryKey,
    TKey
  >,
): EffectQueryWithCollectionResult<TItem, TQueryFnData, TError, TKey> {
  const {
    eq,
    queryKey,
    runtime,
    queryFn: effectQueryFn,
    selectItems,
    getKey,
    queryClient,
    enabled,
    refetchInterval,
    retry,
    retryDelay,
    staleTime,
    meta,
    onUpdate,
  } = config;

  // Create the PRIMARY query options using effect-query
  // This is the source of truth - fetches from API and caches full response
  const primaryQueryOptions = eq.queryOptions({
    queryKey: queryKey as QueryKey,
    queryFn: effectQueryFn as (
      context: QueryFunctionContext<QueryKey>,
    ) => Effect.Effect<TQueryFnData, TError, TRequirements>,
  });

  // Derive the collection's query key from the primary key
  const collectionQueryKey = [...queryKey, 'collection'] as const;

  // Collection's queryFn reads from the primary query cache via ensureQueryData
  // This triggers the primary query if not cached, ensuring only 1 network request
  const collectionQueryFn = async (
    _context: QueryFunctionContext<QueryKey>,
  ): Promise<Array<TItem>> => {
    // ensureQueryData will:
    // 1. Return cached data if fresh
    // 2. Trigger a fetch if stale/missing (using primaryQueryOptions)
    const rawData = await queryClient.ensureQueryData(
      primaryQueryOptions as Parameters<typeof queryClient.ensureQueryData>[0],
    );
    return selectItems(rawData as TQueryFnData);
  };

  // Build the collection config
  const collectionConfig: QueryCollectionConfig<
    TItem,
    typeof collectionQueryFn,
    InferQueryErrorResult<TError>,
    QueryKey,
    TKey
  > = {
    queryKey: collectionQueryKey as unknown as QueryKey,
    queryFn: collectionQueryFn,
    getKey,
    queryClient,
  };

  // Add optional properties only if defined
  if (enabled !== undefined) collectionConfig.enabled = enabled;
  if (refetchInterval !== undefined)
    collectionConfig.refetchInterval = refetchInterval;
  if (retry !== undefined) collectionConfig.retry = retry;
  if (retryDelay !== undefined) collectionConfig.retryDelay = retryDelay;
  if (staleTime !== undefined) collectionConfig.staleTime = staleTime;
  if (meta !== undefined) collectionConfig.meta = meta;
  if (onUpdate !== undefined) {
    collectionConfig.onUpdate = async (params) =>
      runtime.runPromise(onUpdate(params));
  }

  return {
    primaryQueryOptions: primaryQueryOptions as EffectQueryWithCollectionResult<
      TItem,
      TQueryFnData,
      TError,
      TKey
    >['primaryQueryOptions'],
    collectionOptions: queryCollectionOptions(
      collectionConfig,
    ) as unknown as EffectQueryWithCollectionResult<
      TItem,
      TQueryFnData,
      TError,
      TKey
    >['collectionOptions'],
    collectionQueryKey,
  };
}

// Re-export for backwards compatibility and simpler use cases
// where you don't need separate metadata access
export { effectQueryWithCollection as effectQueryCollectionOptions };
