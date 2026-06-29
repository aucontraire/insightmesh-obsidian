import { ItemView, WorkspaceLeaf } from 'obsidian';
import type InsightMeshViewerPlugin from '../main';
import { ProvenanceSummary } from '../provenance/contract';
import { isProvenanceSummary } from '../provenance/guards';
import {
	readCheckpoint,
	scanCheckpointsTouchingPage,
} from '../provenance/history';
import { findDecisionForPage } from '../provenance/select';
import { getAdjacentSnapshots } from '../provenance/snapshots';
import { capitalize, formatTimestamp } from '../provenance/format';
import { CheckpointDetailModal } from './CheckpointDetail';
import { DiffModal, renderDiff } from './DiffView';

export const PROVENANCE_VIEW_TYPE = 'insightmesh-provenance-view';

export class ProvenanceView extends ItemView {
	private readonly plugin: InsightMeshViewerPlugin;
	// Guards against a slow async load overwriting a newer render.
	private renderToken = 0;

	constructor(leaf: WorkspaceLeaf, plugin: InsightMeshViewerPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return PROVENANCE_VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'Provenance';
	}

	getIcon(): string {
		return 'git-branch';
	}

	async onOpen(): Promise<void> {
		this.render();
		this.registerEvent(
			this.app.workspace.on('file-open', () => this.render()),
		);
	}

	async onClose(): Promise<void> {}

	private render(): void {
		const token = ++this.renderToken;
		const root = this.contentEl;
		root.empty();
		root.addClass('insightmesh-provenance');
		root.createEl('h4', { text: 'Provenance' });

		const file = this.app.workspace.getActiveFile();
		if (!file) {
			root.createEl('p', { cls: 'im-empty', text: 'No active note.' });
			return;
		}

		root.createEl('div', { cls: 'im-page-title', text: file.basename });

		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		const provenance: unknown = frontmatter?.provenance;
		if (!isProvenanceSummary(provenance)) {
			root.createEl('p', {
				cls: 'im-empty',
				text: 'No provenance for this page.',
			});
			return;
		}

		this.renderSummary(root, provenance);

		const checkpointEl = root.createDiv({ cls: 'im-checkpoint-info' });
		checkpointEl.setText('Loading latest checkpoint...');
		void this.renderCheckpointInfo(checkpointEl, provenance, file.path, token);

		const listEl = root.createDiv({ cls: 'im-checkpoint-list' });
		listEl.setText('Loading checkpoints...');
		void this.renderCheckpointList(listEl, file.path, token);

		this.renderCompare(root, file.basename);
	}

	private renderCompare(root: HTMLElement, pageBasename: string): void {
		const section = root.createDiv({ cls: 'im-compare' });
		const button = section.createEl('button', {
			cls: 'im-compare-btn',
			text: 'Compare adjacent versions',
		});
		const output = section.createDiv({ cls: 'im-compare-output' });
		button.addEventListener('click', () => {
			void this.runCompare(output, pageBasename);
		});
	}

	private async runCompare(
		output: HTMLElement,
		pageBasename: string,
	): Promise<void> {
		output.empty();
		output.setText('Comparing...');
		const pair = await getAdjacentSnapshots(
			this.app,
			this.plugin.settings.historyPath,
			pageBasename,
		);
		output.empty();

		if (!pair.available || pair.oldText === undefined || pair.newText === undefined) {
			output.createEl('p', {
				cls: 'im-empty',
				text: pair.reason ?? 'Nothing to compare yet.',
			});
			return;
		}

		if (this.plugin.settings.diffDisplay === 'modal') {
			new DiffModal(this.app, pair.oldText, pair.newText).open();
		} else {
			renderDiff(output, pair.oldText, pair.newText);
		}
	}

	private async renderCheckpointList(
		el: HTMLElement,
		pagePath: string,
		token: number,
	): Promise<void> {
		const touches = await scanCheckpointsTouchingPage(
			this.app,
			this.plugin.settings.historyPath,
			pagePath,
		);
		if (token !== this.renderToken) {
			return;
		}

		el.empty();
		el.createEl('div', { cls: 'im-field-label', text: 'Checkpoints' });
		if (touches.length === 0) {
			el.createEl('p', {
				cls: 'im-empty',
				text: 'No checkpoints reference this page.',
			});
			return;
		}

		const list = el.createEl('ul', { cls: 'im-checkpoint-items' });
		for (const touch of touches) {
			const item = list.createEl('li');
			const link = item.createEl('a', {
				cls: 'im-checkpoint-link',
				text: `${touch.checkpoint.checkpoint_id} (${formatTimestamp(
					touch.checkpoint.timestamp,
				)})`,
			});
			link.addEventListener('click', (evt) => {
				evt.preventDefault();
				new CheckpointDetailModal(
					this.plugin,
					touch.checkpoint,
					pagePath,
				).open();
			});
		}
	}

	private renderSummary(root: HTMLElement, summary: ProvenanceSummary): void {
		const list = root.createEl('dl', { cls: 'im-summary' });
		this.addRow(list, 'Latest action', capitalize(summary.latest_action));
		this.addRow(list, 'Confidence', capitalize(summary.latest_confidence));
		this.addRow(list, 'Total edits', String(summary.total_edits));
		this.addRow(list, 'Exchanges', String(summary.exchange_count));
		this.addRow(
			list,
			'Conversations',
			summary.conversations.length > 0
				? summary.conversations.join(', ')
				: 'none recorded',
		);
	}

	private addRow(list: HTMLElement, label: string, value: string): void {
		list.createEl('dt', { text: label });
		list.createEl('dd', { text: value });
	}

	private async renderCheckpointInfo(
		el: HTMLElement,
		summary: ProvenanceSummary,
		pagePath: string,
		token: number,
	): Promise<void> {
		const result = await readCheckpoint(this.app, summary.latest_checkpoint);
		// A newer render started while we were reading; abandon this update.
		if (token !== this.renderToken) {
			return;
		}

		el.empty();
		if (!result.ok || !result.value) {
			el.addClass('im-error');
			el.setText(
				`Latest checkpoint unavailable: ${result.error ?? 'unknown error'}`,
			);
			return;
		}

		const checkpoint = result.value;
		el.createEl('div', {
			cls: 'im-checkpoint-time',
			text: `Latest checkpoint: ${formatTimestamp(checkpoint.timestamp)}`,
		});

		const openButton = el.createEl('button', {
			cls: 'im-open-checkpoint',
			text: 'Open latest checkpoint',
		});
		openButton.addEventListener('click', () => {
			new CheckpointDetailModal(this.plugin, checkpoint, pagePath).open();
		});

		const decision = findDecisionForPage(checkpoint, pagePath);
		const driftEl = el.createDiv({ cls: 'im-drift' });
		if (!decision) {
			driftEl.addClass('im-drift-unknown');
			driftEl.setText('Latest checkpoint does not reference this page.');
			return;
		}

		const diverged: string[] = [];
		if (decision.action !== summary.latest_action) {
			diverged.push('action');
		}
		if (decision.confidence !== summary.latest_confidence) {
			diverged.push('confidence');
		}

		if (diverged.length === 0) {
			driftEl.addClass('im-drift-aligned');
			driftEl.setText('Summary matches the latest checkpoint.');
		} else {
			driftEl.addClass('im-drift-diverged');
			driftEl.setText(
				`Summary diverges from the latest checkpoint: ${diverged.join(', ')}.`,
			);
		}
	}
}
