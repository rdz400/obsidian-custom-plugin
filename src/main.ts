import { Plugin } from 'obsidian';

import { registerCanvas } from './canvas';
import { registerEditingCommands } from './editing';
import { registerLinkFeatures } from './links';
import { registerNaming } from './naming';
import { registerNavigation } from './navigation';
import { TabRecency } from './shared/tabrecency';
import { projectSourceOf, registerProjectFeatures } from './projects';
import {
    DEFAULT_SETTINGS,
    RonaldSettingTab,
    type RonaldSettings,
} from './settings';
import { registerTaskFeatures, tasksForProjectsOf } from './tasks';
import { registerTimeRecords } from './timerecord';

export default class RonaldPlugin extends Plugin {
    settings!: RonaldSettings;
    private readonly tabRecency = new TabRecency();

    async onload() {
        await this.loadSettings();
        this.addSettingTab(new RonaldSettingTab(this.app, this));

        // Recorded from load on, so the switchers can list recent tabs first.
        this.tabRecency.register(this);

        registerEditingCommands(this);
        // The tasks' "New task" and task manager link to projects; which notes
        // are projects, and which are open, is for projects/ to say, so it
        // is handed over here. The project manager adds tasks with "New
        // task", which is for tasks/ to open, and heads the task notes' cards
        // as "Search tasks" does, which tasks/ knows.
        const projects = projectSourceOf(this);
        registerTaskFeatures(this, this.tabRecency, projects);
        registerProjectFeatures(this, this.tabRecency, tasksForProjectsOf(this, projects));
        registerLinkFeatures(this);
        registerNavigation(this, this.tabRecency);
        registerTimeRecords(this);
        registerNaming(this);
        registerCanvas(this);
    }

    onunload() {}

    async loadSettings(): Promise<void> {
        this.settings = Object.assign(
            {},
            DEFAULT_SETTINGS,
            (await this.loadData()) as Partial<RonaldSettings>,
        );
    }

    async saveSettings(): Promise<void> {
        await this.saveData(this.settings);
    }
}
