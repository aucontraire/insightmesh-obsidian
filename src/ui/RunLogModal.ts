import { Component, FileSystemAdapter, MarkdownRenderer, Modal } from 'obsidian';
import type InsightMeshViewerPlugin from '../main';
import {
	AgentRun,
	Draft,
	EditorResult,
	parseSessionLog,
	SessionLog,
	TopicDigestEntry,
	toVaultRelative,
} from '../provenance/sourceLog';
import { capitalize, formatDuration, formatTimestamp } from '../provenance/format';
import { addRow, renderDecision } from './decisionView';

// Opening lines of a draft, plain text, as the collapsed preview (FR-008).
function previewText(content: string): string {
	const lines = content.split('\n').filter((line) => line.trim().length > 0);
	const head = lines.slice(0, 2).join(' ');
	return head.length > 160 ? `${head.slice(0, 160)}...` : head;
}

// Structured run-log (pipeline trace) view for a session log. Shows what RAN
// during a batch: overall status, timing, created/updated pages, errors, and a
// per-agent record. All content is built as text or rendered as markdown via
// the host renderer (FR-013); no HTML is injected. Read-only (FR-015).
export class RunLogModal extends Modal {
	private readonly plugin: InsightMeshViewerPlugin;
	private readonly rawText: string;
	private readonly sourcePath: string;
	private readonly renderComponent = new Component();
	private showRaw = false;

	constructor(plugin: InsightMeshViewerPlugin, rawText: string, sourcePath: string) {
		super(plugin.app);
		this.plugin = plugin;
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
		contentEl.addClass('insightmesh-run-log');

		contentEl.createEl('h3', { text: 'Run log' });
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

		const parsed = outcome.value;
		this.renderSummary(contentEl, parsed);
		this.renderPages(contentEl, parsed);
		this.renderErrors(contentEl, parsed);
		this.renderAgents(contentEl, parsed);
		this.renderCrossLinks(contentEl, parsed);
	}

	// Distinguish the two unreadable causes so the reader sees a clear note
	// (FR-012, SC-005). A valid object with missing fields still parses ok and
	// renders its recognized parts via the permissive parser.
	private parse(): { kind: 'ok'; value: SessionLog } | { kind: 'error'; message: string } {
		let data: unknown;
		try {
			data = JSON.parse(this.rawText);
		} catch {
			return { kind: 'error', message: 'This session log is not valid JSON.' };
		}
		const result = parseSessionLog(data);
		if (!result.ok || !result.value) {
			return { kind: 'error', message: 'This session log is not in the expected shape.' };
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

	private renderSummary(root: HTMLElement, log: SessionLog): void {
		const header = root.createDiv({ cls: 'im-run-header' });
		header.createEl('span', { cls: 'im-field-label', text: 'Status' });
		this.statusBadge(header, log.status);

		const meta = root.createEl('dl', { cls: 'im-run-meta' });
		if (log.timestamp.length > 0) {
			addRow(meta, 'Ran', formatTimestamp(log.timestamp));
		}
		addRow(meta, 'Duration', formatDuration(log.duration_seconds));
		addRow(meta, 'Exchanges', `${log.exchanges_processed} of ${log.exchanges_total}`);
	}

	private renderPages(root: HTMLElement, log: SessionLog): void {
		this.renderPageList(root, 'Pages created', log.wiki_pages_created);
		this.renderPageList(root, 'Pages updated', log.wiki_pages_updated);
	}

	private renderPageList(root: HTMLElement, label: string, paths: string[]): void {
		if (paths.length === 0) {
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: label });
		const list = root.createEl('ul', { cls: 'im-run-pages' });
		const base = this.vaultBasePath();
		for (const path of paths) {
			const rel = toVaultRelative(path, base);
			const item = list.createEl('li');
			item.createSpan({ text: rel.path });
			if (rel.isAbsolute) {
				item.createSpan({ cls: 'im-path-note', text: ' (absolute path)' });
			}
		}
	}

	private renderErrors(root: HTMLElement, log: SessionLog): void {
		if (log.errors.length === 0) {
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: 'Errors' });
		const list = root.createEl('ul', { cls: 'im-run-errors' });
		for (const error of log.errors) {
			const item = list.createEl('li');
			item.createSpan({ cls: 'im-run-error-agent', text: `${error.agent}: ` });
			const detail = error.error_type.length > 0 ? `${error.error_type}, ${error.message}` : error.message;
			item.createSpan({ text: detail });
		}
	}

