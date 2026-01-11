# Figma ↔ Puck/React Sync System

A safe, schema-first sync system that enables bidirectional synchronization between Figma design files and Puck/React codebases.

## Features

- 🔐 **Safety First**: Read-only by default, writes only to code-reference pages
- 📦 **Schema-First**: Universal JSON schema for all design tokens and components
- 🔁 **Bidirectional**: Sync from Figma to code and code to Figma
- 🎯 **Designer Protected**: Never overwrites designer work on design pages
- ✅ **Dry-Run Support**: Validate changes before applying
- 📐 **Auto Layout**: Automatic extraction and React flexbox conversion
- 🔧 **Code-Backed Components**: Support for runtime components with RCID

## Quick Start

### Installation

```bash
npm install
```

### Setup

1. Get your Figma access token from [Figma Account Settings](https://www.figma.com/settings)
2. Get your Figma file key from the file URL: `https://www.figma.com/file/FILE_KEY/...`
3. Create a `.env` file (or set environment variables):
   ```bash
   # .env file
   FIGMA_ACCESS_TOKEN=your_token_here
   FIGMA_FILE_KEY=your_file_key_here
   ```

   Or export them:
   ```bash
   export FIGMA_ACCESS_TOKEN=your_token_here
   export FIGMA_FILE_KEY=your_file_key_here
   ```

### Quick Pull Command

**Easiest way to pull from Figma:**

```bash
./pull.sh YOUR_FILE_KEY
```

Or if you set `FIGMA_FILE_KEY` in `.env`:
```bash
./pull.sh
```

This creates `figma.snapshot.json` with all pages, variables, and components.

### Usage

#### 1. Pull from Figma

Extract current state from Figma:

```bash
# Using the pull script (recommended)
./pull.sh YOUR_FILE_KEY

# Or using npm directly
npm run pull -- --file-key=YOUR_FILE_KEY
```

This creates `figma.snapshot.json` with all pages, variables, and components.

#### 2. Generate Sync Ledger

Compare snapshots and generate a sync ledger:

```bash
npm run sync -- \
  --base=figma.snapshot.json \
  --comparison=schema.snapshot.json \
  --output=sync-ledger.json
```

#### 3. Push to Figma (Dry Run)

Validate changes without applying:

```bash
npm run push -- \
  --ledger=sync-ledger.json \
  --snapshot=figma.snapshot.json \
  --file-key=YOUR_FILE_KEY \
  --dry-run
```

#### 4. Push to Figma (Apply)

Apply approved changes:

```bash
npm run push -- \
  --ledger=sync-ledger.json \
  --snapshot=figma.snapshot.json \
  --file-key=YOUR_FILE_KEY
```

## Page Roles

Pages are assigned roles to control write access:

- **`code-reference`**: Writable page for code-driven updates
- **`design`**: Read-only design pages
- **`unknown`**: Read-only (default for pages without role)

### Setting Page Roles

**Preferred method**: Plugin data
- Add plugin data with key `sync-role` or `role`
- Value: `"code-reference"` or `"design"`

**Fallback method**: Name prefix
- `[code-reference]` or `code-reference:` → `code-reference`
- `[design]` or `design:` → `design`

## Safety Rules

1. ✅ Scripts may READ from all Figma pages
2. ✅ Scripts may WRITE only to `code-reference` pages
3. ✅ Unknown pages are read-only
4. ✅ All writes support `--dry-run`
5. ✅ Scripts abort on any write outside allowed surfaces
6. ✅ AI must never call the Figma API directly

## Schema

The universal schema (`schema/universal-design-schema.json`) supports:

- **Variables**: Design tokens with mode support
- **Variable Collections**: Grouped variables
- **Components**: Standard and code-backed
- **Auto Layout**: Intent extraction and React conversion
- **Code-Backed Components**: RCID and capabilities

See [SYNC_SPEC.md](./SYNC_SPEC.md) for detailed documentation.

## Architecture

- **No services or daemons**: Scripts only
- **No background syncing**: On-demand execution
- **Defensive programming**: Abort on violations
- **Stateless**: Each run is independent

## Documentation

- [SYNC_SPEC.md](./SYNC_SPEC.md) - Complete specification and architecture
- [schema/universal-design-schema.json](./schema/universal-design-schema.json) - JSON schema definition

## License

MIT
