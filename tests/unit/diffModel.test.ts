import { describe, it, expect } from 'vitest';
import {
	buildDiffModel,
	DiffLineRow,
	DiffSeparatorRow,
} from '../../src/provenance/diffModel';

const lines = (n: number): string =>
	Array.from({ length: n }, (_, i) => `L${i + 1}`).join('\n') + '\n';

function lineRows(rows: { type: string }[]): DiffLineRow[] {
	return rows.filter((r): r is DiffLineRow => r.type === 'line');
}
function separators(rows: { type: string }[]): DiffSeparatorRow[] {
	return rows.filter((r): r is DiffSeparatorRow => r.type === 'separator');
}

describe('buildDiffModel: identical input', () => {
	it('reports identical and emits no rows', () => {
		const text = 'a\nb\nc\n';
		const model = buildDiffModel(text, text);
		expect(model.identical).toBe(true);
		expect(model.rows).toEqual([]);
	});
});

describe('buildDiffModel: single change in a long page', () => {
	const old = lines(10);
	const next = old.replace('L5', 'L5x');
	const model = buildDiffModel(old, next, 3);

	it('is not identical', () => {
		expect(model.identical).toBe(false);
	});

	it('collapses the lines before the change into a leading separator', () => {
		const first = model.rows[0] as DiffSeparatorRow;
		expect(first.type).toBe('separator');
		expect(first.hiddenLines).toBe(1); // L1
	});

	it('collapses the lines after the change into a trailing separator', () => {
		const last = model.rows[model.rows.length - 1] as DiffSeparatorRow;
		expect(last.type).toBe('separator');
		expect(last.hiddenLines).toBe(2); // L9, L10
	});

	it('marks the removed and added lines with correct numbers', () => {
		const del = lineRows(model.rows).find((r) => r.text === 'L5');
		const add = lineRows(model.rows).find((r) => r.text === 'L5x');
		expect(del).toMatchObject({ kind: 'del', oldLine: 5, newLine: null });
		expect(add).toMatchObject({ kind: 'add', oldLine: null, newLine: 5 });
	});

	it('shows both line numbers for context lines', () => {
		const ctx = lineRows(model.rows).find((r) => r.text === 'L6');
		expect(ctx).toMatchObject({ kind: 'context', oldLine: 6, newLine: 6 });
	});
});

describe('buildDiffModel: two far-apart changes', () => {
	const old = lines(20);
	const next = old.replace('L3', 'L3x').replace('L17', 'L17x');
	const model = buildDiffModel(old, next, 3);

	it('produces two added lines separated by a collapsed region', () => {
		const adds = lineRows(model.rows).filter((r) => r.kind === 'add');
		expect(adds.map((r) => r.text)).toEqual(['L3x', 'L17x']);
		const addIndexes = model.rows
			.map((r, i) => ({ r, i }))
			.filter(({ r }) => r.type === 'line' && r.kind === 'add')
			.map(({ i }) => i);
		const between = model.rows.slice(addIndexes[0]! + 1, addIndexes[1]!);
		expect(between.some((r) => r.type === 'separator')).toBe(true);
	});
});

describe('buildDiffModel: change near the start (no blank padding)', () => {
	it('does not emit a leading separator when the change is at line 1', () => {
		const old = lines(8);
		const next = old.replace('L1', 'L1x');
		const model = buildDiffModel(old, next, 3);
		expect(model.rows[0]?.type).toBe('line');
	});
});

describe('buildDiffModel: created page (empty old side)', () => {
	it('renders all additions with no old line numbers and no bogus separator', () => {
		const model = buildDiffModel('', 'A\nB\n', 3);
		expect(model.identical).toBe(false);
		const rows = lineRows(model.rows);
		expect(rows.every((r) => r.kind === 'add' && r.oldLine === null)).toBe(true);
		expect(separators(model.rows)).toEqual([]);
	});
});
