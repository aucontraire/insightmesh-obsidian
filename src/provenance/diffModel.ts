import { structuredPatch } from 'diff';

// Pure diff render model. Turns two snapshot texts into a flat sequence of
// rows (collapsed-region separators + diff lines with old/new line numbers)
// using diff.structuredPatch. No obsidian import, so it is unit-testable.

export type DiffLineKind = 'context' | 'add' | 'del';

export interface DiffSeparatorRow {
	type: 'separator';
	hiddenLines: number; // unchanged lines collapsed here (> 0)
	oldStart: number; // old-side line where visible content resumes
	newStart: number; // new-side line where visible content resumes
}

export interface DiffLineRow {
	type: 'line';
	kind: DiffLineKind;
	oldLine: number | null; // null for added lines
	newLine: number | null; // null for removed lines
	text: string; // line content without the +/-/space prefix
}

export type DiffRow = DiffSeparatorRow | DiffLineRow;

export interface DiffModel {
	rows: DiffRow[];
	identical: boolean;
}

function countLines(text: string): number {
	if (text.length === 0) {
		return 0;
	}
	const parts = text.split('\n');
	// A trailing newline yields a final empty element that is not a real line.
	return text.endsWith('\n') ? parts.length - 1 : parts.length;
}

export function buildDiffModel(
	oldText: string,
	newText: string,
	context = 3,
): DiffModel {
	const patch = structuredPatch('', '', oldText, newText, '', '', { context });
	if (patch.hunks.length === 0) {
		return { rows: [], identical: true };
	}

	const rows: DiffRow[] = [];
	const totalOld = countLines(oldText);
	let prevOldEnd = 1; // next old-side line not yet consumed
	let prevNewEnd = 1;

	for (const hunk of patch.hunks) {
		const hiddenBefore = hunk.oldStart - prevOldEnd;
		if (hiddenBefore > 0) {
			rows.push({
				type: 'separator',
				hiddenLines: hiddenBefore,
				oldStart: hunk.oldStart,
				newStart: hunk.newStart,
			});
		}

		let oldLine = hunk.oldStart;
		let newLine = hunk.newStart;
		for (const raw of hunk.lines) {
			const marker = raw.charAt(0);
			const text = raw.slice(1);
			if (marker === '+') {
				rows.push({ type: 'line', kind: 'add', oldLine: null, newLine, text });
				newLine++;
			} else if (marker === '-') {
				rows.push({ type: 'line', kind: 'del', oldLine, newLine: null, text });
				oldLine++;
			} else if (marker === '\\') {
				// "\ No newline at end of file"; not a real content line.
				continue;
			} else {
				rows.push({ type: 'line', kind: 'context', oldLine, newLine, text });
				oldLine++;
				newLine++;
			}
		}
		prevOldEnd = oldLine;
		prevNewEnd = newLine;
	}

	const trailing = totalOld - prevOldEnd + 1;
	if (trailing > 0) {
		rows.push({
			type: 'separator',
			hiddenLines: trailing,
			oldStart: prevOldEnd,
			newStart: prevNewEnd,
		});
	}

	return { rows, identical: false };
}
