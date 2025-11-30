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

---

## UI Improvement Plan - Round 3 ✅

### 1. Remove Collapsibility from Configuration Tips ✅

**Implemented:**

- Updated `src/components/tips-card.tsx` to always show content
- Removed `useState` for collapsed state and chevron icons
- Tips are now always visible for better discoverability

### 2. Always Show Root Config ✅

**Rationale:** Package turbo configs primarily exist to override root config. Users need constant visibility of root defaults to understand inheritance.

**Implemented:**

- Created new `RootConfigPanel` component in `src/routes/index.tsx`
- Split layout: Root turbo.json always visible on left, package config on right
- Root config panel shows:
  - All root tasks with compact display
  - Badge indicators for root-only tasks (`//#` prefix)
  - Quick view of task properties (dependsOn count, with, cache status, persistent)
- Tips section moved below root config panel

### 3. Turbo Config Editor Overhaul ✅

**3.1 Added `extends` to Schema**

- Updated `TurboConfSchema` in `src/services/api-contract.ts` to include `extends` field
- Created separate `TurboTaskSchema` for cleaner type definitions

**3.2 Missing `extends` Warning**

- Added `checkTurboConfigIssues()` function to `src/lib/task-matching.ts`
- Detects when package turbo.json is missing required `"extends": ["//"]`
- Shows prominent error alert in `TurboJsonForm`
- Turborepo requires `extends` in package configs (confirmed in source)

**3.3 Editable Turbo Config**

- Created `src/components/turbo-task-row.tsx` with:
  - Editable inputs for all task fields (with, dependsOn, inputs, outputs, env)
  - Checkbox controls for boolean fields (cache, persistent)
  - Color-coded rows based on inheritance status
- Updated `TurboJsonForm` to use `usePacedMutations` for debounced saving
- Added `TurboTaskColorLegend` component

**3.4 Color Coding for Tasks**

- Added `analyzeTurboTasks()` function to compare local tasks against root
- Task statuses: `local` (green), `overrides` (orange), `inherits` (blue), `rootTask` (yellow)
- Badge tooltips show inheritance details and root config values for overrides

### 4. LLM Prompt Section ✅

**Implemented:**

- Created `src/components/llm-prompt-section.tsx`
- Compiles all detected issues (config errors, script warnings, suggestions)
- Includes best practices documentation in generated prompt
- Features:
  - Issue count badges (errors, warnings, suggestions)
  - "Copy to Clipboard" button for easy use with AI assistants
  - Expandable prompt preview
  - Structured prompt format for clear AI instructions

**Prompt Structure:**

```markdown
# Turborepo Configuration Review

## Context

- Package: {name}
- Is workspace root: Yes/No
- Local/Root turbo config info

## Detected Issues

### Errors (must fix)

### Warnings (should fix)

### Suggestions

## Turborepo Best Practices

{comprehensive tips}

## Task

{instructions for AI}
```

### 5. Future Proposals Documented ✅

Created `docs/proposals.md` with detailed proposals for:

1. **Editor Sorting** - Sort scripts/tasks by name, status, or type (UI-only or persisted)
2. **Script/Task Repository** - Curated templates for common configurations
3. **JSONC Comment Preservation** - Options for preserving comments in turbo.jsonc files

### Technical Notes

**Context Updates:**

- `PackageConfigSectionContext` now includes `rootTurboConfig` for inheritance comparison
- Components can access root config without additional queries

**New Types in task-matching.ts:**

- `TurboTaskStatus` - Status types for turbo tasks
- `TurboTaskInfo` - Information about a task's inheritance status
- `TurboConfigWarning` - Warning types for config issues
- `CollectedIssue` - Unified issue type for LLM prompt generation

---

## UI Improvement Plan - Round 4 ✅

### 1. Configurable CWD with Directory Combobox ✅

**Implemented:**

- **New API Endpoints** in `src/services/api-contract.ts` and `api-live.ts`:

  - `GET /api/fs/list?path=...` - List directory contents (returns name and isDirectory for each entry)
  - `GET /api/fs/cwd` - Get current working directory
  - `POST /api/fs/cwd` - Set working directory (validates path exists and has turbo.json)

