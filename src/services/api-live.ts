import {
  Command,
  FileSystem,
  HttpApiBuilder,
  HttpApiScalar,
  HttpApiSwagger,
  HttpServerResponse,
} from '@effect/platform';
import type { BadArgument, SystemError } from '@effect/platform/Error';
import { Effect, Layer, Schema } from 'effect';
import type { ParseError } from 'effect/ParseResult';
import {
  ApiHttpApiContract,
  InternalServerError,
  type ListPackagesResponseSchema,
  TurboLsOutputJsonSchema,
} from '@/services/api-contract';

export const BASE_PREFIX = '/api';

const sharedEndpointErrorMapping = <A, E, R>(
  handlerEffect: Effect.Effect<
    A,
    E | BadArgument | SystemError | ParseError,
    R
  >,
) =>
  handlerEffect.pipe(
    Effect.tapErrorCause((cause) =>
      Effect.logError('Unhandled error in api handler', cause),
    ),
    Effect.catchTag(
      'BadArgument',
      () => new InternalServerError({ message: 'Bad arg' }),
    ),
    Effect.catchTag(
      'SystemError',
      () => new InternalServerError({ message: 'System error' }),
    ),
    Effect.catchTag(
      'ParseError',
      () => new InternalServerError({ message: 'Parse error' }),
    ),
  );

const lsPackages = Effect.gen(function* () {
  yield* Effect.log('Listing packages');
  const fs = yield* FileSystem.FileSystem;

  const rawTurboLsOutput = yield* Command.make(
    'turbo',
    'ls',
    '--output',
    'json',
  ).pipe(Command.string);
  const turboLsOutputJson = yield* Effect.try({
    try: () => JSON.parse(rawTurboLsOutput),
    catch: () =>
      new InternalServerError({
        message: 'Failed to parse turbo ls output as JSON',
      }),
  });

  const turboLsOutput = yield* Schema.decodeUnknown(TurboLsOutputJsonSchema)(
    turboLsOutputJson,
  );

  const resp: typeof ListPackagesResponseSchema.Type = {
    packageManager: turboLsOutput.packageManager,
    packages: {
      count: turboLsOutput.packages.count,
      items: yield* Effect.all(
        turboLsOutput.packages.items.map((item) =>
          Effect.gen(function* () {
            const files = yield* fs.readDirectory(item.path);
            const configFile = files.find(
              (file) => file === 'turbo.jsonc' || file === 'turbo.json',
            );
            const configType: 'json' | 'none' | 'jsonc' = configFile
              ? configFile.endsWith('.jsonc')
                ? 'jsonc'
                : 'json'
              : 'none';
            return {
              name: item.name,
              path: item.path,
              configType,
            };
          }),
        ),
      ),
    },
  };

  return resp;
});

const packagesHttpGroup = HttpApiBuilder.group(
  ApiHttpApiContract,
  'packages',
  (handlers) =>
    handlers.handle('ListPackages', () =>
      lsPackages.pipe(sharedEndpointErrorMapping),
    ),
);

const docsLayer = Layer.mergeAll(
  HttpApiSwagger.layer({
    path: `${BASE_PREFIX}/docs-swagger`,
  }),
  HttpApiScalar.layer({
    path: `${BASE_PREFIX}/docs-scalar`,
  }),
  HttpApiBuilder.middlewareOpenApi({
    path: `${BASE_PREFIX}/openapi.json`,
  }),
  HttpApiBuilder.Router.use((router) =>
    router.get(
      `${BASE_PREFIX}/docs`,
      HttpServerResponse.redirect(`${BASE_PREFIX}/docs-scalar`),
    ),
  ),
);

const baseApiLayer = HttpApiBuilder.api(ApiHttpApiContract).pipe(
  Layer.provide(packagesHttpGroup),
);

export const ApiImplLive = Layer.provideMerge(docsLayer, baseApiLayer);
