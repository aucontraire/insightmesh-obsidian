// Read-side types and permissive parsers for two INFORMAL insightmesh-core
// artifacts: the session log (a run log / pipeline trace) and the cursor
// (resume and coverage state). Documented as of core v0.5.0; NOT the formal
// Spec 005 read contract. These are consumed defensively (FR-012) and never
// written. No obsidian import, so this module is unit-testable.

import { EditorDecision } from './contract';
import {
	asArray,
	asNumber,
	asString,
	asStringArray,
	isNumber,
	isRecord,
	isString,
	parseDecision,
	ParseResult,
} from './guards';

// ---- Session log (run log) ----

export interface CrossLink {
	from_page: string;
	to_page: string;
	display_text: string;
}

export interface Draft {
	tentative_title: string;
	exchange_indices: number[];
	draft_content: string;
	suggested_tags: string[];
	related_pages: string[];
	crosslink_recommendations: CrossLink[];
}

export interface EditorResult {
	page: string;
	action: string;
}

// One permissive output shape; each field is present only for the relevant
// agent (Synthesis: drafts; Historian: augmented_drafts + topics; Editor:
// decisions + results). The view reads the fields that apply to the agent.
export interface AgentOutput {
	drafts: Draft[];
	augmented_drafts: Draft[];
	topics_covered_increment: TopicDigestEntry[];
	decisions: EditorDecision[];
	results: EditorResult[];
}

export interface AgentRun {
	key: string; // map key: synthesis | historian | editor (unknown tolerated)
	agent_name: string;
	input_summary: string;
	status: string;
	duration_seconds: number;
	error_detail: string | null;
	output: AgentOutput;
}

export interface RunError {
	agent: string;
	error_type: string;
	message: string;
}

export interface SessionLog {
	session_id: string;
	timestamp: string;
	source_transcript: string;
	exchanges_total: number;
	exchanges_processed: number;
	status: string;
	duration_seconds: number;
	wiki_pages_created: string[];
	wiki_pages_updated: string[];
	cross_links: CrossLink[];
	errors: RunError[];
	agents: AgentRun[];
}

// ---- Cursor (resume and coverage state) ----

export interface TopicDigestEntry {
	page_title: string;
	gist: string;
}

export interface Cursor {
	schema_version: number;
	export_path: string;
	conversation_id: string | null;
	transcript_hash: string;
	last_processed_exchange_index: number;
	checkpoint_number: number;
	status: string;
	last_error: string | null;
	topics_covered_digest: TopicDigestEntry[];
	meaning_summary: string | null;
	updated_at: string;
}

// The three agent keys the run log surfaces in order; unknown keys are kept but
// rendered after these.
const AGENT_ORDER = ['synthesis', 'historian', 'editor'];

function nullableString(value: unknown): string | null {
	return isString(value) ? value : null;
}

function parseCrossLink(raw: unknown): CrossLink {
	const r = isRecord(raw) ? raw : {};
	return {
		from_page: asString(r.from_page),
		to_page: asString(r.to_page),
		display_text: asString(r.display_text),
	};
}

function parseTopic(raw: unknown): TopicDigestEntry {
	const r = isRecord(raw) ? raw : {};
	return {
		page_title: asString(r.page_title),
		gist: asString(r.gist),
	};
}

function parseDraft(raw: unknown): Draft {
	const r = isRecord(raw) ? raw : {};
	return {
		tentative_title: asString(r.tentative_title),
		exchange_indices: asArray(r.exchange_indices).filter(isNumber),
		draft_content: asString(r.draft_content),
		suggested_tags: asStringArray(r.suggested_tags),
		related_pages: asStringArray(r.related_pages),
		crosslink_recommendations: asArray(r.crosslink_recommendations).map(parseCrossLink),
	};
}

function parseResult(raw: unknown): EditorResult {
	const r = isRecord(raw) ? raw : {};
	return {
		page: asString(r.page),
		action: asString(r.action),
	};
}

