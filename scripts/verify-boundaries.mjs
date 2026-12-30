import nextEnv from "@next/env";
import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd());
const secrets = [process.env.GEMINI_API_KEY, process.env.OPENAI_API_KEY].filter(
  (value) => value && value.length > 12 && !/replace_with|placeholder/i.test(value),
);
const repositoryFiles = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const violations = [];
async function inspectFile(filename) {
  const content = await readFile(filename);
  if (secrets.some((secret) => content.includes(Buffer.from(secret)))) violations.push(filename);
}
for (const filename of repositoryFiles) await inspectFile(filename);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(filename)));
    else files.push(filename);
  }
  return files;
}
const clientFiles = await listFiles(".next/static");
for (const filename of clientFiles) await inspectFile(filename);
execFileSync("git", ["check-ignore", "-q", "--", ".env.local"]);
const manifest = JSON.parse(await readFile("package.json", "utf8"));
if (manifest.dependencies.openai || !manifest.dependencies["@google/genai"])
  throw new Error("Runtime provider dependency does not match Gemini configuration.");
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
if (
  !lock.packages["node_modules/@rolldown/binding-win32-x64-msvc"] ||
  !lock.packages["node_modules/@rolldown/binding-linux-x64-gnu"]
)
  throw new Error("Cross-platform test dependencies are missing from the lockfile.");
if (violations.length) {
  console.error(
    "FAIL: a configured credential was found in a repository or client-build file. File contents have not been printed.",
  );
  process.exitCode = 1;
} else {
  console.log(
    `PASS: configured credentials absent from ${repositoryFiles.length} repository files and ${clientFiles.length} client-build files.`,
  );
  console.log(
    "PASS: .env.local is ignored; runtime SDK is Google Gen AI; Windows and Linux native test dependencies are locked.",
  );
  if (!secrets.length)
    console.log("NOTE: no configured credential was available for an exact-value scan.");
}
