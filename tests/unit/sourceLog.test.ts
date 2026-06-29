import { describe, it, expect } from 'vitest';
import {
	parseSessionLog,
	parseCursor,
	toVaultRelative,
} from '../../src/provenance/sourceLog';
import { formatRelativeTime, formatDuration } from '../../src/provenance/format';

describe('parseSessionLog: complete run', () => {
	const raw = {
		session_id: 's1',
		timestamp: '2026-06-29T10:00:00Z',
		source_transcript: '/abs/transcript.json',
		exchanges_total: 10,
		exchanges_processed: 10,
		status: 'completed',
		duration_seconds: 72,
		wiki_pages_created: ['/vault/Notes/A.md'],
		wiki_pages_updated: [],
		cross_links: [{ from_page: 'A', to_page: 'B', display_text: 'see B' }],
		errors: [],
		agents: {
			synthesis: {
				agent_name: 'Synthesis',
				status: 'success',
				duration_seconds: 30,
				output: { drafts: [{ tentative_title: 'A', draft_content: 'body' }] },
			},
			editor: {
				agent_name: 'Editor',
				status: 'success',
				duration_seconds: 12,
				output: {
					decisions: [{ file: 'A.md', action: 'created' }],
					results: [{ page: 'A.md', action: 'created' }],
				},
			},
		},
	};
	const result = parseSessionLog(raw);

	it('parses ok', () => {
		expect(result.ok).toBe(true);
	});

	it('orders known agents synthesis then editor', () => {
		expect(result.value?.agents.map((a) => a.key)).toEqual(['synthesis', 'editor']);
	});

	it('keeps a synthesis draft and an editor decision', () => {
		const synth = result.value?.agents.find((a) => a.key === 'synthesis');
		const editor = result.value?.agents.find((a) => a.key === 'editor');
		expect(synth?.output.drafts[0]?.tentative_title).toBe('A');
		expect(editor?.output.decisions[0]?.file).toBe('A.md');
	});

	it('keeps cross links', () => {
		expect(result.value?.cross_links[0]?.to_page).toBe('B');
	});
});

describe('parseSessionLog: editor decision identifier fallback', () => {
	it('uses draft_title when the session-log decision lacks file', () => {
		const result = parseSessionLog({
			agents: {
				editor: {
					status: 'success',
					output: {
						decisions: [
							{ draft_title: 'Sleep and Memory', action: 'skipped', rationale: 'Duplicate' },
						],
					},
				},
			},
		});
		const editor = result.value?.agents.find((a) => a.key === 'editor');
		expect(editor?.output.decisions[0]?.file).toBe('Sleep and Memory');
		expect(editor?.output.decisions[0]?.action).toBe('skipped');
	});
});

describe('parseSessionLog: partial failure and a missing agent', () => {
	const raw = {
		status: 'partial_failure',
		errors: [{ agent: 'historian', error_type: 'Timeout', message: 'too slow' }],
		agents: {
			synthesis: { status: 'success', duration_seconds: 5 },
			historian: { status: 'error', duration_seconds: 1, error_detail: 'too slow' },
		},
	};
	const result = parseSessionLog(raw);

	it('surfaces the error with agent and message', () => {
		expect(result.value?.errors[0]).toMatchObject({
			agent: 'historian',
			message: 'too slow',
		});
	});

	it('omits the absent editor agent (not rendered as an error)', () => {
		expect(result.value?.agents.map((a) => a.key)).toEqual(['synthesis', 'historian']);
	});

	it('carries the failed agent error detail', () => {
		const historian = result.value?.agents.find((a) => a.key === 'historian');
		expect(historian?.error_detail).toBe('too slow');
	});
});

describe('parseSessionLog: malformed input', () => {
	it('returns ok:false for a non-object payload', () => {
		expect(parseSessionLog('nope').ok).toBe(false);
		expect(parseSessionLog(null).ok).toBe(false);
	});

	it('defaults missing fields without throwing', () => {
		const result = parseSessionLog({});
		expect(result.ok).toBe(true);
		expect(result.value?.agents).toEqual([]);
		expect(result.value?.wiki_pages_created).toEqual([]);
	});
});

describe('parseCursor', () => {
	it('parses a failed cursor with last_error', () => {
		const result = parseCursor({
			schema_version: 1,
			status: 'failed',
			last_error: 'boom',
			checkpoint_number: 3,
			topics_covered_digest: [{ page_title: 'A', gist: 'about A' }],
			meaning_summary: null,
			updated_at: '2026-06-29T10:00:00Z',
		});
		expect(result.ok).toBe(true);
		expect(result.value?.last_error).toBe('boom');
		expect(result.value?.topics_covered_digest[0]?.page_title).toBe('A');
	});

	it('keeps a null meaning summary as null', () => {
		const result = parseCursor({ status: 'complete', meaning_summary: null });
		expect(result.value?.meaning_summary).toBeNull();
	});

	it('returns ok:false for a non-object payload', () => {
		expect(parseCursor(42).ok).toBe(false);
	});
});

describe('toVaultRelative', () => {
	it('strips the vault base prefix when the path is under the vault', () => {
		expect(toVaultRelative('/vault/Notes/A.md', '/vault')).toEqual({
			path: 'Notes/A.md',
			isAbsolute: false,
		});
	});

	it('flags a path outside the vault base as absolute', () => {
		expect(toVaultRelative('/elsewhere/A.md', '/vault')).toEqual({
			path: '/elsewhere/A.md',
			isAbsolute: true,
		});
	});

	it('flags as absolute when the vault base is unknown', () => {
		expect(toVaultRelative('/vault/A.md', '')).toEqual({
			path: '/vault/A.md',
			isAbsolute: true,
		});
	});
});

describe('formatRelativeTime', () => {
	const now = new Date('2026-06-29T12:00:00Z').getTime();

	it('renders just now for very recent times', () => {
		expect(formatRelativeTime('2026-06-29T11:59:40Z', now)).toBe('just now');
	});

	it('renders minutes and hours ago', () => {
		expect(formatRelativeTime('2026-06-29T11:30:00Z', now)).toBe('30 minutes ago');
		expect(formatRelativeTime('2026-06-29T09:00:00Z', now)).toBe('3 hours ago');
	});

	it('renders days ago within a week', () => {
		expect(formatRelativeTime('2026-06-27T12:00:00Z', now)).toBe('2 days ago');
	});

	it('falls back to an absolute string for unparseable input', () => {
		expect(formatRelativeTime('not-a-date', now)).toBe('not-a-date');
	});
});

describe('formatDuration', () => {
	it('renders seconds, minutes, and hours compactly', () => {
		expect(formatDuration(45)).toBe('45s');
		expect(formatDuration(72)).toBe('1m 12s');
		expect(formatDuration(120)).toBe('2m');
		expect(formatDuration(3720)).toBe('1h 2m');
	});

	it('falls back to unknown for non-finite or negative input', () => {
		expect(formatDuration(Number.NaN)).toBe('unknown');
		expect(formatDuration(-1)).toBe('unknown');
	});
});