- **CWD Selector Component** (`src/components/cwd-selector.tsx`):

  - Uses Popover + Command pattern from shadcn
  - Directory typeahead: detects when input ends with `/` and lists that directory
  - Shows only directories, sorted alphabetically
  - Loading spinner while fetching
  - Caches directory listings with TanStack Query (30-second stale time)
  - "Set as Working Directory" button validates and applies change

- **State Reset on CWD Change**:

  - When CWD changes, `queryClient.invalidateQueries()` is called
  - All TanStack Query caches are invalidated
  - UI automatically reloads with data from new working directory

- **PageHeader Integration**:
  - Replaced static CWD display with `CwdSelector` component
  - `onCwdChange` callback passed from `AppContent`

### 2. Root Config Card Layout (1-line with tags) ✅

**Implemented:**

- Updated `RootConfigPanel` in `src/routes/index.tsx`
- Task cards now use single-line flex layout
- Tags (root only, dependsOn, with, no cache, persistent) appear on right side
- Cards wrap to multiple lines only when needed

### 3. Fixed turbo.json Tab Styling ✅

**Problem:** When `TabsTrigger` was wrapped with `TooltipTrigger asChild`, the `data-slot` attribute changed from `tabs-trigger` to `tooltip-trigger`, breaking the active state styling.

**Solution:** Wrapped `TabsTrigger` in `<span className='inline-flex'>` so `TooltipTrigger` targets the span instead of the tab button directly.

### 4. Removed Redundant Root Task Badges ✅

**Problem:** When viewing root turbo.json in the editor, every task showed "Root Task" badge, which was redundant.

**Solution:**

- Added `hideBadge` prop to `TurboTaskRow` component
- When `isWorkspaceRoot` is true, badges are hidden
- Task rows still show color-coding for visual organization

### 5. Compact Quick Actions ✅

**Implemented:**

- Completely redesigned `src/components/quick-actions.tsx`
- Changed from Card-based layout to compact inline flex layout
- Single line with icon, message, and action button
- Uses amber border/background for warning appearance
- Much smaller footprint in the UI

### 6. Package Dropdown Issue Indicators ✅

**Implemented:**

- Added issue computation in `PackageConfigSection`:

  - Queries all package details via `detailsCollection`
  - Computes issues for each package using `collectAllIssues()`
  - Tracks `errorCount` and `warningCount` per package

- Updated `PackageSelector`:
  - New `PackageWithIssues` type with error/warning counts
  - Red dot indicator for packages with errors
  - Amber dot indicator for packages with warnings (but no errors)
  - Tooltip on hover shows issue count

### 7. Global Problems Panel with Tabs ✅

**Implemented:**

- Created `src/components/global-problems-panel.tsx` with tabbed interface:

  - **All Issues** tab: Problems grouped by package, click to navigate
  - **Current Package** tab: Issues for selected package only
  - **AI Assistant** tab: Integrated LLM prompt section

- Tab headers show issue count badges
- Issues display with severity icons (error/warning/info)
- Click on package name navigates to that package

### 8. Moved LLM Assistant to Global Problems ✅

**Implemented:**

- Updated `src/components/llm-prompt-section.tsx`:

  - New props interface for integration with GlobalProblemsPanel
  - Supports both legacy (standalone) and new (integrated) usage
  - Added scope selector: "Current Package" vs "All Packages"
  - Workspace-wide prompt includes all packages with issues

- Removed `LlmPromptWrapper` from `PackageConfigSection`
- LLM functionality now accessed via Global Problems Panel "AI Assistant" tab

### Architecture Notes

**New Context Properties:**

- `PackageConfigSectionContext` now exports `allPackageDetails` for Global Problems Panel
- Type: `Array<{ packageJson: { name, scripts? }, turboConfig, isWorkspaceRoot }>`

**File System API Design:**

- Directory listing returns only name and isDirectory boolean
- Results sorted: directories first, then alphabetically
- Validation on SetWorkingDirectory checks for turbo.json/turbo.jsonc

**Query Key Structure:**

- Directory listings: `['fs', 'list', path]`
- Stale time of 30 seconds for directory caches (frequently changing data)
