import { App, Modal } from 'obsidian';

// Read-only viewer for a file that Obsidian does not index as a note (for
// example session logs under .logs/). Shows the raw text; never edits it.
export class RawTextModal extends Modal {
	private readonly heading: string;
	private readonly text: string;

	constructor(app: App, heading: string, text: string) {
		super(app);
		this.heading = heading;
		this.text = text;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('insightmesh-raw');
		contentEl.createEl('h3', { text: this.heading });
		contentEl.createEl('pre', { cls: 'im-raw', text: this.text });
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
