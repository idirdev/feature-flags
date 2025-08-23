import { EvaluationContext, EvaluationResult, FlagValue, Flag } from "./types";

interface SDKConfig {
  apiUrl: string;
  apiKey: string;
  pollingIntervalMs?: number;
  defaultContext?: EvaluationContext;
  onError?: (error: Error) => void;
}

type ChangeCallback = (flagKey: string, value: FlagValue, previousValue: FlagValue | undefined) => void;

export class FeatureFlagSDK {
  private config: SDKConfig;
  private cache: Map<string, EvaluationResult> = new Map();
  private flags: Map<string, Flag> = new Map();
  private pollingTimer: NodeJS.Timeout | null = null;
  private changeCallbacks: ChangeCallback[] = [];
  private initialized = false;

  constructor(config: SDKConfig) {
    this.config = {
      pollingIntervalMs: 30000,
      ...config,
    };
  }

  async init(): Promise<void> {
    await this.fetchFlags();
    this.startPolling();
    this.initialized = true;
  }

  async isEnabled(key: string, context?: EvaluationContext): Promise<boolean> {
    const result = await this.evaluateFlag(key, context);
    return result.value === true;
  }

  async getVariant(key: string, context?: EvaluationContext): Promise<string | undefined> {
    const result = await this.evaluateFlag(key, context);
    return result.variant;
  }

  async getValue<T extends FlagValue>(key: string, defaultValue: T, context?: EvaluationContext): Promise<T> {
    try {
      const result = await this.evaluateFlag(key, context);
      return result.value as T;
    } catch {
      return defaultValue;
    }
  }

  onChange(callback: ChangeCallback): () => void {
    this.changeCallbacks.push(callback);
    return () => {
      this.changeCallbacks = this.changeCallbacks.filter((cb) => cb !== callback);
    };
  }

  getCachedValue(key: string): EvaluationResult | undefined {
    return this.cache.get(key);
  }

  getAllCachedFlags(): Record<string, FlagValue> {
    const result: Record<string, FlagValue> = {};
    for (const [key, evaluation] of this.cache) {
      result[key] = evaluation.value;
    }
    return result;
  }

  destroy(): void {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
    this.cache.clear();
    this.flags.clear();
    this.changeCallbacks = [];
    this.initialized = false;
  }

  private async evaluateFlag(key: string, context?: EvaluationContext): Promise<EvaluationResult> {
    const ctx = { ...this.config.defaultContext, ...context };

    // Try cache first
    const cached = this.cache.get(key);
    if (cached) return cached;

    // Call API
    try {
      const response = await this.fetch(`/flags/${key}/evaluate`, {
        method: "POST",
        body: JSON.stringify(ctx),
      });

      const result: EvaluationResult = await response.json();
      this.cache.set(key, result);
      return result;
    } catch (err) {
      this.handleError(err as Error);
      return { flagKey: key, value: false, reason: "default_value" };
    }
  }

  private async fetchFlags(): Promise<void> {
    try {
      const response = await this.fetch("/flags");
      const data = await response.json();

      const previousFlags = new Map(this.flags);
      this.flags.clear();

      for (const flag of data.flags) {
        this.flags.set(flag.key, flag);

        // Check for changes
        const prev = previousFlags.get(flag.key);
        if (prev && prev.version !== flag.version) {
          const prevCached = this.cache.get(flag.key);
          this.cache.delete(flag.key);

          // Re-evaluate with default context
          if (this.config.defaultContext) {
            const result = await this.evaluateFlag(flag.key, this.config.defaultContext);
            if (prevCached && prevCached.value !== result.value) {
              this.notifyChange(flag.key, result.value, prevCached.value);
            }
          }
        }
      }
    } catch (err) {
      this.handleError(err as Error);
    }
  }

  private startPolling(): void {
    if (this.config.pollingIntervalMs && this.config.pollingIntervalMs > 0) {
      this.pollingTimer = setInterval(() => {
        this.fetchFlags();
      }, this.config.pollingIntervalMs);
    }
  }

  private notifyChange(flagKey: string, value: FlagValue, previousValue: FlagValue | undefined): void {
    for (const callback of this.changeCallbacks) {
      try {
        callback(flagKey, value, previousValue);
      } catch (err) {
        this.handleError(err as Error);
      }
    }
  }

  private async fetch(path: string, options?: RequestInit): Promise<Response> {
    const url = `${this.config.apiUrl}${path}`;
    const response = await globalThis.fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.config.apiKey}`,
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }

    return response;
  }

  private handleError(error: Error): void {
    if (this.config.onError) {
      this.config.onError(error);
    } else {
      console.error("[FeatureFlags SDK]", error.message);
    }
  }
}
