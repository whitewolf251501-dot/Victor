import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildConfigDryRunPreview,
  DEFAULT_CONFIG_PAYLOAD,
  extractStoredVersionedConfig,
  findSecretKeys,
  normalizeConfigPayload,
  stripSecretKeys,
} from '../src/lib/victor/config-schema';

describe('Phase 6 Versioned Config Schema & Dry-Run Preview', () => {
  it('strips nested secret keys and reports detected secret paths', () => {
    const candidate = {
      identity: { name: 'VIC', GEMINI_API_KEY: 'should-be-stripped' },
      voiceAndLanguage: { provider: 'system', apiKey: 'leak-123' },
      layeredPrompts: { coreIdentity: 'Wolf companion' },
    };

    const detected = findSecretKeys(candidate);
    assert.deepEqual(detected.sort(), ['identity.GEMINI_API_KEY', 'voiceAndLanguage.apiKey']);

    const stripped = stripSecretKeys(candidate) as Record<string, Record<string, unknown>>;
    assert.equal(stripped.identity.name, 'VIC');
    assert.equal('GEMINI_API_KEY' in stripped.identity, false);
    assert.equal('apiKey' in stripped.voiceAndLanguage, false);
  });

  it('builds a non-persistent dry-run preview with Roadmap 2 locked', () => {
    const result = buildConfigDryRunPreview(DEFAULT_CONFIG_PAYLOAD, {
      communication: { responseLength: 'short' },
      customSystemInstructions: 'Stay concise.',
      identity: { name: 'Victor', secretToken: 'must-strip' },
    } as Record<string, unknown>);

    assert.equal(result.preview, true);
    assert.equal(result.persisted, false);
    assert.equal(result.roadmap2Activated, false);
    assert.equal(result.valid, true);
    assert.deepEqual(result.strippedSecretKeys, ['identity.secretToken']);
    assert.ok(result.changedSections.includes('communication'));
    assert.ok(result.changedSections.includes('customSystemInstructions'));
    assert.equal('secretToken' in result.candidateConfig.identity, false);
    assert.equal(result.immutablePolicies.length, 3);
  });

  it('forces roadmap2Activated=false even if stored JSON attempts to set true', () => {
    const extracted = extractStoredVersionedConfig({
      versionedConfig: {
        version: 4,
        roadmap2Activated: true,
        config: { customSystemInstructions: 'x'.repeat(9000) },
      },
    });

    assert.equal(extracted.version, 4);
    assert.equal(extracted.roadmap2Activated, false);
    assert.equal(extracted.config.customSystemInstructions.length, 8000);
  });

  it('merges partial updates safely without losing defaults', () => {
    const merged = normalizeConfigPayload(
      { memory: { autoExtract: false } },
      DEFAULT_CONFIG_PAYLOAD
    );
    assert.equal(merged.memory.autoExtract, false);
    assert.equal(merged.memory.autoPruneEnabled, false);
    assert.equal(merged.memory.deletionPolicy, 'strict_l3');
    assert.equal(merged.autonomyAndPermissions.defaultDeleteLevel, 3);
  });
});
