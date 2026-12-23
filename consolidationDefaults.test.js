import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import * as policy from './consolidationPromptPolicy.js';
import { isRetiredStockPrompt, retireStockPromptOverrides } from './lore-retired-prompts.js';
import { englishPrompt } from './lore-native-defaults.js';
import { SCHEMA, FILE_NAMES, CONSOLIDATION_REGENERATION_PRESET_KEY, GROUP_CHAT_CONSOLIDATION_PRESET_KEY } from './constants.js';
import { ARCHIVE_CONSOLIDATION_PRESET_KEY as key, getBuiltInArcPrompts, getDefaultArcPrompt } from './templatesArcPrompts.js';

const stock = JSON.parse(fs.readFileSync(new URL('./resources/prompts/consolidation-prompts-ko.json', import.meta.url), 'utf8')).overrides.arc_default;
const empty = () => ({ version: SCHEMA.CURRENT_VERSION, overrides: {}, defaultPresetKey: '' });

test('localized legacy consolidation resources and shipped English variants retire, but edits do not', async () => {
  const dir = new URL('./resources/prompts/', import.meta.url);
  for (const file of fs.readdirSync(dir).filter(f => /^consolidation-prompts-(?!en).*\.json$/.test(f))) {
    const presets = JSON.parse(fs.readFileSync(new URL(file, dir), 'utf8')).overrides;
    for (const preset of Object.values(presets)) {
      for (const prompt of [preset.prompt, englishPrompt(preset.prompt)]) {
        assert.equal(await isRetiredStockPrompt(prompt), true, file);
        assert.equal(await isRetiredStockPrompt(prompt + '\nMy own rule'), false, file);
      }
    }
  }
  assert.equal(await isRetiredStockPrompt(getDefaultArcPrompt()), false);
});

// Exercise the production manager with its real policy/defaults and isolated file storage.
function manager(initial = null, readStatus = null) {
  let disk = structuredClone(initial), writes = 0;
  const scope = {
    convertLegacyData,convertLegacyMacros,
    ...policy, retireStockPromptOverrides, getBuiltInArcPrompts, getDefaultArcPrompt,
    SCHEMA, FILE_NAMES, CONSOLIDATION_REGENERATION_PRESET_KEY, GROUP_CHAT_CONSOLIDATION_PRESET_KEY,
    structuredClone, Date, btoa, unescape, encodeURIComponent,
    console: { log() {} }, getRequestHeaders: () => ({}),
    translate: (text, id) => id === 'ArchiveLore_Consolidation_Chronological' ? '아카이브 로어 · 시간순 통합' : text,
    fetch: async (_url, options) => {
      if (options.method === 'POST') {
        disk = JSON.parse(Buffer.from(JSON.parse(options.body).data, 'base64').toString('utf8'));
        writes++;
        return { ok: true };
      }
      const status = readStatus ?? (disk === null ? 404 : 200);
      return { status, ok: status === 200, text: async () => JSON.stringify(disk) };
    },
  };
  const code = fs.readFileSync(new URL('./arcAnalysisPromptManager.js', import.meta.url), 'utf8')
    .replace(/^import[\s\S]*?from ['"][^'"]+['"];\s*/gm, '')
    .replace(/^export\s*\{[\s\S]*?\};/gm, '').replace(/^export /gm, '');
  vm.runInNewContext(code, scope);
  return { api: scope, disk: () => structuredClone(disk), writes: () => writes };
}

for (const initial of [null, empty()]) {
  test(`one editable Archive default is available on ${initial ? 'existing empty' : 'fresh'} storage`, async () => {
    const m = manager(initial);
    const presets = await m.api.listPresets();
    assert.deepEqual(Array.from(presets, p => p.key), [key]);
    assert.equal(presets[0].displayName, '아카이브 로어 · 시간순 통합');
    assert.equal(await m.api.getDefaultPresetKey(), key);
    assert.equal(await m.api.getPrompt(key), getDefaultArcPrompt());
    assert.equal(await m.api.isValid(key), true);
    await m.api.setDefaultPresetKey(key);
    m.api.clearCache();
    assert.equal(m.disk().defaultPresetKey, key);
    assert.equal(await m.api.getDefaultPresetKey(), key);
    assert.equal((await m.api.listPresets()).length, 1);
  });
}

