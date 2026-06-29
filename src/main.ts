import { Plugin, WorkspaceLeaf } from 'obsidian';
import {
	DEFAULT_SETTINGS,
	InsightMeshViewerSettings,
	InsightMeshViewerSettingTab,
} from './settings';
import { PROVENANCE_VIEW_TYPE, ProvenanceView } from './ui/ProvenanceView';

export default class InsightMeshViewerPlugin extends Plugin {
	settings!: InsightMeshViewerSettings;

	async onload() {
		await this.loadSettings();

		this.registerView(
			PROVENANCE_VIEW_TYPE,
			(leaf) => new ProvenanceView(leaf, this),
		);

		this.addRibbonIcon('git-branch', 'Open provenance view', () => {
			void this.activateView();
		});

		this.addCommand({
			id: 'open-provenance-view',
			name: 'Open provenance view',
			callback: () => {
				void this.activateView();
			},
		});

		this.addSettingTab(new InsightMeshViewerSettingTab(this.app, this));
	}

	onunload() {}

	async activateView(): Promise<void> {
		const { workspace } = this.app;

		let leaf: WorkspaceLeaf | null =
			workspace.getLeavesOfType(PROVENANCE_VIEW_TYPE)[0] ?? null;
		if (!leaf) {
			leaf = workspace.getRightLeaf(false);
			await leaf?.setViewState({
				type: PROVENANCE_VIEW_TYPE,
				active: true,
			});
		}

		if (leaf) {
			await workspace.revealLeaf(leaf);
		}
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<InsightMeshViewerSettings>,
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
