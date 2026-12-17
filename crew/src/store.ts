import * as fs from "fs";
import * as path from "path";

export interface CheckpointRecord {
  key: string;
  mutantId: string;
  state: string;
  updatedAt: string;
  [key: string]: unknown;
}

export class CheckpointStore {
  private filePath: string;
  private records: Map<string, CheckpointRecord>;

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
    this.records = new Map<string, CheckpointRecord>();
    this.load();
  }

  public load(): void {
    this.records.clear();
    if (fs.existsSync(this.filePath)) {
      try {
        const content = fs.readFileSync(this.filePath, "utf-8");
        if (content.trim()) {
          const parsed = JSON.parse(content) as Record<string, CheckpointRecord>;
          for (const [key, record] of Object.entries(parsed)) {
            this.records.set(key, record);
          }
        }
      } catch (err) {
        throw new Error(
          `Failed to load store from ${this.filePath}: ${(err as Error).message}`
        );
      }
    }
  }

  public save(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const obj: Record<string, CheckpointRecord> = {};
    for (const [key, record] of Array.from(this.records.entries())) {
      obj[key] = record;
    }

    const json = JSON.stringify(obj, null, 2);
    const tempPath = `${this.filePath}.tmp.${Date.now()}_${Math.random()
      .toString(36)
      .substring(2, 8)}`;

    fs.writeFileSync(tempPath, json, "utf-8");
    fs.renameSync(tempPath, this.filePath);
  }

  public get(key: string): CheckpointRecord | undefined {
    return this.records.get(key);
  }

  public set(key: string, record: CheckpointRecord): void {
    this.records.set(key, record);
    this.save();
  }

  public has(key: string): boolean {
    return this.records.has(key);
  }

  public delete(key: string): boolean {
    const existed = this.records.delete(key);
    if (existed) {
      this.save();
    }
    return existed;
  }

  public getAll(): Record<string, CheckpointRecord> {
    const obj: Record<string, CheckpointRecord> = {};
    for (const [key, record] of Array.from(this.records.entries())) {
      obj[key] = record;
    }
    return obj;
  }

  public keys(): string[] {
    return Array.from(this.records.keys());
  }

  public values(): CheckpointRecord[] {
    return Array.from(this.records.values());
  }

  public size(): number {
    return this.records.size;
  }
}
