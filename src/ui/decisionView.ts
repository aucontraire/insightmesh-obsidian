import { App, Component, MarkdownRenderer } from 'obsidian';
import { EditorDecision } from '../provenance/contract';
import { capitalize } from '../provenance/format';

// Shared rendering for one editor decision: file, action, confidence,
// contributing exchanges, rationale (as markdown), and signals. Used by both
// the checkpoint detail and the run log so the two render decisions
// identically (FR-009). `component` owns the markdown lifecycle; `sourcePath`
// is the markdown render source path. Text-only DOM except the rationale.
export function renderDecision(
	app: App,
	root: HTMLElement,
	decision: EditorDecision,
	sourcePath: string,
	component: Component,
): void {
	const section = root.createDiv({ cls: 'im-decision' });
	section.createEl('h4', { text: decision.file });

	const meta = section.createEl('dl', { cls: 'im-decision-meta' });
	addRow(meta, 'Action', capitalize(decision.action));
	addRow(meta, 'Confidence', capitalize(decision.confidence));
	if (decision.exchange_indices.length > 0) {
		addRow(meta, 'Exchanges', decision.exchange_indices.join(', '));
	}

	section.createEl('div', { cls: 'im-field-label', text: 'Rationale' });
	const rationale = section.createDiv({ cls: 'im-rationale' });
	void MarkdownRenderer.render(app, decision.rationale, rationale, sourcePath, component);

	const signalKeys = Object.keys(decision.signals);
	if (signalKeys.length > 0) {
		section.createEl('div', { cls: 'im-field-label', text: 'Signals' });
		const signals = section.createEl('dl', { cls: 'im-signals' });
		for (const key of signalKeys) {
			addRow(signals, key, stringifySignal(decision.signals[key]));
		}
	}
}

export function addRow(list: HTMLElement, label: string, value: string): void {
	list.createEl('dt', { text: label });
	list.createEl('dd', { text: value });
}

function stringifySignal(value: unknown): string {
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
