import { AuditLog } from "./types";

export class AuditLogger {
  private logs: AuditLog[] = [];
  private maxSize: number;

  constructor(maxSize: number = 10000) {
    this.maxSize = maxSize;
  }

  log(entry: AuditLog): void {
    this.logs.push(entry);

    // Trim oldest entries if exceeding max size
    if (this.logs.length > this.maxSize) {
      this.logs = this.logs.slice(-this.maxSize);
    }
  }

  getLog(flagKey?: string, limit: number = 50): AuditLog[] {
    let filtered = this.logs;

    if (flagKey) {
      filtered = filtered.filter((entry) => entry.flagKey === flagKey);
    }

    return filtered
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  getLogByAction(action: AuditLog["action"], limit: number = 50): AuditLog[] {
    return this.logs
      .filter((entry) => entry.action === action)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  getLogByUser(userId: string, limit: number = 50): AuditLog[] {
    return this.logs
      .filter((entry) => entry.userId === userId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  getStats(): {
    totalEntries: number;
    creates: number;
    updates: number;
    deletes: number;
    toggles: number;
    uniqueFlags: number;
    uniqueUsers: number;
  } {
    const actions = { creates: 0, updates: 0, deletes: 0, toggles: 0 };
    const flags = new Set<string>();
    const users = new Set<string>();

    for (const entry of this.logs) {
      flags.add(entry.flagKey);
      if (entry.userId) users.add(entry.userId);

      switch (entry.action) {
        case "create": actions.creates++; break;
        case "update": actions.updates++; break;
        case "delete": actions.deletes++; break;
        case "toggle": actions.toggles++; break;
      }
    }

    return {
      totalEntries: this.logs.length,
      ...actions,
      uniqueFlags: flags.size,
      uniqueUsers: users.size,
    };
  }

  clear(): void {
    this.logs = [];
  }
}
