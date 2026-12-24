import test from 'node:test';
import assert from 'node:assert/strict';
import { PowerPackManager, type PackManifest } from '../src/packs/power-pack-manager';

test('PowerPackManager initializes 5 core packs and refuses false functional status when engines are missing', () => {
  const manager = new PowerPackManager();
  const packs = manager.verifyAll({
    hasDatabase: true,
    hasLlmProvider: true,
    hasEmbeddingProvider: true,
    hasEmailDelivery: false,
  });

  assert.equal(packs.length, 5);
  const communicator = packs.find((p) => p.manifest.id === 'pack.communicator')!;
  const knowledge = packs.find((p) => p.manifest.id === 'pack.knowledge')!;
  const intelligence = packs.find((p) => p.manifest.id === 'pack.intelligence')!;

  // Communicator lacks email delivery env -> must be degraded, NOT functional
  assert.equal(communicator.status, 'degraded');
  assert.equal(communicator.verification.functional, false);

  assert.equal(knowledge.status, 'functional');
  assert.equal(intelligence.status, 'functional');
});

test('PowerPackManager enforces dependencies, compatibility, configuration, and removal rules', () => {
  const manager = new PowerPackManager();
  manager.verifyAll({ hasDatabase: true, hasLlmProvider: true, hasEmbeddingProvider: true, hasEmailDelivery: true });

  // Cannot deactivate pack.knowledge while pack.memory_rag depends on it
  assert.throws(() => manager.deactivate('pack.knowledge'), /depends on it/);

  // Install custom future family pack
  const customPack: PackManifest = {
    id: 'pack.calendar_sync',
    name: 'Calendar Sync',
    version: '1.2.0',
    family: 'personal_ops',
    description: 'Syncs personal calendar events.',
    minCoreVersion: '1.0.0',
    dependencies: [{ packId: 'pack.knowledge', minVersion: '1.0.0' }],
    permissions: ['calendar:read'],
    requiredCapabilities: [],
    requiredEngines: ['CapabilityRegistry'],
  };

  const installed = manager.installOrUpdate(customPack, { syncIntervalMin: 15 });
  assert.equal(installed.manifest.family, 'personal_ops');
  assert.equal(installed.config.syncIntervalMin, 15);

  const verified = manager.verifyPack('pack.calendar_sync', { hasDatabase: true });
  assert.equal(verified.status, 'functional');

  // Cannot remove core packs
  assert.throws(() => manager.remove('pack.knowledge'), /cannot be removed/);

  // Can remove custom pack
  manager.remove('pack.calendar_sync');
  assert.equal(manager.getPack('pack.calendar_sync'), null);
});

test('PowerPackManager rejects incompatible minCoreVersion and missing dependencies', () => {
  const manager = new PowerPackManager();
  assert.throws(
    () =>
      manager.installOrUpdate({
        id: 'pack.future',
        name: 'Future Pack',
        version: '1.0.0',
        family: 'future',
        description: 'Needs newer core',
        minCoreVersion: '9.0.0',
        dependencies: [],
        permissions: [],
        requiredCapabilities: [],
        requiredEngines: [],
      }),
    /requires Victor Core >= 9\.0\.0/,
  );

  assert.throws(
    () =>
      manager.installOrUpdate({
        id: 'pack.orphan',
        name: 'Orphan Pack',
        version: '1.0.0',
        family: 'custom',
        description: 'Missing dep',
        minCoreVersion: '1.0.0',
        dependencies: [{ packId: 'pack.nonexistent', minVersion: '1.0.0' }],
        permissions: [],
        requiredCapabilities: [],
        requiredEngines: [],
      }),
    /Missing dependency/,
  );
});
