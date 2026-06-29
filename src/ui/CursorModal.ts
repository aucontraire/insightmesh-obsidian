import { Component, MarkdownRenderer, Modal } from 'obsidian';
import type InsightMeshViewerPlugin from '../main';
import { Cursor, parseCursor } from '../provenance/sourceLog';
import { formatRelativeTime } from '../provenance/format';
import { addRow } from './decisionView';

// Structured cursor (resume and coverage state) view. Leads with the
// topics-covered digest, the genuinely useful signal of what the pipeline
// considers already covered. Diagnostic fields are demoted (FR-006). Gists
// render as markdown via the host renderer (FR-013). Read-only (FR-015).
export class CursorModal extends Modal {
	private readonly rawText: string;
	private readonly sourcePath: string;
	private readonly renderComponent = new Component();
	private showRaw = false;

	constructor(plugin: InsightMeshViewerPlugin, rawText: string, sourcePath: string) {
		super(plugin.app);
		this.rawText = rawText;
		this.sourcePath = sourcePath;
	}

	onOpen(): void {
		this.renderComponent.load();
		this.render();
	}

	onClose(): void {
		this.renderComponent.unload();
		this.contentEl.empty();
	}

	private render(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('insightmesh-cursor');

		contentEl.createEl('h3', { text: 'Cursor' });
		this.renderRawToggle(contentEl);

		if (this.showRaw) {
			contentEl.createEl('pre', { cls: 'im-raw', text: this.rawText });
			return;
		}

		const outcome = this.parse();
		if (outcome.kind === 'error') {
			contentEl.createEl('p', {
				cls: 'im-error',
				text: `${outcome.message} Use the raw toggle to view the file.`,
			});
			return;
		}

		const cursor = outcome.value;
		this.renderSummary(contentEl, cursor);
		this.renderDigest(contentEl, cursor);
		this.renderSecondary(contentEl, cursor);
	}

	// Distinguish the two unreadable causes so the reader sees a clear note
	// (FR-012, SC-005). A valid object with missing fields still parses ok and
	// renders its recognized parts via the permissive parser.
	private parse(): { kind: 'ok'; value: Cursor } | { kind: 'error'; message: string } {
		let data: unknown;
		try {
			data = JSON.parse(this.rawText);
		} catch {
			return { kind: 'error', message: 'This file is not valid JSON.' };
		}
		const result = parseCursor(data);
		if (!result.ok || !result.value) {
			return { kind: 'error', message: 'This file is not in the expected shape.' };
		}
		return { kind: 'ok', value: result.value };
	}

	private renderRawToggle(root: HTMLElement): void {
		const button = root.createEl('button', {
			cls: 'im-link-button im-raw-toggle',
			text: this.showRaw ? 'Show structured' : 'Show raw',
		});
		button.addEventListener('click', () => {
			this.showRaw = !this.showRaw;
			this.render();
		});
	}

	private renderSummary(root: HTMLElement, cursor: Cursor): void {
		const header = root.createDiv({ cls: 'im-cursor-header' });
		header.createEl('span', { cls: 'im-field-label', text: 'Status' });
		this.statusBadge(header, cursor.status);

		const meta = root.createEl('dl', { cls: 'im-cursor-meta' });
		addRow(meta, 'Checkpoint', String(cursor.checkpoint_number));
		if (cursor.updated_at.length > 0) {
			addRow(meta, 'Updated', formatRelativeTime(cursor.updated_at));
		}
		if (cursor.last_error !== null && cursor.last_error.length > 0) {
			addRow(meta, 'Error', cursor.last_error);
		}
	}

	private renderDigest(root: HTMLElement, cursor: Cursor): void {
		root.createEl('div', { cls: 'im-field-label', text: 'Topics covered' });
		if (cursor.topics_covered_digest.length === 0) {
			root.createEl('p', { cls: 'im-empty', text: 'No topics recorded yet.' });
			return;
		}
		const list = root.createDiv({ cls: 'im-topic-cards' });
		for (const topic of cursor.topics_covered_digest) {
			const card = list.createDiv({ cls: 'im-topic-card' });
			card.createEl('div', { cls: 'im-topic-title', text: topic.page_title });
			if (topic.gist.length > 0) {
				const gist = card.createDiv({ cls: 'im-topic-gist' });
				void MarkdownRenderer.render(this.app, topic.gist, gist, this.sourcePath, this.renderComponent);
			}
		}
	}

	private renderSecondary(root: HTMLElement, cursor: Cursor): void {
		const rows: [string, string][] = [];
		if (cursor.conversation_id !== null && cursor.conversation_id.length > 0) {
			rows.push(['Conversation id', cursor.conversation_id]);
		}
		if (cursor.export_path.length > 0) {
			rows.push(['Export path', cursor.export_path]);
		}
		rows.push(['Last processed exchange', String(cursor.last_processed_exchange_index)]);
		if (rows.length === 0) {
			return;
		}
		const details = root.createEl('details', { cls: 'im-cursor-secondary' });
		details.createEl('summary', { text: 'Details' });
		const meta = details.createEl('dl', { cls: 'im-cursor-meta' });
		for (const [label, value] of rows) {
			addRow(meta, label, value);
		}
	}

	private statusBadge(parent: HTMLElement, status: string): void {
		const normalized = status.toLowerCase();
		let cls = 'im-badge-neutral';
		if (['complete', 'completed', 'success'].includes(normalized)) {
			cls = 'im-badge-ok';
		} else if (['interrupted', 'partial_failure'].includes(normalized)) {
			cls = 'im-badge-warn';
		} else if (['failed', 'error'].includes(normalized)) {
			cls = 'im-badge-error';
		}
		parent.createSpan({ cls: `im-badge ${cls}`, text: status.length > 0 ? status : 'unknown' });
	}
}
