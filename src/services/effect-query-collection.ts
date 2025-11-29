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
  /** The managed runtime to execute Effects (same one used to create eq) */
  runtime: ManagedRuntime.ManagedRuntime<TRequirements, never>;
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
 * The return type of effectQueryCollectionOptions.
 * Provides a CollectionConfig with proper typing for Effect errors.
 */
export type EffectQueryCollectionResult<
  TItem extends object,
  TError extends { _tag: string },
  TKey extends string | number,
> = CollectionConfig<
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
  > & {
    onUpdate?: (
      params: UpdateMutationFnParams<TItem, TKey, UtilsRecord>,
    ) => Effect.Effect<void, TError, TRequirements>;
  },
): {
  collectionOptions: EffectQueryCollectionResult<TItem, TError, TKey>;
  // queryOptions:
  //   | EffectQueryUnusedSkipTokenOptionsResult<
  //       TQueryFnData,
  //       TError,
  //       TQueryFnData
  //     >
  //   | EffectQueryDefinedInitialDataOptionsResult<
  //       TQueryFnData,
  //       TError,
  //       TQueryFnData
  //     >;
  queryOptions:
    | EffectQueryUnusedSkipTokenOptionsResult<
        Array<TItem>,
        TError,
        Array<TItem>
      >
    | EffectQueryDefinedInitialDataOptionsResult<
        Array<TItem>,
        TError,
        Array<TItem>
      >;
} {
  const {
    eq,
    queryKey,
    runtime,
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
    onUpdate,
  } = config;

  // Use effect-query to wrap the Effect, getting proper abort signal handling
  // and error wrapping (EffectQueryFailure | EffectQueryDefect).
  // We widen the queryKey type here to satisfy effect-query's generic constraints.
  const wrappedOptions = eq.queryOptions({
    queryKey: queryKey as QueryKey,
    queryFn: effectQueryFn as (
      context: QueryFunctionContext<QueryKey>,
    ) => Effect.Effect<TQueryFnData, TError, TRequirements>,
  });

  // Compose the wrapped queryFn with the select function.
  // This produces a queryFn that returns Promise<TItem[]> directly,
  // which matches what queryCollectionOptions expects.
  const composedQueryFn = async (
    context: QueryFunctionContext<QueryKey>,
  ): Promise<Array<TItem>> => {
    // wrappedOptions.queryFn can return T | Promise<T>, but effect-query
    // always returns Promise in practice for async Effect execution
    const rawData = (await wrappedOptions.queryFn(context)) as TQueryFnData;
    return select(rawData);
  };

  // Build the collection config object
  const collectionConfig: QueryCollectionConfig<
    TItem,
    typeof composedQueryFn,
    InferQueryErrorResult<TError>,
    QueryKey,
    TKey
  > = {
    queryKey,
    queryFn: composedQueryFn,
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
  if (onUpdate !== undefined)
    collectionConfig.onUpdate = async (params) =>
      runtime.runPromise(onUpdate(params));

  // Following effect-query's pattern: use `as unknown as` at the type boundary
  // to bridge between the generic constraints of queryCollectionOptions and our
  // more specific return type. The runtime behavior is correct; this cast is
  // purely to satisfy TypeScript's structural type checking.
  return {
    collectionOptions: queryCollectionOptions(
      collectionConfig,
    ) as unknown as EffectQueryCollectionResult<TItem, TError, TKey>,
    queryOptions: wrappedOptions as unknown as
      | EffectQueryUnusedSkipTokenOptionsResult<
          Array<TItem>,
          TError,
          Array<TItem>
        >
      | EffectQueryDefinedInitialDataOptionsResult<
          Array<TItem>,
          TError,
          Array<TItem>
        >,
  };
}
