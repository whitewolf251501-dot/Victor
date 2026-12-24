import { CapabilityRegistry } from '../capabilities/capability-registry';
import { BUILTIN_CAPABILITIES } from '../capabilities/builtin-capabilities';
import type {
  InstalledPackState,
  PackCheckResult,
  PackManifest,
  PackRuntimeStatus,
  PackVerificationResult,
} from './pack-types';

export const VICTOR_CORE_VERSION = '1.0.0';

export interface PackVerificationContext {
  registry?: CapabilityRegistry;
  hasDatabase?: boolean;
  hasLlmProvider?: boolean;
  hasEmbeddingProvider?: boolean;
  hasEmailDelivery?: boolean;
}

export const CORE_PACK_MANIFESTS: PackManifest[] = [
  {
    id: 'pack.communicator',
    name: 'Communicator',
    version: '1.0.0',
    family: 'communicator',
    description: 'Drafting and VTE-gated message & email delivery capabilities.',
    minCoreVersion: '1.0.0',
    dependencies: [],
    permissions: ['network:email', 'vte:l3_approval'],
    requiredCapabilities: ['vic.email.draft', 'vic.email.send', 'vic.message.draft'],
    requiredEngines: ['CapabilityRegistry', 'AuthorityEngine', 'EmailProvider'],
    configSchema: [
      { key: 'defaultTone', label: 'Default Reply Tone', type: 'string', defaultValue: 'direct' },
    ],
    author: 'Victor Core',
    isCore: true,
  },
  {
    id: 'pack.knowledge',
    name: 'Knowledge',
    version: '1.0.0',
    family: 'knowledge',
    description: 'Document ingestion, archive inspection, hybrid search, and web lookup.',
    minCoreVersion: '1.0.0',
    dependencies: [],
    permissions: ['storage:knowledge', 'network:web_search'],
    requiredCapabilities: ['vic.web.search', 'vic.web.fetch'],
    requiredEngines: ['KnowledgeIngestor', 'HybridRetriever'],
    configSchema: [
      { key: 'chunkSize', label: 'Chunk Size (chars)', type: 'number', defaultValue: 500 },
    ],
    author: 'Victor Core',
    isCore: true,
  },
  {
    id: 'pack.memory_rag',
    name: 'Memory & RAG',
    version: '1.0.0',
    family: 'memory_rag',
    description: 'Persistent personal memory, vector embeddings, and contextual retrieval.',
    minCoreVersion: '1.0.0',
    dependencies: [{ packId: 'pack.knowledge', minVersion: '1.0.0' }],
    permissions: ['storage:memories', 'ai:embeddings'],
    requiredCapabilities: ['vic.memory.read', 'vic.memory.write'],
    requiredEngines: ['MemoryManager', 'MultiProviderEmbeddingService'],
    configSchema: [
      { key: 'autoExtract', label: 'Auto-extract memories', type: 'boolean', defaultValue: true },
    ],
    author: 'Victor Core',
    isCore: true,
  },
  {
    id: 'pack.skills_tools',
    name: 'Skills & Tools',
    version: '1.0.0',
    family: 'skills_tools',
    description: 'Sandboxed file tools, capability registry, and VTE execution lifecycle.',
    minCoreVersion: '1.0.0',
    dependencies: [],
    permissions: ['fs:sandbox', 'vte:execute'],
    requiredCapabilities: ['vic.file.read', 'vic.capability.list'],
    requiredEngines: ['CapabilityRegistry', 'CapabilityInvoker'],
    author: 'Victor Core',
    isCore: true,
  },
  {
    id: 'pack.intelligence',
    name: 'Intelligence',
    version: '1.0.0',
    family: 'intelligence',
    description: 'Multi-provider LLM routing, context assembly, and conversational reasoning.',
    minCoreVersion: '1.0.0',
    dependencies: [{ packId: 'pack.memory_rag', minVersion: '1.0.0' }],
    permissions: ['ai:inference'],
    requiredCapabilities: [],
    requiredEngines: ['ModelRouter', 'ContextAssembler'],
    author: 'Victor Core',
    isCore: true,
  },
];

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function validatePackManifest(raw: unknown): PackManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Pack manifest must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const family = typeof obj.family === 'string' ? obj.family.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const minCoreVersion = typeof obj.minCoreVersion === 'string' ? obj.minCoreVersion.trim() : '1.0.0';

  if (!id || !/^[a-z0-9._-]+$/i.test(id)) {
    throw new Error('Pack manifest requires a valid alphanumeric id.');
  }
  if (!name) throw new Error('Pack manifest requires a name.');
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Pack manifest version "${version}" must be valid semver (x.y.z).`);
  }
  if (!family) throw new Error('Pack manifest requires a capability family.');

  return {
    id,
    name,
    version,
    family,
    description: description || `${name} power pack`,
    minCoreVersion,
    dependencies: Array.isArray(obj.dependencies)
      ? obj.dependencies.filter((d): d is { packId: string; minVersion: string } => Boolean(d && typeof d.packId === 'string'))
      : [],
    permissions: Array.isArray(obj.permissions) ? obj.permissions.map(String) : [],
    requiredCapabilities: Array.isArray(obj.requiredCapabilities) ? obj.requiredCapabilities.map(String) : [],
    requiredEngines: Array.isArray(obj.requiredEngines) ? obj.requiredEngines.map(String) : [],
    configSchema: Array.isArray(obj.configSchema) ? obj.configSchema : undefined,
    author: typeof obj.author === 'string' ? obj.author : 'Community',
    isCore: Boolean(obj.isCore),
  };
}

export class PowerPackManager {
  private readonly packs = new Map<string, InstalledPackState>();
  private readonly coreVersion: string;

  constructor(
    initialPacks: InstalledPackState[] = [],
    coreVersion: string = VICTOR_CORE_VERSION
  ) {
    this.coreVersion = coreVersion;
    const now = new Date().toISOString();

    for (const manifest of CORE_PACK_MANIFESTS) {
      this.packs.set(manifest.id, {
        manifest,
        status: 'inactive',
        enabled: true,
        config: this.buildDefaultConfig(manifest),
        installedAt: now,
        updatedAt: now,
        verification: { functional: false, checkedAt: now, checks: [] },
      });
    }

    for (const saved of initialPacks) {
      if (saved?.manifest?.id) {
        this.packs.set(saved.manifest.id, saved);
      }
    }
  }

  private buildDefaultConfig(manifest: PackManifest): Record<string, unknown> {
    const cfg: Record<string, unknown> = {};
    for (const field of manifest.configSchema ?? []) {
      if (field.defaultValue !== undefined) {
        cfg[field.key] = field.defaultValue;
      }
    }
    return cfg;
  }

  public installOrUpdate(manifestInput: PackManifest, configOverrides?: Record<string, unknown>): InstalledPackState {
    const manifest = validatePackManifest(manifestInput);

    if (compareSemver(this.coreVersion, manifest.minCoreVersion) < 0) {
      throw new Error(
        `Pack "${manifest.id}" requires Victor Core >= ${manifest.minCoreVersion} (current: ${this.coreVersion}).`
      );
    }

    for (const dep of manifest.dependencies) {
      const target = this.packs.get(dep.packId);
      if (!target) {
        throw new Error(`Missing dependency "${dep.packId}" required by "${manifest.id}".`);
      }
      if (compareSemver(target.manifest.version, dep.minVersion) < 0) {
        throw new Error(
          `Dependency "${dep.packId}" version ${target.manifest.version} is below required ${dep.minVersion}.`
        );
      }
    }

    const existing = this.packs.get(manifest.id);
    const now = new Date().toISOString();
    const state: InstalledPackState = {
      manifest: { ...manifest, isCore: existing?.manifest.isCore ?? manifest.isCore },
      status: 'inactive',
      enabled: existing ? existing.enabled : true,
      config: {
        ...this.buildDefaultConfig(manifest),
        ...(existing?.config ?? {}),
        ...(configOverrides ?? {}),
      },
      installedAt: existing?.installedAt ?? now,
      updatedAt: now,
      verification: { functional: false, checkedAt: now, checks: [] },
    };

    this.packs.set(manifest.id, state);
    return state;
  }

  public activate(packId: string, ctx?: PackVerificationContext): InstalledPackState {
    const pack = this.packs.get(packId);
    if (!pack) throw new Error(`Power Pack "${packId}" is not installed.`);

    for (const dep of pack.manifest.dependencies) {
      const depPack = this.packs.get(dep.packId);
      if (!depPack || !depPack.enabled) {
        throw new Error(`Cannot activate "${packId}": dependency "${dep.packId}" is inactive.`);
      }
    }

    pack.enabled = true;
    pack.updatedAt = new Date().toISOString();
    return this.verifyPack(packId, ctx);
  }

  public deactivate(packId: string): InstalledPackState {
    const pack = this.packs.get(packId);
    if (!pack) throw new Error(`Power Pack "${packId}" is not installed.`);

    for (const other of this.packs.values()) {
      if (other.manifest.id !== packId && other.enabled) {
        if (other.manifest.dependencies.some((d) => d.packId === packId)) {
          throw new Error(`Cannot deactivate "${packId}": active pack "${other.manifest.id}" depends on it.`);
        }
      }
    }

    pack.enabled = false;
    pack.status = 'inactive';
    pack.updatedAt = new Date().toISOString();
    return pack;
  }

  public configure(packId: string, config: Record<string, unknown>): InstalledPackState {
    const pack = this.packs.get(packId);
    if (!pack) throw new Error(`Power Pack "${packId}" is not installed.`);
    pack.config = { ...pack.config, ...config };
    pack.updatedAt = new Date().toISOString();
    return pack;
  }

  public remove(packId: string): void {
    const pack = this.packs.get(packId);
    if (!pack) throw new Error(`Power Pack "${packId}" is not installed.`);
    if (pack.manifest.isCore) {
      throw new Error(`Core pack "${packId}" cannot be removed; deactivate it instead.`);
    }
    for (const other of this.packs.values()) {
      if (other.manifest.id !== packId && other.manifest.dependencies.some((d) => d.packId === packId)) {
        throw new Error(`Cannot remove "${packId}": pack "${other.manifest.id}" depends on it.`);
      }
    }
    this.packs.delete(packId);
  }

  public verifyPack(packId: string, ctx: PackVerificationContext = {}): InstalledPackState {
    const pack = this.packs.get(packId);
    if (!pack) throw new Error(`Power Pack "${packId}" is not installed.`);

    const registry = ctx.registry ?? new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const checks: PackCheckResult[] = [];
    const checkedAt = new Date().toISOString();

    if (!pack.enabled) {
      pack.status = 'inactive';
      pack.verification = { functional: false, checkedAt, checks: [{ name: 'activation', passed: false, detail: 'Pack is deactivated.' }] };
      return pack;
    }

    for (const dep of pack.manifest.dependencies) {
      const depPack = this.packs.get(dep.packId);
      const ok = Boolean(depPack && depPack.enabled && compareSemver(depPack.manifest.version, dep.minVersion) >= 0);
      checks.push({
        name: `dependency:${dep.packId}`,
        passed: ok,
        detail: ok ? `${dep.packId} v${depPack!.manifest.version} active` : `Requires ${dep.packId} >= ${dep.minVersion} active`,
      });
    }

    for (const capId of pack.manifest.requiredCapabilities) {
      const cap = registry.getCapability(capId);
      const adapter = registry.getAdapter(capId);
      const ok = Boolean(cap && adapter);
      checks.push({
        name: `capability:${capId}`,
        passed: ok,
        detail: ok ? 'Registered with server adapter' : 'Missing capability definition or adapter',
      });
    }

    for (const engine of pack.manifest.requiredEngines) {
      let passed = true;
      let detail = 'Engine ready';

      if (engine === 'EmailProvider') {
        passed = Boolean(ctx.hasEmailDelivery);
        detail = passed ? 'Email delivery provider configured' : 'RESEND_API_KEY / EMAIL_WEBHOOK_URL not configured';
      } else if (engine === 'ModelRouter') {
        passed = Boolean(ctx.hasLlmProvider);
        detail = passed ? 'LLM provider configured' : 'No active LLM API key configured';
      } else if (engine === 'MultiProviderEmbeddingService') {
        passed = Boolean(ctx.hasEmbeddingProvider);
        detail = passed ? 'Embedding provider configured' : 'No embedding API key configured (keyword fallback only)';
      } else if (engine === 'KnowledgeIngestor' || engine === 'HybridRetriever' || engine === 'MemoryManager') {
        passed = ctx.hasDatabase !== false;
        detail = passed ? 'Database storage reachable' : 'Database unreachable';
      }

      checks.push({ name: `engine:${engine}`, passed, detail });
    }

    const allPassed = checks.every((c) => c.passed);
    const anyPassed = checks.some((c) => c.passed);
    const status: PackRuntimeStatus = allPassed ? 'functional' : anyPassed ? 'degraded' : 'failed_checks';

    pack.status = status;
    pack.verification = { functional: allPassed, checkedAt, checks };
    return pack;
  }

  public verifyAll(ctx: PackVerificationContext = {}): InstalledPackState[] {
    for (const id of this.packs.keys()) {
      this.verifyPack(id, ctx);
    }
    return this.listPacks();
  }

  public listPacks(): InstalledPackState[] {
    return Array.from(this.packs.values());
  }

  public getPack(packId: string): InstalledPackState | null {
    return this.packs.get(packId) ?? null;
  }
}
