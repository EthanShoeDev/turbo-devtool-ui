import {
  Command,
  FileSystem,
  HttpApiBuilder,
  HttpApiScalar,
  HttpApiSwagger,
  HttpServerResponse,
  Path,
} from '@effect/platform';
import type { BadArgument, SystemError } from '@effect/platform/Error';
import { Effect, Layer, Schema } from 'effect';
import type { ParseError } from 'effect/ParseResult';
import JSON5 from 'json5';
import {
  ApiHttpApiContract,
  InternalServerError,
  type ListPackagesResponseSchema,
  PackageDetailsResponseSchema,
  PackageJsonSchema,
  TurboConfSchema,
  TurboLsOutputJsonSchema,
} from '@/services/api-contract';

export const BASE_PREFIX = '/api';
const WORKING_DIRECTORY = '/home/ethan/listening-astro';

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
  const path = yield* Path.Path;

  const rawTurboLsOutput = yield* Command.make(
    'turbo',
    'ls',
    '--output',
    'json',
  ).pipe(
    Command.workingDirectory(WORKING_DIRECTORY),
    Command.runInShell(true),
    Command.string,
  );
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
            const dirPath = path.join(WORKING_DIRECTORY, item.path);
            yield* Effect.log(`Reading directory: ${dirPath}`);
            const files = yield* fs.readDirectory(dirPath);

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

const getPackageDetails = Effect.gen(function* () {
  yield* Effect.log('Getting package details');
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageJsonPath = path.join(WORKING_DIRECTORY, 'package.json');
  const turboConfigPath = path.join(WORKING_DIRECTORY, 'turbo.json');
  const packageJsonRaw = yield* fs.readFileString(packageJsonPath);
  const turboConfigRaw = yield* fs.readFileString(turboConfigPath);
  const packageJsonUnknown = yield* Effect.try({
    try: () => JSON.parse(packageJsonRaw),
    catch: () =>
      new InternalServerError({
        message: 'Failed to parse package.json as JSON',
      }),
  });
  const turboConfigUnknown = yield* Effect.try({
    try: () => JSON5.parse(turboConfigRaw),
    catch: () =>
      new InternalServerError({
        message: 'Failed to parse turbo.json as JSON',
      }),
  });
  const packageJson =
    yield* Schema.decodeUnknown(PackageJsonSchema)(packageJsonUnknown);
  const turboConfig =
    yield* Schema.decodeUnknown(TurboConfSchema)(turboConfigUnknown);
  return PackageDetailsResponseSchema.make({
    packageJson,
    turboConfig,
  });
});

const packagesHttpGroup = HttpApiBuilder.group(
  ApiHttpApiContract,
  'packages',
  (handlers) =>
    handlers
      .handle('ListPackages', () => lsPackages.pipe(sharedEndpointErrorMapping))
      .handle('GetPackageDetails', () =>
        getPackageDetails.pipe(sharedEndpointErrorMapping),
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
