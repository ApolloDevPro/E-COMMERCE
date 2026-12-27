#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, "..");
const envPath = path.join(backendDir, ".env");

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (existsSync(envPath)) {
    const line = readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .find((l) => l.trim().startsWith("DATABASE_URL="));
    if (line) {
      return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
    }
  }
  throw new Error("DATABASE_URL is not set and backend/.env was not found.");
}

function stripSchemaParam(url) {
  return url.replace(/([?&])schema=[^&]+&?/, "$1").replace(/[?&]$/, "");
}

function hasLocalPgDump() {
  const result = spawnSync("pg_dump", ["--version"], { stdio: "ignore", shell: true });
  return result.status === 0;
}

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function backup() {
  const url = stripSchemaParam(loadDatabaseUrl());
  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.join(backendDir, "backups");
  mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `shopkart-${timestamp()}.sql`);
  const container = process.env.BACKUP_DB_CONTAINER || "shopkart-db";

  let result;
  if (hasLocalPgDump()) {
    const args = ["--no-owner", "--no-privileges", "--format=plain", "--file", file, url];
    result = spawnSync("pg_dump", args, { stdio: "inherit" });
  } else {
    const dbUser = new URL(url).username || "shopkart";
    const dbName = new URL(url).pathname.replace(/^\//, "") || "shopkart";
    result = spawnSync(
      "docker",
      ["exec", container, "pg_dump", "-U", dbUser, "-d", dbName, "--no-owner", "--no-privileges", "--format=plain"],
      { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 512 * 1024 * 1024 },
    );
    if (result.status === 0) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(file, result.stdout);
    }
  }
  if (result.status !== 0) {
    console.error("Backup failed. Ensure pg_dump or Docker (container " + container + ") is available.");
    process.exit(1);
  }
  const size = statSync(file).size;
  console.log(`Backup written to ${file} (${(size / 1024).toFixed(1)} KB)`);
  console.log("IMPORTANT: backups contain customer data. Store them encrypted and restrict access.");
}

function restore() {
  const file = process.argv[3];
  if (!file) {
    console.error("Usage: node scripts/backup.mjs --restore <path-to-backup.sql>");
    process.exit(1);
  }
  const absolute = path.resolve(file);
  if (!existsSync(absolute)) {
    console.error(`Backup file not found: ${absolute}`);
    process.exit(1);
  }
  const url = stripSchemaParam(loadDatabaseUrl());
  const container = process.env.BACKUP_DB_CONTAINER || "shopkart-db";
  let result;
  if (hasLocalPsql()) {
    result = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-f", absolute], { stdio: "inherit" });
  } else {
    const dbUser = new URL(url).username || "shopkart";
    const dbName = new URL(url).pathname.replace(/^\//, "") || "shopkart";
    result = spawnSync(
      "docker",
      ["exec", "-i", container, "psql", "-U", dbUser, "-d", dbName, "-v", "ON_ERROR_STOP=1"],
      { stdio: ["pipe", "inherit", "inherit"], input: readFileSync(absolute) },
    );
  }
  if (result.status !== 0) {
    console.error("Restore failed.");
    process.exit(1);
  }
  console.log("Restore complete. Run `npx prisma migrate deploy` if restoring into a fresh database.");
}

function hasLocalPsql() {
  const result = spawnSync("psql", ["--version"], { stdio: "ignore", shell: true });
  return result.status === 0;
}

const isRestore = process.argv.includes("--restore");
if (isRestore) {
  await restore();
} else {
  await backup();
}
