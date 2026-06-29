import { Provider } from './contract';

// Friendly, human-readable provider label (FR-006).
export function providerLabel(provider: Provider): string {
	switch (provider) {
		case 'anthropic':
			return 'Claude';
		case 'openai':
			return 'ChatGPT';
		default:
			return 'Local transcript';
	}
}

// Capitalize the first letter for action and confidence display.
export function capitalize(value: string): string {
	if (value.length === 0) {
		return value;
	}
	return value.charAt(0).toUpperCase() + value.slice(1);
}

// Render an ISO timestamp in the reader's locale; fall back to the raw string
// when the value is not a parseable date.
export function formatTimestamp(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) {
		return iso;
	}
	return date.toLocaleString();
}