test('upgrade retires unchanged legacy defaults and preserves edited/imported defaults', async () => {
  const input = { ...empty(), defaultPresetKey: 'edited', overrides: {
    arc_default: stock,
    edited: { ...stock, prompt: stock.prompt + '\nMy custom rule', displayName: 'My version' },
    imported: { prompt: 'My imported prompt', displayName: 'Imported' },
  } };
  const before = structuredClone(input), m = manager(input);
  assert.deepEqual(new Set(Array.from(await m.api.listPresets(), p => p.key)), new Set([key, 'edited', 'imported']));
  assert.equal(await m.api.getDefaultPresetKey(), 'edited');
  assert.deepEqual(m.disk().overrides.edited, before.overrides.edited);
  assert.deepEqual(m.disk().overrides.imported, before.overrides.imported);
  assert.deepEqual(input, before);
  assert.equal(m.writes(), 1);
  m.api.clearCache();
  await m.api.listPresets();
  assert.equal(m.writes(), 1, 'migration is idempotent');

  const onlyStock = manager({ ...empty(), defaultPresetKey: 'arc_default', overrides: { arc_default: stock } });
  assert.equal(await onlyStock.api.getDefaultPresetKey(), key);
  assert.equal((await onlyStock.api.listPresets()).length, 1);
});

test('editing the new default survives reload and appears once; duplication stays independent', async () => {
  const m = manager(empty());
  await m.api.upsertPreset(key, 'Edited chronological prompt', 'My chronological preset');
  await m.api.setDefaultPresetKey(key);
  m.api.clearCache();
  assert.equal(await m.api.getPrompt(key), 'Edited chronological prompt');
  assert.equal((await m.api.listPresets()).length, 1);
  const copyKey = await m.api.duplicatePreset(key);
  assert.notEqual(copyKey, key);
  await m.api.upsertPreset(copyKey, 'Independent copy', 'Copy');
  assert.equal(await m.api.getPrompt(key), 'Edited chronological prompt');
  await m.api.setDefaultPresetKey(copyKey);
  m.api.clearCache();
  assert.equal(await m.api.getDefaultPresetKey(), copyKey);
});

test('export/import retains the built-in default selection alongside custom prompts', async () => {
  const m = manager(empty());
  const custom = await m.api.upsertPreset(null, 'Custom content', 'Custom');
  await m.api.setDefaultPresetKey(key);
  const exported = await m.api.exportToJSON();
  assert.equal(JSON.parse(exported).overrides[key].prompt, getDefaultArcPrompt());
  assert.equal(m.disk().overrides[key], undefined, 'export must not seed storage');
  const restored = manager(empty());
  await restored.api.importFromJSON(exported);
  restored.api.clearCache();
  assert.equal(await restored.api.getDefaultPresetKey(), key);
  assert.equal(await restored.api.getPrompt(custom), 'Custom content');
  assert.equal((await restored.api.listPresets()).length, 2);
});

test('read failures and malformed storage never replace user data with a default', async () => {
  for (const m of [manager(empty(), 500), manager({ version: 1, overrides: { bad: { prompt: '' } } })]) {
    const before = m.disk();
    await assert.rejects(m.api.listPresets());
    assert.equal(m.writes(), 0);
    assert.deepEqual(m.disk(), before);
  }
});

test('builtin selection retention is opt-in and does not change summary-manager retirement', async () => {
  const doc = { ...empty(), defaultPresetKey: key };
  assert.equal(await retireStockPromptOverrides(doc, getBuiltInArcPrompts()), null);
  assert.equal((await retireStockPromptOverrides(doc)).defaultPresetKey, '');
});
import {convertLegacyData,convertLegacyMacros} from './lore-namespace.js';
