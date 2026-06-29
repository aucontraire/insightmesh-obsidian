import { describe, it, expect } from 'vitest';
import { isProvenanceSummary, parseCheckpoint } from '../../src/provenance/guards';

const validSummary = {
	latest_checkpoint: 'InsightMesh/.history/checkpoints/_flat/cp-001.json',
	conversations: [],
	latest_action: 'created',
	latest_confidence: 'high',
	total_edits: 1,
	exchange_count: 2,
};

const validCheckpoint = {
	schema_version: 1,
	checkpoint_id: 'cp-001',
	checkpoint_number: 1,
	timestamp: '2026-06-28T00:00:00Z',
	conversation: {
		id: null,
		export_path: 'p',
		provider: null,
		models_used: [],
		transcript_hash: 'h',
	},
	exchanges: [],
	editor: {
		decisions: [
			{
				file: 'InsightMesh/A.md',
				action: 'created',
				confidence: 'high',
				rationale: 'r',
				exchange_indices: [0, 1],
				signals: {},
			},
		],
	},
	results: { pages_created: [], pages_updated: [], pages_skipped: [] },
	links: { session_log: null, cursor: null },
};

describe('isProvenanceSummary', () => {
	it('accepts a valid summary', () => {
		expect(isProvenanceSummary(validSummary)).toBe(true);
	});

	it('rejects a summary missing a field', () => {
		expect(isProvenanceSummary({ latest_checkpoint: 'a' })).toBe(false);
	});

	it('rejects non-objects', () => {
		expect(isProvenanceSummary(null)).toBe(false);
		expect(isProvenanceSummary('x')).toBe(false);
		expect(isProvenanceSummary([])).toBe(false);
	});
});

describe('parseCheckpoint', () => {
	it('parses a valid checkpoint', () => {
		const result = parseCheckpoint(validCheckpoint);
		expect(result.ok).toBe(true);
		expect(result.value?.editor.decisions[0]?.file).toBe('InsightMesh/A.md');
	});

	it('tolerates unknown extra fields (forward compatibility)', () => {
		const result = parseCheckpoint({ ...validCheckpoint, future_field: 123 });
		expect(result.ok).toBe(true);
	});

	it('errors on a non-object payload', () => {
		expect(parseCheckpoint(42).ok).toBe(false);
	});

	it('defaults missing nested structures leniently', () => {
		const result = parseCheckpoint({ schema_version: 1 });
		expect(result.ok).toBe(true);
		expect(result.value?.editor.decisions).toEqual([]);
		expect(result.value?.conversation.provider).toBe(null);
	});
});
