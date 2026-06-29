// Snapshot history access.
//
// This module deliberately uses Node's child_process to run the system `git`
// binary. That is a documented deviation from the Obsidian guideline to prefer
// the Vault API, justified and bounded as follows:
// - Read-only: only `git log` and `git show` run; nothing is written, staged,
//   or committed (Constitution principle I).
// - Desktop only: the plugin is isDesktopOnly and every call is guarded by a
//   FileSystemAdapter check; on any other adapter the diff degrades to a notice.
// - The only alternative, bundling a JavaScript git implementation
//   (isomorphic-git), was rejected for bundle size (Constitution principle IV).
// See specs/001-mvp-viewer/research.md R1 and R8.
import { execFile } from 'child_process';
import { promisify } from 'util';
import { App, FileSystemAdapter } from 'obsidian';
import { resolveHistoryDir } from './history';
import { pickAdjacentHashes } from './select';

const execFileAsync = promisify(execFile);

export interface SnapshotPair {
	available: boolean;
	reason?: string;
	oldText?: string;
	newText?: string;
}

// Run a read-only git command in the shadow repo and return stdout.
async function runGit(repoAbsolutePath: string, args: string[]): Promise<string> {
	const { stdout } = await execFileAsync('git', ['-C', repoAbsolutePath, ...args], {
		encoding: 'utf8',
		maxBuffer: 16 * 1024 * 1024,
	});
	return stdout;
}

// Retrieve the two most recent recorded snapshots of a page from the shadow
// repository, read-only, via the system git binary (research R1, R8). Degrades
// gracefully when not on desktop, git is unavailable, or fewer than two
// revisions exist (FR-010, FR-011).
export async function getAdjacentSnapshots(
	app: App,
	historyPath: string,
	pageBasename: string,
): Promise<SnapshotPair> {
	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) {
		return {
			available: false,
			reason: 'Snapshot diff is available on desktop only.',
		};
	}

	const repoAbsolutePath = `${adapter.getBasePath()}/${resolveHistoryDir(historyPath)}`;
	const relativePath = `pages/${pageBasename}.md`;

	let hashes: string[];
	try {
		const log = await runGit(repoAbsolutePath, [
			'log',
			'--format=%H',
			'--',
			relativePath,
		]);
		hashes = log
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line.length > 0);
	} catch {
		return {
			available: false,
			reason: 'Could not read snapshot history. Is git installed?',
		};
	}

	const adjacent = pickAdjacentHashes(hashes);
	if (adjacent === null) {
		return {
			available: false,
			reason: 'Nothing to compare yet (only one recorded version).',
		};
	}

	const [newHash, oldHash] = adjacent;
	try {
		const newText = await runGit(repoAbsolutePath, [
			'show',
			`${newHash}:${relativePath}`,
		]);
		const oldText = await runGit(repoAbsolutePath, [
			'show',
			`${oldHash}:${relativePath}`,
		]);
		return { available: true, oldText, newText };
	} catch {
		return { available: false, reason: 'Could not read snapshot revisions.' };
	}
}
