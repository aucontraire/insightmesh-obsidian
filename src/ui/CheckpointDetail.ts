import { Component, MarkdownRenderer, Modal, Notice, TFile } from 'obsidian';
import type InsightMeshViewerPlugin from '../main';
import {
	CheckpointRecord,
	EditorDecision,
	SUPPORTED_SCHEMA_VERSION,
} from '../provenance/contract';
import { capitalize, formatTimestamp, providerLabel } from '../provenance/format';
import { RawTextModal } from './RawTextModal';

// Readable detail view for a single checkpoint (FR-005, FR-006, FR-007).
// Renders rationale as markdown and never shows the raw record as the primary view.
export class CheckpointDetailModal extends Modal {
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
		this.addRow(meta, 'Conversation', providerLabel(checkpoint.conversation.provider));
		if (checkpoint.conversation.models_used.length > 0) {
			this.addRow(meta, 'Models', checkpoint.conversation.models_used.join(', '));
		}
		this.addRow(meta, 'Time', formatTimestamp(checkpoint.timestamp));

		if (checkpoint.editor.decisions.length === 0) {
			contentEl.createEl('p', {
				cls: 'im-empty',
				text: 'No decisions recorded in this checkpoint.',
			});
		} else {
			for (const decision of checkpoint.editor.decisions) {
				this.renderDecision(contentEl, decision);
			}
		}

		this.renderLinks(contentEl);
	}

	onClose(): void {
		this.renderComponent.unload();
		this.contentEl.empty();
	}

	private addRow(list: HTMLElement, label: string, value: string): void {
		list.createEl('dt', { text: label });
		list.createEl('dd', { text: value });
	}

	private renderDecision(root: HTMLElement, decision: EditorDecision): void {
		const section = root.createDiv({ cls: 'im-decision' });
		section.createEl('h4', { text: decision.file });

		const meta = section.createEl('dl', { cls: 'im-decision-meta' });
		this.addRow(meta, 'Action', capitalize(decision.action));
		this.addRow(meta, 'Confidence', capitalize(decision.confidence));
		if (decision.exchange_indices.length > 0) {
			this.addRow(meta, 'Exchanges', decision.exchange_indices.join(', '));
		}

		section.createEl('div', { cls: 'im-field-label', text: 'Rationale' });
		const rationale = section.createDiv({ cls: 'im-rationale' });
		void MarkdownRenderer.render(
			this.app,
			decision.rationale,
			rationale,
			this.sourcePath,
			this.renderComponent,
		);

		const signalKeys = Object.keys(decision.signals);
		if (signalKeys.length > 0) {
			section.createEl('div', { cls: 'im-field-label', text: 'Signals' });
			const signals = section.createEl('dl', { cls: 'im-signals' });
			for (const key of signalKeys) {
				this.addRow(signals, key, this.stringifySignal(decision.signals[key]));
			}
		}
	}

	private stringifySignal(value: unknown): string {
		if (typeof value === 'string') {
			return value;
		}
		if (typeof value === 'number' || typeof value === 'boolean') {
			return String(value);
		}
		try {
			return JSON.stringify(value);
		} catch {
			return String(value);
		}
	}

	private renderLinks(root: HTMLElement): void {
		const { session_log, cursor } = this.checkpoint.links;
		const targets: { label: string; path: string | null }[] = [
			{ label: 'Session log', path: session_log },
			{ label: 'Cursor', path: cursor },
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
			const link = section.createEl('button', {
				cls: 'im-link-button im-link',
				text: target.label,
			});
			link.addEventListener('click', () => {
				void this.openPath(path);
			});
		}
	}

	private async openPath(path: string): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) {
			await this.app.workspace.getLeaf(false).openFile(file);
			this.close();
			return;
		}

		// Session logs and cursors live under dot-folders (.logs/) that Obsidian
		// does not index as notes, so there is no TFile to open. Read the file
		// directly (read-only) and show its content in a modal instead.
		if (await this.app.vault.adapter.exists(path)) {
			const text = await this.app.vault.adapter.read(path);
			new RawTextModal(this.app, path, text).open();
			return;
		}

		new Notice(`Cannot open: ${path}`);
	}
}
