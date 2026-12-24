export type PackFamily =
  | 'communicator'
  | 'knowledge'
  | 'memory_rag'
  | 'skills_tools'
  | 'intelligence'
  | (string & {});

export interface PackDependency {
  packId: string;
  minVersion: string;
}

export interface PackConfigField {
  key: string;
  label: string;
  type: 'string' | 'boolean' | 'number';
  required?: boolean;
  defaultValue?: string | boolean | number;
}

export interface PackManifest {
  id: string;
  name: string;
  version: string;
  family: PackFamily;
  description: string;
  minCoreVersion: string;
  dependencies: PackDependency[];
  permissions: string[];
  requiredCapabilities: string[];
  requiredEngines: string[];
  configSchema?: PackConfigField[];
  author?: string;
  isCore?: boolean;
}

export interface PackCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface PackVerificationResult {
  functional: boolean;
  checkedAt: string;
  checks: PackCheckResult[];
}

export type PackRuntimeStatus = 'functional' | 'degraded' | 'inactive' | 'failed_checks';

export interface InstalledPackState {
  manifest: PackManifest;
  status: PackRuntimeStatus;
  enabled: boolean;
  config: Record<string, unknown>;
  installedAt: string;
  updatedAt: string;
  verification: PackVerificationResult;
}
