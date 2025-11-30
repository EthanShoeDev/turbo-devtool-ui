import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from '@effect/platform';
import { Schema } from 'effect';

export const BASE_PREFIX = '/api';

export const TurboLsOutputJsonSchema = Schema.Struct({
  packageManager: Schema.String,
  packages: Schema.Struct({
    count: Schema.Number,
    items: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        path: Schema.String,
      }),
    ),
  }),
});

export const PackageItemSchema = Schema.Struct({
  ...TurboLsOutputJsonSchema.fields.packages.fields.items.value.fields,
  configType: Schema.Union(
    Schema.Literal('none'),
    Schema.Literal('json'),
    Schema.Literal('jsonc'),
  ),
  isWorkspaceRoot: Schema.Boolean,
});

export const ListPackagesResponseSchema = Schema.Struct({
  ...TurboLsOutputJsonSchema.fields,
  packages: Schema.Struct({
    ...TurboLsOutputJsonSchema.fields.packages.fields,
    items: Schema.Array(PackageItemSchema),
  }),
  path: Schema.String,
});

export const PackageJsonSchema = Schema.Struct({
  name: Schema.String,
  version: Schema.optional(Schema.String),
  dependencies: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.String,
    }),
  ),
  devDependencies: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.String,
    }),
  ),
  peerDependencies: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.String,
    }),
  ),
  engines: Schema.optional(
    Schema.Struct({
      node: Schema.String,
    }),
  ),
  scripts: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.String,
    }),
  ),
}).pipe(Schema.annotations({ parseOptions: { onExcessProperty: 'preserve' } }));

export const TurboTaskSchema = Schema.Struct({
  with: Schema.optional(Schema.Array(Schema.String)),
  dependsOn: Schema.optional(Schema.Array(Schema.String)),
  inputs: Schema.optional(Schema.Array(Schema.String)),
  outputs: Schema.optional(Schema.Array(Schema.String)),
  cache: Schema.optional(Schema.Boolean),
  persistent: Schema.optional(Schema.Boolean),
  env: Schema.optional(Schema.Array(Schema.String)),
});

export const TurboConfSchema = Schema.Struct({
  extends: Schema.optional(Schema.Array(Schema.String)),
  tasks: Schema.Record({
    key: Schema.String,
    value: TurboTaskSchema,
  }),
});

export const PackageDetailsResponseSchema = Schema.Struct({
  packageJson: PackageJsonSchema,
  turboConfig: Schema.Union(TurboConfSchema, Schema.Null),
});

export const UpdatePackageDetailsPayloadSchema = Schema.Struct({
  packageJsonScripts: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.String,
    }),
  ),
  turboConfig: Schema.optional(Schema.partial(TurboConfSchema)),
});

const packagesGroup = HttpApiGroup.make('packages')
  .add(
    HttpApiEndpoint.get('ListPackages', '/')
      .annotate(OpenApi.Summary, 'List packages in the workspace')
      .addSuccess(ListPackagesResponseSchema),
  )
  .add(
    HttpApiEndpoint.get('GetPackageDetails', '/:packageName')
      .setPath(
        Schema.Struct({
          packageName: Schema.String,
        }),
      )
      .annotate(OpenApi.Summary, 'Get package.json and turbo config details')
      .addSuccess(PackageDetailsResponseSchema),
  )
  .add(
    HttpApiEndpoint.patch('UpdatePackageDetails', '/:packageName')
      .setPath(
        Schema.Struct({
          packageName: Schema.String,
        }),
      )
      .setPayload(UpdatePackageDetailsPayloadSchema)
      .annotate(
        OpenApi.Summary,
        'Update the package.json scripts or turbo config',
      )
      .addSuccess(PackageDetailsResponseSchema),
  )
  .add(
    HttpApiEndpoint.post('EnsureTurboConfigUsesJsonc', '/:packageName')
      .setPath(
        Schema.Struct({
          packageName: Schema.String,
        }),
      )
      .annotate(OpenApi.Summary, 'Ensure the turbo config uses jsonc')
      .annotate(
        OpenApi.Description,
        'If the provided package has no turbo config, or is using .json, this will convert it to .jsonc',
      )
      .addSuccess(Schema.Void),
  )
  .prefix('/packages');

export class InternalServerError extends Schema.TaggedError<InternalServerError>()(
  'InternalServerError',
  {
    message: Schema.String,
  },
  HttpApiSchema.annotations({ status: 500 }),
) {}

// Directory listing schemas
export const DirectoryEntrySchema = Schema.Struct({
  name: Schema.String,
  isDirectory: Schema.Boolean,
});

export const ListDirectoryResponseSchema = Schema.Struct({
  path: Schema.String,
  entries: Schema.Array(DirectoryEntrySchema),
});

export const SetWorkingDirectoryResponseSchema = Schema.Struct({
  path: Schema.String,
  isValidTurboWorkspace: Schema.Boolean,
});

// Filesystem group for directory operations
const filesystemGroup = HttpApiGroup.make('filesystem')
  .add(
    HttpApiEndpoint.get('ListDirectory', '/list')
      .setUrlParams(Schema.Struct({ path: Schema.String }))
      .annotate(OpenApi.Summary, 'List directory contents')
      .addSuccess(ListDirectoryResponseSchema),
  )
  .add(
    HttpApiEndpoint.get('GetCurrentWorkingDirectory', '/cwd')
      .annotate(OpenApi.Summary, 'Get the current working directory')
      .addSuccess(Schema.Struct({ path: Schema.String })),
  )
  .add(
    HttpApiEndpoint.post('SetWorkingDirectory', '/cwd')
      .setPayload(Schema.Struct({ path: Schema.String }))
      .annotate(OpenApi.Summary, 'Set the working directory')
      .annotate(
        OpenApi.Description,
        'Changes the server working directory. Returns whether the path is a valid turbo workspace.',
      )
      .addSuccess(SetWorkingDirectoryResponseSchema),
  )
  .prefix('/fs');

export const ApiHttpApiContract = HttpApi.make('api')
  .annotate(OpenApi.Description, 'Turbo Devtools UI API')
  .add(packagesGroup)
  .add(filesystemGroup)
  .addError(InternalServerError)
  .prefix(BASE_PREFIX);
