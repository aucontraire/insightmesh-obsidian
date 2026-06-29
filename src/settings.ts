import { App, PluginSettingTab, Setting } from 'obsidian';
import InsightMeshViewerPlugin from './main';

export type DiffDisplay = 'inline' | 'modal';

export interface InsightMeshViewerSettings {
	historyPath: string;
	diffDisplay: DiffDisplay;
}

export const DEFAULT_SETTINGS: InsightMeshViewerSettings = {
	historyPath: 'InsightMesh/.history',
	diffDisplay: 'inline',
};

export class InsightMeshViewerSettingTab extends PluginSettingTab {
	plugin: InsightMeshViewerPlugin;

	constructor(app: App, plugin: InsightMeshViewerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('History location')
			.setDesc('Vault-relative path to the provenance history folder.')
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.historyPath)
					.setValue(this.plugin.settings.historyPath)
					.onChange(async (value) => {
						this.plugin.settings.historyPath =
							value.trim() || DEFAULT_SETTINGS.historyPath;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Diff display')
			.setDesc('Where to show the snapshot diff.')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('inline', 'Inline panel')
					.addOption('modal', 'Modal')
					.setValue(this.plugin.settings.diffDisplay)
					.onChange(async (value) => {
						this.plugin.settings.diffDisplay =
							value === 'modal' ? 'modal' : 'inline';
						await this.plugin.saveSettings();
					}),
			);
	}
}