function parseAgentOutput(raw: unknown): AgentOutput {
	const r = isRecord(raw) ? raw : {};
	return {
		drafts: asArray(r.drafts).map(parseDraft),
		augmented_drafts: asArray(r.augmented_drafts).map(parseDraft),
		topics_covered_increment: asArray(r.topics_covered_increment).map(parseTopic),
		decisions: asArray(r.decisions).map(parseDecision),
		results: asArray(r.results).map(parseResult),
	};
}

function parseAgent(key: string, raw: unknown): AgentRun {
	const r = isRecord(raw) ? raw : {};
	return {
		key,
		agent_name: asString(r.agent_name, key),
		input_summary: asString(r.input_summary),
		status: asString(r.status),
		duration_seconds: asNumber(r.duration_seconds),
		error_detail: nullableString(r.error_detail),
		output: parseAgentOutput(r.output),
	};
}

function parseError(raw: unknown): RunError {
	const r = isRecord(raw) ? raw : {};
	return {
		agent: asString(r.agent),
		error_type: asString(r.error_type),
		message: asString(r.message),
	};
}

// Order the agents map: the three known keys first (when present), then any
// extra keys in their natural order. An absent agent is simply omitted.
function parseAgents(raw: unknown): AgentRun[] {
	if (!isRecord(raw)) {
		return [];
	}
	const keys = Object.keys(raw);
	const known = AGENT_ORDER.filter((k) => keys.includes(k));
	const extra = keys.filter((k) => !AGENT_ORDER.includes(k));
	return [...known, ...extra].map((k) => parseAgent(k, raw[k]));
}

// Parse a session-log payload leniently. ok:false only when the top-level value
// is not an object; otherwise missing structures get safe defaults and unknown
// keys are ignored (FR-012).
export function parseSessionLog(raw: unknown): ParseResult<SessionLog> {
	if (!isRecord(raw)) {
		return { ok: false, error: 'Session log is not an object.' };
	}
	const value: SessionLog = {
		session_id: asString(raw.session_id),
		timestamp: asString(raw.timestamp),
		source_transcript: asString(raw.source_transcript),
		exchanges_total: asNumber(raw.exchanges_total),
		exchanges_processed: asNumber(raw.exchanges_processed),
		status: asString(raw.status),
		duration_seconds: asNumber(raw.duration_seconds),
		wiki_pages_created: asStringArray(raw.wiki_pages_created),
		wiki_pages_updated: asStringArray(raw.wiki_pages_updated),
		cross_links: asArray(raw.cross_links).map(parseCrossLink),
		errors: asArray(raw.errors).map(parseError),
		agents: parseAgents(raw.agents),
	};
	return { ok: true, value };
}

// Parse a cursor (.checkpoint.json) payload leniently, same posture (FR-012).
export function parseCursor(raw: unknown): ParseResult<Cursor> {
	if (!isRecord(raw)) {
		return { ok: false, error: 'Cursor is not an object.' };
	}
	const value: Cursor = {
		schema_version: asNumber(raw.schema_version),
		export_path: asString(raw.export_path),
		conversation_id: nullableString(raw.conversation_id),
		transcript_hash: asString(raw.transcript_hash),
		last_processed_exchange_index: asNumber(raw.last_processed_exchange_index),
		checkpoint_number: asNumber(raw.checkpoint_number),
		status: asString(raw.status),
		last_error: nullableString(raw.last_error),
		topics_covered_digest: asArray(raw.topics_covered_digest).map(parseTopic),
		meaning_summary: nullableString(raw.meaning_summary),
		updated_at: asString(raw.updated_at),
	};
	return { ok: true, value };
}

// Display an absolute wiki-page path as vault-relative when it sits under the
// vault base; otherwise return it unchanged and flag it as absolute (FR-014).
export function toVaultRelative(
	absolutePath: string,
	vaultBasePath: string,
): { path: string; isAbsolute: boolean } {
	const base = vaultBasePath.endsWith('/') ? vaultBasePath : `${vaultBasePath}/`;
	if (vaultBasePath.length > 0 && absolutePath.startsWith(base)) {
		return { path: absolutePath.slice(base.length), isAbsolute: false };
	}
	return { path: absolutePath, isAbsolute: true };
}
