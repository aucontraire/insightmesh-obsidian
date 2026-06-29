import { App, Modal } from 'obsidian';
import { diffLines } from 'diff';

// Render a unified line diff into a container, additions and removals
// distinguishable (FR-010).
export function renderDiff(
	container: HTMLElement,
	oldText: string,
	newText: string,
): void {
	container.empty();
	const pre = container.createEl('pre', { cls: 'im-diff' });

	for (const part of diffLines(oldText, newText)) {
		const cls = part.added
			? 'im-diff-add'
			: part.removed
				? 'im-diff-del'
				: 'im-diff-ctx';
		const prefix = part.added ? '+' : part.removed ? '-' : ' ';

		const lines = part.value.split('\n');
		if (lines.length > 0 && lines[lines.length - 1] === '') {
			lines.pop();
		}
		for (const line of lines) {
			pre.createEl('div', { cls, text: `${prefix}${line}` });
		}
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
