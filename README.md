# InsightMesh Viewer

A read-only Obsidian plugin that visualizes the provenance behind the wiki pages produced by [InsightMesh](https://github.com/aucontraire/insightmesh-core). For any generated page, it shows which conversations and checkpoints produced it, the decisions and rationale behind each edit, and how the page changed over time.

This is to InsightMesh's provenance data what a repository browser is to a git repo: the raw history lives underneath, and this plugin is the domain-aware layer on top. It never writes anything.

## Features

- **Provenance summary** for the active page: latest action, confidence, total edits, contributing exchanges and conversations, and the latest checkpoint time.
- **Drift flag** when the page's summary diverges from its latest checkpoint (for example, after a manual edit).
- **Readable checkpoint detail**: each editor decision with its rationale rendered as markdown, confidence, action, exchanges, and signals, plus a friendly provider label (Claude, ChatGPT, or Local transcript) and the models used.
- **Checkpoint list**: every checkpoint that touched the page, across all conversations, time-ordered.
- **Snapshot diff**: a unified diff between the two most recent recorded versions of the page.
- **Click-through** from a checkpoint to its source session log and cursor.

## Requirements

- Obsidian desktop, version 1.7.2 or later. This plugin is desktop only for v0.1.
- A vault containing the InsightMesh history produced by insightmesh-core (the `InsightMesh/.history/` folder), at schema version 1.
- A `git` binary on your PATH (used read-only, for the snapshot diff only).

## Install (beta, via BRAT)

1. Install BRAT from Community plugins.
2. In BRAT settings, choose "Add Beta Plugin" and paste: `aucontraire/insightmesh-obsidian`
3. Enable "InsightMesh Viewer" in Community plugins.

## Usage

1. Open a vault that contains an `InsightMesh/` folder with generated pages.
2. Open the provenance panel: click the ribbon icon, or run the command "Open provenance view".
3. Open any generated page that carries a `provenance:` frontmatter block. The panel shows the summary; use "Open latest checkpoint" or the checkpoint list for detail, and "Compare adjacent versions" for the diff.

Pages without a `provenance:` block show a clear empty state.

## Read-only by design

The plugin never writes to, modifies, creates, deletes, stages, or commits any file in your vault or in the provenance history. There is no UI action anywhere that mutates anything.

The snapshot diff is the only feature that reaches outside the Vault API: it runs the system `git` binary (via Node `child_process`) to read two recorded revisions of a page from the shadow repository. This is read-only (only `git log` and `git show`), desktop only (the plugin is `isDesktopOnly` and each call is guarded), and degrades to a clear message when git is unavailable. Bundling a JavaScript git implementation was rejected to keep the plugin small.

## Compatibility

| InsightMesh Viewer | insightmesh-core schema_version |
| --- | --- |
| 0.x | 1 |

A future core schema change would trigger a coordinated plugin release.

## Settings

- **History location**: vault-relative path to the provenance history (default `InsightMesh/.history`).
- **Diff display**: show the snapshot diff inline in the panel or in a modal.

## Development

```bash
npm install
npm run dev     # watch-mode build
npm run build   # production build (typecheck + bundle)
npm run lint
npm test        # unit tests for the pure data layer
```

For live development, symlink this repo into a vault at `<vault>/.obsidian/plugins/insightmesh-viewer/` and run `npm run dev`.

## Acknowledgements

Thanks to [obsidian-sample-plugin](https://github.com/obsidianmd/obsidian-sample-plugin) and [obsidian-git](https://github.com/Vinzent03/obsidian-git) for showing what good Obsidian plugin code looks like.

## License

0BSD
