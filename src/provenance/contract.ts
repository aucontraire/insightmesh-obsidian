// Read-side types mirroring insightmesh-core Spec 005 (schema_version 1).
// These are permissive DTOs: parsing keeps only these fields and tolerates
// unknown extras (FR-014). The plugin never writes any of these shapes.

export type Provider = 'anthropic' | 'openai' | null;
export type DecisionAction = 'created' | 'updated' | 'skipped';
export type Confidence = 'high' | 'medium' | 'low';

export const SUPPORTED_SCHEMA_VERSION = 1;

// The compact origin record on a generated page's frontmatter (the headline).
export interface ProvenanceSummary {
	latest_checkpoint: string;
	conversations: string[];
	latest_action: string;
	latest_confidence: string;
	total_edits: number;
	exchange_count: number;
}

export interface ConversationBlock {
	id: string | null;
	export_path: string;
	provider: Provider;
	models_used: string[];
	transcript_hash: string;
}

export interface ExchangeRecord {
	index: number;
	user_message_id: string | null;
	assistant_message_id: string | null;
}

export interface EditorDecision {
	file: string;
	action: string;
	confidence: string;
	rationale: string;
	exchange_indices: number[];
	signals: Record<string, unknown>;
}

export interface EditorBlock {
	decisions: EditorDecision[];
}

export interface ResultsBlock {
	pages_created: string[];
	pages_updated: string[];
	pages_skipped: string[];
}

export interface LinksBlock {
	session_log: string | null;
	cursor: string | null;
}

export interface CheckpointRecord {
	schema_version: number;
	checkpoint_id: string;
	checkpoint_number: number;
	timestamp: string;
	conversation: ConversationBlock;
	exchanges: ExchangeRecord[];
	editor: EditorBlock;
	results: ResultsBlock;
	links: LinksBlock;
}
