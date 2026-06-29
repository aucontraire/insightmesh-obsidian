import { describe, it, expect } from 'vitest';
import {
	checkpointTouchesPage,
	findDecisionForPage,
	pickAdjacentHashes,
	sortTouchesByTime,
	CheckpointTouch,
} from '../../src/provenance/select';
import { CheckpointRecord } from '../../src/provenance/contract';

function makeCheckpoint(
	id: string,
	timestamp: string,
	files: string[],
): CheckpointRecord {
	return {
		schema_version: 1,
		checkpoint_id: id,
		checkpoint_number: Number(id.replace(/\D/g, '')),
		timestamp,
		conversation: {
			id: null,
			export_path: '',
			provider: null,
			models_used: [],
			transcript_hash: '',
		},
		exchanges: [],
		editor: {
			decisions: files.map((file) => ({
				file,
				action: 'created',
				confidence: 'high',
				rationale: '',
				exchange_indices: [],
				signals: {},
			})),
		},
		results: { pages_created: [], pages_updated: [], pages_skipped: [] },
		links: { session_log: null, cursor: null },
	};
}

describe('findDecisionForPage', () => {
	it('returns the decision that references the page', () => {
		const cp = makeCheckpoint('cp-001', 't', ['InsightMesh/A.md', 'InsightMesh/B.md']);
		expect(findDecisionForPage(cp, 'InsightMesh/B.md')?.file).toBe('InsightMesh/B.md');
	});

	it('returns null when no decision references the page', () => {
		const cp = makeCheckpoint('cp-001', 't', ['InsightMesh/A.md']);
		expect(findDecisionForPage(cp, 'InsightMesh/Z.md')).toBe(null);
	});
});

describe('checkpointTouchesPage', () => {
	it('is true only when a decision references the page', () => {
		const cp = makeCheckpoint('cp-001', 't', ['InsightMesh/A.md']);
		expect(checkpointTouchesPage(cp, 'InsightMesh/A.md')).toBe(true);
		expect(checkpointTouchesPage(cp, 'InsightMesh/Other.md')).toBe(false);
	});
});

describe('sortTouchesByTime', () => {
	it('orders ascending by timestamp without mutating the input', () => {
		const touches: CheckpointTouch[] = [
			{ checkpoint: makeCheckpoint('cp-002', '2026-02-01T00:00:00Z', []), path: 'b' },
			{ checkpoint: makeCheckpoint('cp-001', '2026-01-01T00:00:00Z', []), path: 'a' },
		];
		const sorted = sortTouchesByTime(touches);
		expect(sorted.map((t) => t.checkpoint.checkpoint_id)).toEqual(['cp-001', 'cp-002']);
		// input not mutated
		expect(touches[0]?.checkpoint.checkpoint_id).toBe('cp-002');
	});
});

describe('pickAdjacentHashes', () => {
	it('returns the two newest hashes (newest first)', () => {
		expect(pickAdjacentHashes(['h2', 'h1', 'h0'])).toEqual(['h2', 'h1']);
	});

	it('returns null when fewer than two revisions exist', () => {
		expect(pickAdjacentHashes(['h0'])).toBe(null);
		expect(pickAdjacentHashes([])).toBe(null);
	});
});