	private renderAgents(root: HTMLElement, log: SessionLog): void {
		if (log.agents.length === 0) {
			root.createEl('p', { cls: 'im-empty', text: 'No agent activity recorded.' });
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: 'Agents' });
		for (const agent of log.agents) {
			this.renderAgent(root, agent);
		}
	}

	private renderAgent(root: HTMLElement, agent: AgentRun): void {
		const section = root.createDiv({ cls: 'im-agent' });
		const head = section.createDiv({ cls: 'im-agent-head' });
		head.createSpan({ cls: 'im-agent-name', text: capitalize(agent.agent_name) });
		this.statusBadge(head, agent.status);
		head.createSpan({ cls: 'im-agent-duration', text: formatDuration(agent.duration_seconds) });
		if (agent.error_detail !== null && agent.error_detail.length > 0) {
			section.createEl('div', { cls: 'im-agent-error', text: agent.error_detail });
		}

		// Drill-down: what the agent produced, including work that did not land
		// (FR-007, FR-010). The Editor's decisions reuse the shared renderer
		// (FR-009).
		const out = agent.output;
		this.renderDrafts(section, 'Drafts', out.drafts);
		this.renderDrafts(section, 'Augmented drafts', out.augmented_drafts);
		this.renderTopics(section, out.topics_covered_increment);
		for (const decision of out.decisions) {
			renderDecision(this.app, section, decision, this.sourcePath, this.renderComponent);
		}
		this.renderResults(section, out.results);

		if (agent.input_summary.length > 0) {
			const details = section.createEl('details', { cls: 'im-agent-input' });
			details.createEl('summary', { text: 'Input summary' });
			details.createEl('div', { text: agent.input_summary });
		}
	}

	private renderDrafts(root: HTMLElement, label: string, drafts: Draft[]): void {
		if (drafts.length === 0) {
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: label });
		for (const draft of drafts) {
			this.renderDraftCard(root, draft);
		}
	}

	private renderDraftCard(root: HTMLElement, draft: Draft): void {
		const card = root.createDiv({ cls: 'im-draft' });
		card.createEl('div', {
			cls: 'im-draft-title',
			text: draft.tentative_title.length > 0 ? draft.tentative_title : 'Untitled draft',
		});

		const bits: string[] = [];
		if (draft.suggested_tags.length > 0) {
			bits.push(`Tags: ${draft.suggested_tags.join(', ')}`);
		}
		if (draft.exchange_indices.length > 0) {
			bits.push(`Exchanges: ${draft.exchange_indices.join(', ')}`);
		}
		if (bits.length > 0) {
			card.createEl('div', { cls: 'im-draft-meta', text: bits.join('   ') });
		}

		if (draft.draft_content.length > 0) {
			const details = card.createEl('details', { cls: 'im-draft-content' });
			details.createEl('summary', { text: previewText(draft.draft_content) });
			const body = details.createDiv({ cls: 'im-draft-full' });
			void MarkdownRenderer.render(
				this.app,
				draft.draft_content,
				body,
				this.sourcePath,
				this.renderComponent,
			);
		}
	}

	private renderTopics(root: HTMLElement, topics: TopicDigestEntry[]): void {
		if (topics.length === 0) {
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: 'Topics recorded' });
		const list = root.createEl('ul', { cls: 'im-run-topics' });
		for (const topic of topics) {
			const item = list.createEl('li');
			item.createSpan({ cls: 'im-topic-title', text: topic.page_title });
			if (topic.gist.length > 0) {
				item.createSpan({ cls: 'im-path-note', text: `: ${topic.gist}` });
			}
		}
	}

	private renderResults(root: HTMLElement, results: EditorResult[]): void {
		if (results.length === 0) {
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: 'Results' });
		const list = root.createEl('ul', { cls: 'im-run-results' });
		for (const result of results) {
			const item = list.createEl('li');
			item.createSpan({ text: result.page });
			if (result.action.length > 0) {
				item.createSpan({ cls: 'im-path-note', text: ` (${capitalize(result.action)})` });
			}
		}
	}

	private renderCrossLinks(root: HTMLElement, log: SessionLog): void {
		if (log.cross_links.length === 0) {
			return;
		}
		root.createEl('div', { cls: 'im-field-label', text: 'Cross-links' });
		const list = root.createEl('ul', { cls: 'im-run-crosslinks' });
		for (const link of log.cross_links) {
			const item = list.createEl('li');
			item.createSpan({ cls: 'im-badge im-badge-neutral', text: link.from_page });
			item.createSpan({ cls: 'im-path-note', text: ' to ' });
			item.createSpan({ cls: 'im-badge im-badge-neutral', text: link.to_page });
			if (link.display_text.length > 0) {
				item.createSpan({ text: `  ${link.display_text}` });
			}
		}
	}

	private statusBadge(parent: HTMLElement, status: string): void {
		const normalized = status.toLowerCase();
		let cls = 'im-badge-neutral';
		if (['completed', 'complete', 'success'].includes(normalized)) {
			cls = 'im-badge-ok';
		} else if (['partial_failure', 'interrupted'].includes(normalized)) {
			cls = 'im-badge-warn';
		} else if (['failed', 'error'].includes(normalized)) {
			cls = 'im-badge-error';
		}
		parent.createSpan({ cls: `im-badge ${cls}`, text: status.length > 0 ? status : 'unknown' });
	}

	private vaultBasePath(): string {
		const adapter = this.app.vault.adapter;
		return adapter instanceof FileSystemAdapter ? adapter.getBasePath() : '';
	}
}
