import { v4 as uuidv4 } from "uuid";
import { Flag, FlagConfig, EvaluationContext, EvaluationResult } from "./types";
import { Evaluator } from "./Evaluator";
import { Store } from "./Store";
import { AuditLogger } from "./audit";

export class FlagManager {
  private store: Store;
  private evaluator: Evaluator;
  private audit: AuditLogger;

  constructor() {
    this.store = new Store();
    this.evaluator = new Evaluator();
    this.audit = new AuditLogger();
  }

  create(config: FlagConfig, userId?: string): Flag {
    if (this.store.has(config.key)) {
      throw new Error(`Flag with key "${config.key}" already exists`);
    }

    const flag: Flag = {
      ...config,
      rules: config.rules || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
      createdBy: userId,
    };

    this.store.set(flag.key, flag);
    this.audit.log({
      id: uuidv4(),
      flagKey: flag.key,
      action: "create",
      userId,
      timestamp: new Date().toISOString(),
      after: flag,
      description: `Created flag "${flag.name}"`,
    });

    return flag;
  }

  update(key: string, updates: Partial<FlagConfig>, userId?: string): Flag {
    const existing = this.store.get(key);
    if (!existing) throw new Error(`Flag "${key}" not found`);

    const before = { ...existing };
    const updated: Flag = {
      ...existing,
      ...updates,
      key: existing.key, // prevent key change
      updatedAt: new Date().toISOString(),
      version: existing.version + 1,
    };

    this.store.set(key, updated);
    this.audit.log({
      id: uuidv4(),
      flagKey: key,
      action: "update",
      userId,
      timestamp: new Date().toISOString(),
      before,
      after: updated,
      description: `Updated flag "${key}"`,
    });

    return updated;
  }

  delete(key: string, userId?: string): boolean {
    const existing = this.store.get(key);
    if (!existing) return false;

    this.store.delete(key);
    this.audit.log({
      id: uuidv4(),
      flagKey: key,
      action: "delete",
      userId,
      timestamp: new Date().toISOString(),
      before: existing,
      description: `Deleted flag "${key}"`,
    });

    return true;
  }

  toggle(key: string, userId?: string): Flag {
    const existing = this.store.get(key);
    if (!existing) throw new Error(`Flag "${key}" not found`);

    const before = { ...existing };
    existing.enabled = !existing.enabled;
    existing.updatedAt = new Date().toISOString();
    existing.version += 1;

    this.store.set(key, existing);
    this.audit.log({
      id: uuidv4(),
      flagKey: key,
      action: "toggle",
      userId,
      timestamp: new Date().toISOString(),
      before,
      after: existing,
      description: `Toggled flag "${key}" to ${existing.enabled ? "enabled" : "disabled"}`,
    });

    return existing;
  }

  get(key: string): Flag | undefined {
    return this.store.get(key);
  }

  getAll(tag?: string): Flag[] {
    const all = this.store.getAll();
    if (tag) return all.filter((f) => f.tags?.includes(tag));
    return all;
  }

  evaluate(key: string, context: EvaluationContext): EvaluationResult {
    const flag = this.store.get(key);
    if (!flag) {
      return { flagKey: key, value: false, reason: "default_value" };
    }
    return this.evaluator.evaluate(flag, context);
  }

  evaluateAll(context: EvaluationContext): Record<string, EvaluationResult> {
    const results: Record<string, EvaluationResult> = {};
    for (const flag of this.store.getAll()) {
      results[flag.key] = this.evaluator.evaluate(flag, context);
    }
    return results;
  }

  getAuditLog(flagKey?: string, limit: number = 50): any[] {
    return this.audit.getLog(flagKey, limit);
  }

  exportFlags(): Flag[] {
    return this.store.export();
  }

  importFlags(flags: Flag[], userId?: string): number {
    let imported = 0;
    for (const flag of flags) {
      this.store.set(flag.key, flag);
      this.audit.log({
        id: uuidv4(),
        flagKey: flag.key,
        action: "create",
        userId,
        timestamp: new Date().toISOString(),
        after: flag,
        description: `Imported flag "${flag.key}"`,
      });
      imported++;
    }
    return imported;
  }

  getStore(): Store {
    return this.store;
  }
}
