// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { Handlebars } from '../../../../lib.js';

export const sidePromptsTableTemplate = Handlebars.compile(`
<table style="width: 100%; border-collapse: collapse;">
  <thead>
    <tr>
      <th style="text-align:left;" data-i18n="ArchiveLore_Name">Name</th>
      <th style="width: 240px; text-align:left;" data-i18n="ArchiveLore_Triggers">Triggers</th>
      <th style="width: 190px; text-align:right;" data-i18n="ArchiveLore_Actions">Actions</th>
    </tr>
  </thead>
  <tbody>
    {{#if items}}
      {{#each items}}
        <tr data-tpl-key="{{key}}" style="cursor: pointer; border-bottom: 1px solid var(--SmartThemeBorderColor);">
          <td style="padding: 8px;">{{name}}</td>
          <td style="padding: 8px;">
              {{#if badges}}
                {{#each badges}}
                  <span class="badge" style="margin-right:6px;">{{this}}</span>
                {{/each}}
              {{else}}
                <span class="opacity50p" data-i18n="ArchiveLore_None">None</span>
              {{/if}}
          </td>
          <td style="padding: 8px; text-align:right;">
            <span class="archive-lore-sp-inline-actions" style="display: inline-flex; gap: 10px;">
                <button class="archive-lore-sp-action archive-lore-sp-action-toggle{{#unless enabled}} opacity50p{{/unless}}" title="{{#if enabled}}Disable side prompt{{else}}Enable side prompt{{/if}}" aria-label="{{#if enabled}}Disable side prompt{{else}}Enable side prompt{{/if}}" aria-pressed="{{#if enabled}}true{{else}}false{{/if}}" data-i18n="[title]{{#if enabled}}ArchiveLore_DisableSidePrompt{{else}}ArchiveLore_EnableSidePrompt{{/if}};[aria-label]{{#if enabled}}ArchiveLore_DisableSidePrompt{{else}}ArchiveLore_EnableSidePrompt{{/if}}" style="background:none;border:none;cursor:pointer;{{#if enabled}}color:var(--active);{{/if}}">
                  <i class="fa-solid fa-power-off"></i>
                </button>
                <button class="archive-lore-sp-action archive-lore-sp-action-run menu_button al-side-icon" title="지금 실행" aria-label="지금 실행" {{#unless enabled}}disabled{{/unless}}>
                  <i class="fa-solid fa-play" aria-hidden="true"></i>
                </button>
              <button class="archive-lore-sp-action archive-lore-sp-action-edit" title="Edit" aria-label="Edit" data-i18n="[title]ArchiveLore_Edit;[aria-label]ArchiveLore_Edit" style="background:none;border:none;cursor:pointer;">
                <i class="fa-solid fa-pen"></i>
              </button>
                <button class="archive-lore-sp-action archive-lore-sp-action-duplicate" title="Duplicate" aria-label="Duplicate" data-i18n="[title]ArchiveLore_Duplicate;[aria-label]ArchiveLore_Duplicate" style="background:none;border:none;cursor:pointer;">
                  <i class="fa-solid fa-copy"></i>
                </button>
                <button class="archive-lore-sp-action archive-lore-sp-action-delete" title="Delete" aria-label="Delete" data-i18n="[title]ArchiveLore_Delete;[aria-label]ArchiveLore_Delete" style="background:none;border:none;cursor:pointer;color:var(--redColor);">
                  <i class="fa-solid fa-trash"></i>
                </button>
            </span>
          </td>
        </tr>
      {{/each}}
    {{else}}
      <tr>
        <td colspan="3">
          <div class="opacity50p" data-i18n="ArchiveLore_NoSidePromptsAvailable">No side prompts available</div>
        </td>
      </tr>
    {{/if}}
  </tbody>
</table>
`);
