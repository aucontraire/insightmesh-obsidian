import {
	CheckpointRecord,
	EditorDecision,
	ExchangeRecord,
	ProvenanceSummary,
	Provider,
} from './contract';

export interface ParseResult<T> {
	ok: boolean;
	value?: T;
	error?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
	return typeof value === 'string';
}

export function isNumber(value: unknown): value is number {
	return typeof value === 'number' && !Number.isNaN(value);
}

export function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every(isString);
}

export function asString(value: unknown, fallback = ''): string {
	return isString(value) ? value : fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
	return isNumber(value) ? value : fallback;
}

export function asStringArray(value: unknown): string[] {
	return isStringArray(value) ? value : [];
}

export function asArray(value: unknown): unknown[] {
	return Array.isArray(value) ? (value as unknown[]) : [];
}

function asProvider(value: unknown): Provider {
	return value === 'anthropic' || value === 'openai' ? value : null;
}

// True when the frontmatter `provenance:` block has the six summary fields.
export function isProvenanceSummary(value: unknown): value is ProvenanceSummary {
	if (!isRecord(value)) {
		return false;
	}
	return (
		isString(value.latest_checkpoint) &&
		isStringArray(value.conversations) &&
		isString(value.latest_action) &&
		isString(value.latest_confidence) &&
		isNumber(value.total_edits) &&
		isNumber(value.exchange_count)
	);
}

function parseExchange(raw: unknown): ExchangeRecord {
	const r = isRecord(raw) ? raw : {};
	return {
		index: asNumber(r.index),
		user_message_id: isString(r.user_message_id) ? r.user_message_id : null,
		assistant_message_id: isString(r.assistant_message_id)
			? r.assistant_message_id
			: null,
	};
}

export function parseDecision(raw: unknown): EditorDecision {
	const r = isRecord(raw) ? raw : {};
	return {
		// The checkpoint contract uses `file`; the informal session-log decision
		// uses `draft_title`. Fall back so the shared renderer (FR-009) shows a
		// heading in both cases.
		file: asString(r.file) || asString(r.draft_title),
		action: asString(r.action),
		confidence: asString(r.confidence),
		rationale: asString(r.rationale),
		exchange_indices: asArray(r.exchange_indices).filter(isNumber),
		signals: isRecord(r.signals) ? r.signals : {},
	};
}

// Parse a cp-NNN.json payload leniently: construct a typed record with safe
// defaults for missing nested structures, returning an error only when the
// top-level value is not an object (FR-015). Unknown extra fields are ignored
// (FR-014).
export function parseCheckpoint(raw: unknown): ParseResult<CheckpointRecord> {
	if (!isRecord(raw)) {
		return { ok: false, error: 'Checkpoint is not an object.' };
	}

	const conversation = isRecord(raw.conversation) ? raw.conversation : {};
	const editor = isRecord(raw.editor) ? raw.editor : {};
	const results = isRecord(raw.results) ? raw.results : {};
	const links = isRecord(raw.links) ? raw.links : {};

	const value: CheckpointRecord = {
		schema_version: asNumber(raw.schema_version, 0),
		checkpoint_id: asString(raw.checkpoint_id),
		checkpoint_number: asNumber(raw.checkpoint_number),
		timestamp: asString(raw.timestamp),
		conversation: {
			id: isString(conversation.id) ? conversation.id : null,
			export_path: asString(conversation.export_path),
			provider: asProvider(conversation.provider),
			models_used: asStringArray(conversation.models_used),
			transcript_hash: asString(conversation.transcript_hash),
		},
		exchanges: asArray(raw.exchanges).map(parseExchange),
		editor: { decisions: asArray(editor.decisions).map(parseDecision) },
		results: {
			pages_created: asStringArray(results.pages_created),
			pages_updated: asStringArray(results.pages_updated),
			pages_skipped: asStringArray(results.pages_skipped),
		},
		links: {
			session_log: isString(links.session_log) ? links.session_log : null,
			cursor: isString(links.cursor) ? links.cursor : null,
		},
	};

	return { ok: true, value };
}
