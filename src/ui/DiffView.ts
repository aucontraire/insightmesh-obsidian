import { App, Modal } from 'obsidian';
import { buildDiffModel } from '../provenance/diffModel';

// Render a GitHub-style unified diff: collapsed hunks with a line-number gutter
// and friendly separators. All content is built as text (FR-014); no HTML is
// injected, so untrusted snapshot content renders as inert text.
export function renderDiff(
	container: HTMLElement,
	oldText: string,
	newText: string,
): void {
	container.empty();

	const model = buildDiffModel(oldText, newText);
	if (model.identical) {
		container.createEl('p', {
			cls: 'im-empty',
			text: 'No differences between the two versions.',
		});
		return;
	}

	const root = container.createDiv({ cls: 'im-diff' });
	for (const row of model.rows) {
		if (row.type === 'separator') {
			const sep = root.createDiv({ cls: 'im-diff-sep' });
			const plural = row.hiddenLines === 1 ? 'line' : 'lines';
			sep.setText(
				`${row.hiddenLines} unchanged ${plural} (around line ${row.newStart})`,
			);
			continue;
		}

		const kindCls =
			row.kind === 'add'
				? 'im-diff-add'
				: row.kind === 'del'
					? 'im-diff-del'
					: 'im-diff-ctx';
		const line = root.createDiv({ cls: `im-diff-line ${kindCls}` });

		const gutter = line.createSpan({ cls: 'im-diff-gutter' });
		gutter.createSpan({
			cls: 'im-diff-num',
			text: row.oldLine === null ? '' : String(row.oldLine),
		});
		gutter.createSpan({
			cls: 'im-diff-num',
			text: row.newLine === null ? '' : String(row.newLine),
		});

		const sign = row.kind === 'add' ? '+' : row.kind === 'del' ? '-' : ' ';
		line.createSpan({ cls: 'im-diff-sign', text: sign });
		line.createSpan({ cls: 'im-diff-text', text: row.text });
	}
}

export class DiffModal extends Modal {
	private readonly oldText: string;
	private readonly newText: string;

	constructor(app: App, oldText: string, newText: string) {
		super(app);
		this.oldText = oldText;
		this.newText = newText;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('insightmesh-diff');
		contentEl.createEl('h3', { text: 'Snapshot diff' });
		renderDiff(contentEl, this.oldText, this.newText);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
