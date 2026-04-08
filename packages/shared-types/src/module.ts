/**
 * Module system interfaces — Doc 01 Section 4.2
 * Every module in the platform must implement IModule.
 */

export interface ModuleConfig {
  [key: string]: unknown;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'failed';
  message?: string;
  timestamp: string;
}

export interface IModule {
  readonly id: string;
  readonly version: string;
  readonly dependencies: string[];

  initialize(config: ModuleConfig): Promise<void>;
  health(): Promise<HealthStatus>;
  shutdown(): Promise<void>;
}
