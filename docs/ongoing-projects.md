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
