import { CheckpointRecord, EditorDecision } from './contract';

// A checkpoint paired with the vault-relative path of its cp-NNN.json.
export interface CheckpointTouch {
	checkpoint: CheckpointRecord;
	path: string;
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

// Whether any decision in the checkpoint references the page (FR-008).
export function checkpointTouchesPage(
	checkpoint: CheckpointRecord,
	pagePath: string,
): boolean {
	return findDecisionForPage(checkpoint, pagePath) !== null;
}

// Stable ascending order by timestamp (FR-009). Returns a new array.
export function sortTouchesByTime(touches: CheckpointTouch[]): CheckpointTouch[] {
	return [...touches].sort((a, b) =>
		a.checkpoint.timestamp.localeCompare(b.checkpoint.timestamp),
	);
}

// The two most recent revision hashes to diff (newest first); null when fewer
// than two revisions exist (FR-011).
export function pickAdjacentHashes(hashes: string[]): [string, string] | null {
	const [newHash, oldHash] = hashes;
	if (newHash === undefined || oldHash === undefined) {
		return null;
	}
	return [newHash, oldHash];
}
