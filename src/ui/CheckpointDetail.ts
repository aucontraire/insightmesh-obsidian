import { Component, Modal, Notice } from 'obsidian';
import type InsightMeshViewerPlugin from '../main';
import { CheckpointRecord, SUPPORTED_SCHEMA_VERSION } from '../provenance/contract';
import { formatTimestamp, providerLabel } from '../provenance/format';
import { addRow, renderDecision } from './decisionView';
import { RunLogModal } from './RunLogModal';
import { CursorModal } from './CursorModal';

type SourceKind = 'session_log' | 'cursor';

// Readable detail view for a single checkpoint (FR-005, FR-006, FR-007).
// Renders rationale as markdown and never shows the raw record as the primary view.
export class CheckpointDetailModal extends Modal {
	private readonly plugin: InsightMeshViewerPlugin;
	private readonly checkpoint: CheckpointRecord;
	private readonly sourcePath: string;
	// Owns the lifecycle of any markdown rendered in this modal.
	private readonly renderComponent = new Component();

	constructor(
		plugin: InsightMeshViewerPlugin,
		checkpoint: CheckpointRecord,
		sourcePath: string,
	) {
		super(plugin.app);
		this.plugin = plugin;
		this.checkpoint = checkpoint;
		this.sourcePath = sourcePath;
	}

	onOpen(): void {
		this.renderComponent.load();
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('insightmesh-checkpoint-detail');

		const checkpoint = this.checkpoint;
		contentEl.createEl('h3', { text: `Checkpoint ${checkpoint.checkpoint_id}` });

		if (checkpoint.schema_version !== SUPPORTED_SCHEMA_VERSION) {
			contentEl.createEl('p', {
				cls: 'im-error',
				text: `Unsupported provenance version (${String(
					checkpoint.schema_version,
				)}). Showing what can be read.`,
			});
		}

		const meta = contentEl.createEl('dl', { cls: 'im-cp-meta' });
		addRow(meta, 'Conversation', providerLabel(checkpoint.conversation.provider));
		if (checkpoint.conversation.models_used.length > 0) {
			addRow(meta, 'Models', checkpoint.conversation.models_used.join(', '));
		}
		addRow(meta, 'Time', formatTimestamp(checkpoint.timestamp));

		if (checkpoint.editor.decisions.length === 0) {
			contentEl.createEl('p', {
				cls: 'im-empty',
				text: 'No decisions recorded in this checkpoint.',
			});
		} else {
			for (const decision of checkpoint.editor.decisions) {
				renderDecision(this.app, contentEl, decision, this.sourcePath, this.renderComponent);
			}
		}

		this.renderLinks(contentEl);
	}

	onClose(): void {
		this.renderComponent.unload();
		this.contentEl.empty();
	}

	private renderLinks(root: HTMLElement): void {
		const { session_log, cursor } = this.checkpoint.links;
		const targets: { label: string; kind: SourceKind; path: string | null }[] = [
			{ label: 'Session log', kind: 'session_log', path: session_log },
			{ label: 'Cursor', kind: 'cursor', path: cursor },
		];

		const section = root.createDiv({ cls: 'im-links' });
		section.createEl('div', { cls: 'im-field-label', text: 'Source' });
		for (const target of targets) {
			if (target.path === null) {
				section.createEl('span', {
					cls: 'im-link-disabled',
					text: `${target.label} (unavailable)`,
				});
				continue;
			}
			const path = target.path;
			const kind = target.kind;
			const link = section.createEl('button', {
				cls: 'im-link-button im-link',
				text: target.label,
			});
			link.addEventListener('click', () => {
				void this.openSource(kind, path);
			});
		}
	}

	// Open the structured run-log or cursor view. Session logs and cursors live
	// under dot-folders (.logs/) that Obsidian does not index as notes, so they
	// are read directly (read-only) and rendered in a structured modal.
	private async openSource(kind: SourceKind, path: string): Promise<void> {
		if (!(await this.app.vault.adapter.exists(path))) {
			new Notice(`Cannot open: ${path}`);
			return;
		}
		const text = await this.app.vault.adapter.read(path);
		if (kind === 'session_log') {
			new RunLogModal(this.plugin, text, path).open();
		} else {
			new CursorModal(this.plugin, text, path).open();
		}
	}
}
