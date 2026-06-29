import { App, normalizePath } from 'obsidian';
import { CheckpointRecord, EditorDecision } from './contract';
import { parseCheckpoint, ParseResult } from './guards';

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

// The decision (if any) within a checkpoint that references the given page.
export function findDecisionForPage(
	checkpoint: CheckpointRecord,
	pagePath: string,
): EditorDecision | null {
	return (
		checkpoint.editor.decisions.find(
			(decision) => decision.file === pagePath,
		) ?? null
	);
}
