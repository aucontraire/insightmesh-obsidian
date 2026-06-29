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

// Render an ISO timestamp as a coarse relative time ("just now", "5 minutes
// ago", "3 hours ago", "2 days ago"), falling back to the absolute locale
// string for values older than a week, in the future, or unparseable. `now` is
// injectable for deterministic tests.
export function formatRelativeTime(iso: string, now: number = Date.now()): string {
	const then = new Date(iso).getTime();
	if (Number.isNaN(then)) {
		return iso;
	}
	const deltaSeconds = Math.round((now - then) / 1000);
	if (deltaSeconds < 0) {
		return formatTimestamp(iso);
	}
	if (deltaSeconds < 45) {
		return 'just now';
	}
	const minutes = Math.round(deltaSeconds / 60);
	if (minutes < 60) {
		return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
	}
	const hours = Math.round(deltaSeconds / 3600);
	if (hours < 24) {
		return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
	}
	const days = Math.round(deltaSeconds / 86400);
	if (days <= 7) {
		return `${days} ${days === 1 ? 'day' : 'days'} ago`;
	}
	return formatTimestamp(iso);
}

// Render a duration in seconds compactly ("45s", "1m 12s", "2h 3m"). Non-finite
// or negative input falls back to "unknown".
export function formatDuration(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds < 0) {
		return 'unknown';
	}
	const whole = Math.round(seconds);
	if (whole < 60) {
		return `${whole}s`;
	}
	const minutes = Math.floor(whole / 60);
	if (minutes < 60) {
		const rem = whole % 60;
		return rem === 0 ? `${minutes}m` : `${minutes}m ${rem}s`;
	}
	const hours = Math.floor(minutes / 60);
	const remMinutes = minutes % 60;
	return remMinutes === 0 ? `${hours}h` : `${hours}h ${remMinutes}m`;
}
