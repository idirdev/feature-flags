import { Flag } from "./types";
import { EventEmitter } from "events";

export class Store extends EventEmitter {
  private flags: Map<string, Flag> = new Map();
  private version: number = 0;

  has(key: string): boolean {
    return this.flags.has(key);
  }

  get(key: string): Flag | undefined {
    return this.flags.get(key);
  }

  set(key: string, flag: Flag): void {
    const isNew = !this.flags.has(key);
    this.flags.set(key, flag);
    this.version++;
    this.emit("change", { type: isNew ? "create" : "update", key, flag });
  }

  delete(key: string): boolean {
    const existed = this.flags.has(key);
    if (existed) {
      const flag = this.flags.get(key);
      this.flags.delete(key);
      this.version++;
      this.emit("change", { type: "delete", key, flag });
    }
    return existed;
  }

  getAll(): Flag[] {
    return Array.from(this.flags.values());
  }

  getKeys(): string[] {
    return Array.from(this.flags.keys());
  }

  getVersion(): number {
    return this.version;
  }

  size(): number {
    return this.flags.size;
  }

  clear(): void {
    this.flags.clear();
    this.version++;
    this.emit("change", { type: "clear" });
  }

  export(): Flag[] {
    return this.getAll().map((flag) => ({ ...flag }));
  }

  import(flags: Flag[]): number {
    let count = 0;
    for (const flag of flags) {
      this.flags.set(flag.key, { ...flag });
      count++;
    }
    this.version++;
    this.emit("change", { type: "import", count });
    return count;
  }

  snapshot(): { version: number; flags: Flag[]; timestamp: string } {
    return {
      version: this.version,
      flags: this.export(),
      timestamp: new Date().toISOString(),
    };
  }

  onChange(callback: (event: { type: string; key?: string; flag?: Flag }) => void): void {
    this.on("change", callback);
  }

  removeChangeListener(callback: (...args: any[]) => void): void {
    this.off("change", callback);
  }
}
