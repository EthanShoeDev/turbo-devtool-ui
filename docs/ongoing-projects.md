# Ongoing Projects

## UI Improvement Plan - November 2024

### Progress Log

#### Phase 1: Page Layout and Header ✅

- Created `src/components/page-header.tsx` with:
  - App branding (title, subtitle, logo icon)
  - CWD display with folder icon and monospace font
  - Package manager info display
  - Responsive layout with proper spacing

#### Phase 2: Actionable Fixes Panel ✅

- Created `src/components/quick-actions.tsx` with:
  - "Convert to JSONC" button for packages without turbo.jsonc
  - Loading and success states
  - Amber-colored warning card styling
  - Automatic hiding when not needed

#### Phase 3: Enhanced Tips Sections ✅

- Installed `@tailwindcss/typography` plugin
- Created `src/components/tips-card.tsx` with:
  - Collapsible tips cards with chevron toggle
  - Prose styling for rich content
  - Multiple variants (default, info, warning)
  - Pre-built tip components: RootConfigTips, PackageConfigTips, GlobalTaskTips

#### Phase 4: Color-Coded Scripts and Tasks ✅

- Extended `src/components/ui/badge.tsx` with turbo-specific variants:

  - `turboTask` (green) - Script matches a local turbo task
  - `inherited` (blue) - Task inherited from root config
  - `transient` (purple) - Transient task
  - `override` (orange) - Local task overrides root config
  - `rootOnly` (yellow) - Global workspace task with //#prefix
  - `noTask` (gray) - Script has no turbo task

- Created `src/lib/task-matching.ts` with:

  - `analyzeScriptTasks()` - Compares scripts against turbo tasks
  - `findTransientTasks()` - Finds tasks without matching scripts
  - Status descriptions and badge variant mappings

- Created `src/components/script-task-row.tsx` with:
  - Color-coded row backgrounds based on task status
  - Left border accent colors
  - Badge with tooltip for each script
  - `ColorLegend` component showing all status types

#### Phase 5: Main Page Restructure ✅

- Completely refactored `src/routes/index.tsx`:
  - Added PageHeader at top with CWD display
  - Grid layout with sidebar for tips and main panel for config
  - PackageSelector with path info
  - PackageJsonForm using ScriptTaskRow components
  - TurboJsonForm showing task configurations
  - FutureFeaturesSection for planned features
  - QuickActions integration

#### Phase 6: Documentation ✅

- Created comprehensive `README.md` with:

  - Feature list with color emoji indicators
  - Tech stack overview
  - Getting started guide
  - Project structure documentation
  - Contributing guidelines link

- Created `CONTRIBUTING.md` with:
  - Development setup instructions
  - Project architecture overview
  - Code style guidelines
  - PR process documentation

### Design Decisions

- Using gradient logo icon (cyan to blue) to give the tool a distinct visual identity
- CWD displayed in monospace font for better readability of file paths
- Truncated CWD with max-width to prevent layout issues with very long paths
- Color legend prominently displayed above scripts for easy reference
- Tooltips on badges provide additional context on hover
- Collapsible tips cards to reduce visual noise while keeping info accessible
- Grid layout with 350px sidebar for responsive design

### Future Work (Not Yet Implemented)

- Task dependency graph visualization
- File inputs/outputs explorer (needs new API endpoints)
- Actual API integration for "Convert to JSONC" action
- Root turbo config fetch and display
- CLI packaging as `npx turbo-devtools-ui`

---

## UI Improvement Plan - Round 2 ✅

### 1. Enhanced Turbo Config Best Practices Guidance ✅

**Implemented:**

- Added `&&` command chaining detection in `src/lib/task-matching.ts`
- Added `warning` badge variant to `src/components/ui/badge.tsx`
- ScriptTaskRow now shows "Anti-pattern" warning badge with tooltip explaining why `&&` limits turbo's effectiveness
- Tooltip guides users to split scripts (e.g., `lint:biome`, `lint:jscpd`) and use transient tasks with `"with"` config

### 2. Smart Tab Switcher with Turbo Config Actions ✅

**Implemented:**

- Tab switcher in `ConfigFormUi` now context-aware based on `selectedPackageConfigType`
- **No turbo config:** turbo.json tab is disabled, tooltip with "Create turbo.jsonc" button
- **turbo.json exists:** Tab works, tooltip shows "Convert to turbo.jsonc" button
- **turbo.jsonc exists:** Tab shows "turbo.jsonc" label, no special tooltip

### 3. Root Level Editor Fix ✅

**Implemented:**

- Added `isWorkspaceRoot: boolean` to `PackageItemSchema` in API contract
- Updated `api-live.ts` to include workspace root as first item in packages list
- Root package has `isWorkspaceRoot: true` and path `.`
- PackageSelector shows "root" badge for workspace root package
- Root package name comes from root `package.json`

### 4. Package Manager Display from API ✅

**Implemented with architectural improvement:**

- **Problem discovered:** TanStack DB's `queryCollectionOptions` writes arrays back to the cache via `setQueryData`, which would corrupt top-level metadata like `packageManager`.

- **Solution:** Created two-tier caching in `effectQueryWithCollection()`:

  1. **Primary query** (`["packages"]`): Fetches and caches full API response with metadata
  2. **Collection query** (`["packages", "collection"]`): Uses `ensureQueryData` on primary, then extracts items

- **Benefits:**

  - Only ONE network request (collection reads from primary cache)
  - Metadata (packageManager, cwd) preserved in primary cache
  - Collection direct writes don't corrupt metadata (separate cache key)

- **Usage:**

  ```typescript
  const { primaryQueryOptions, collectionOptions } = effectQueryWithCollection({...});

  // Access metadata
  const { data } = useQuery(primaryQueryOptions);
  console.log(data?.packageManager);

  // Collection for TanStack DB
  const collection = createCollection(collectionOptions);
  ```

### Architecture Decision: Query vs Collection Cache Keys

**Key insight from TanStack DB source code analysis:**

When using `queryCollectionOptions`, the collection's direct write methods (`writeUpdate`, `writeInsert`, etc.) call `setQueryData` with just the items array:

```typescript
// From @tanstack/query-db-collection/src/manual-sync.ts
const updatedData = Array.from(ctx.collection._state.syncedData.values());
ctx.queryClient.setQueryData(ctx.queryKey, updatedData); // Overwrites with array!
```

This means if your API returns `{ packageManager, packages: [...] }` and you use the same queryKey for both metadata access and the collection, direct writes will corrupt the metadata.

**Our solution:** Use derived query keys (`[...primaryKey, 'collection']`) so:

- Primary query cache preserves full response
- Collection has its own cache that can be overwritten safely
