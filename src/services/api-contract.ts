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

export const ListPackagesResponseSchema = Schema.Struct({
  ...TurboLsOutputJsonSchema.fields,
  packages: Schema.Struct({
    ...TurboLsOutputJsonSchema.fields.packages.fields,
    items: Schema.Array(
      Schema.Struct({
        ...TurboLsOutputJsonSchema.fields.packages.fields.items.value.fields,
        configType: Schema.Union(
          Schema.Literal('none'),
          Schema.Literal('json'),
          Schema.Literal('jsonc'),
        ),
      }),
    ),
  }),
});

const packagesGroup = HttpApiGroup.make('packages').add(
  HttpApiEndpoint.get('ListPackages', '/')
    .annotate(OpenApi.Summary, 'List the packages in the workspace')
    .addSuccess(ListPackagesResponseSchema),
);

export class InternalServerError extends Schema.TaggedError<InternalServerError>()(
  'InternalServerError',
  {
    message: Schema.String,
  },
  HttpApiSchema.annotations({ status: 500 }),
) {}

export const ApiHttpApiContract = HttpApi.make('api')
  .annotate(OpenApi.Description, 'Turbo Devtools UI API')
  .add(packagesGroup)
  .addError(InternalServerError)
  .prefix(BASE_PREFIX);
