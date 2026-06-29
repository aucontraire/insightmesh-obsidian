import { App, normalizePath } from 'obsidian';
import { CheckpointRecord } from './contract';
import { parseCheckpoint, ParseResult } from './guards';
import {
	CheckpointTouch,
	checkpointTouchesPage,
	sortTouchesByTime,
} from './select';

// Vault-relative, normalized path to the configured provenance history.
export function resolveHistoryDir(historyPath: string): string {
	return normalizePath(historyPath);
}

// Read and parse a single cp-NNN.json by its vault-relative path. Read-only.
export async function readCheckpoint(
	app: App,
	vaultRelativePath: string,
): Promise<ParseResult<CheckpointRecord>> {
	const path = normalizePath(vaultRelativePath);

	if (!(await app.vault.adapter.exists(path))) {
		return { ok: false, error: `Checkpoint not found: ${path}` };
	}

	let text: string;
	try {
		text = await app.vault.adapter.read(path);
	} catch (error) {
		return { ok: false, error: `Could not read checkpoint: ${String(error)}` };
	}

	let raw: unknown;
	try {
		raw = JSON.parse(text) as unknown;
	} catch {
		return { ok: false, error: 'Checkpoint is not valid JSON.' };
	}

	return parseCheckpoint(raw);
}

// Scan every conversation group under <history>/checkpoints/ and return the
// checkpoints whose decisions reference the page, time-ordered (FR-008, FR-009).
// Read-only: only lists and reads.
export async function scanCheckpointsTouchingPage(
	app: App,
	historyPath: string,
	pagePath: string,
): Promise<CheckpointTouch[]> {
	const checkpointsDir = normalizePath(`${resolveHistoryDir(historyPath)}/checkpoints`);
	if (!(await app.vault.adapter.exists(checkpointsDir))) {
		return [];
	}

	const touches: CheckpointTouch[] = [];
	const groups = await app.vault.adapter.list(checkpointsDir);
	for (const groupDir of groups.folders) {
		const entries = await app.vault.adapter.list(groupDir);
		for (const filePath of entries.files) {
			if (!filePath.endsWith('.json')) {
				continue;
			}
			const result = await readCheckpoint(app, filePath);
			if (result.ok && result.value && checkpointTouchesPage(result.value, pagePath)) {
				touches.push({ checkpoint: result.value, path: filePath });
			}
		}
	}

	return sortTouchesByTime(touches);
}
