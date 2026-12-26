import Database from "better-sqlite3";
import fssync from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { schema } from "../schema";

const DRIZZLE_MIGRATIONS_TABLE = "__drizzle_migrations__";

export function migrateDatabase(db: Database.Database, _dbPath: string): void {
  const drizzleDb = drizzle(db, { schema });
  migrate(drizzleDb, {
    migrationsFolder: resolveMigrationsFolder(),
    migrationsTable: DRIZZLE_MIGRATIONS_TABLE,
  });
}

function resolveMigrationsFolder(): string {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    process.env.SHIGUANG_MIGRATIONS_DIR,
    path.resolve(process.cwd(), "drizzle"),
    resourcesPath ? path.join(resourcesPath, "app.asar", "drizzle") : null,
    resourcesPath ? path.join(resourcesPath, "app", "drizzle") : null,
    path.resolve(__dirname, "../../drizzle"),
  ].filter((candidate): candidate is string => Boolean(candidate));
  const migrationsFolder = candidates.find((candidate) =>
    fssync.existsSync(path.join(candidate, "meta", "_journal.json")),
  );
  if (!migrationsFolder) {
    throw new Error(`Unable to find Drizzle migrations folder. Checked: ${candidates.join(", ")}`);
  }
  return migrationsFolder;
}
