import { describe, it, expect } from 'vitest';
import { capitalize, formatTimestamp, providerLabel } from '../../src/provenance/format';

describe('providerLabel', () => {
	it('maps all three provider variants to friendly labels', () => {
		expect(providerLabel('anthropic')).toBe('Claude');
		expect(providerLabel('openai')).toBe('ChatGPT');
		expect(providerLabel(null)).toBe('Local transcript');
	});
});

describe('capitalize', () => {
	it('capitalizes the first letter', () => {
		expect(capitalize('created')).toBe('Created');
		expect(capitalize('high')).toBe('High');
	});

	it('handles an empty string', () => {
		expect(capitalize('')).toBe('');
	});
});

describe('formatTimestamp', () => {
	it('returns the raw string for an unparseable value', () => {
		expect(formatTimestamp('not-a-date')).toBe('not-a-date');
	});

	it('formats a valid ISO timestamp to a non-empty string', () => {
		expect(formatTimestamp('2026-06-28T00:00:00Z').length).toBeGreaterThan(0);
	});
});
