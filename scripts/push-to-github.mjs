import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const TOKEN = process.env.GITHUB_PERSONAL_ACCESS_TOKEN;
const OWNER = "harshikaraj324-maker";
const REPO = "find_assets";
const BASE = `https://api.github.com/repos/${OWNER}/${REPO}`;

const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  "Content-Type": "application/json",
  "User-Agent": "replit-agent",
  Accept: "application/vnd.github+json",
};

async function api(endpoint, options = {}) {
  const res = await fetch(`${BASE}${endpoint}`, { headers: HEADERS, ...options });
  const data = await res.json();
  if (!res.ok) throw new Error(`GitHub API error ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

function collectFiles(dir, base = "") {
  const entries = fs.readdirSync(dir);
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const rel = base ? `${base}/${entry}` : entry;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      const skip = ["node_modules", ".git", "dist", ".cache", "attached_assets", ".local"];
      if (skip.includes(entry)) continue;
      files.push(...collectFiles(full, rel));
    } else {
      const skip = ["pnpm-lock.yaml", ".tsbuildinfo"];
      if (skip.some((s) => entry.endsWith(s))) continue;
      const allowed = [".ts", ".tsx", ".js", ".mjs", ".json", ".yaml", ".toml", ".md", ".css", ".html"];
      if (!allowed.some((ext) => entry.endsWith(ext))) continue;
      files.push({ path: rel, full });
    }
  }
  return files;
}

async function createBlob(content) {
  const data = await api("/git/blobs", {
    method: "POST",
    body: JSON.stringify({ content: Buffer.from(content).toString("base64"), encoding: "base64" }),
  });
  return data.sha;
}

async function initRepo() {
  // Use Contents API to create README — this works on empty repos and initializes the branch
  const res = await fetch(`${BASE}/contents/README.md`, {
    method: "PUT",
    headers: HEADERS,
    body: JSON.stringify({
      message: "init",
      content: Buffer.from("# find_assets\nAPK Assets Extractor").toString("base64"),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Init failed: ${JSON.stringify(data)}`);
  return data.commit.sha; // base commit SHA
}

async function run() {
  console.log("Initializing repo...");
  const baseSha = await initRepo();
  console.log("Repo initialized, base commit:", baseSha);

  console.log("Collecting files...");
  const files = collectFiles(ROOT);
  console.log(`Found ${files.length} files`);

  console.log("Creating blobs...");
  const treeItems = [];
  for (const file of files) {
    try {
      const content = fs.readFileSync(file.full);
      const sha = await createBlob(content);
      treeItems.push({ path: file.path, mode: "100644", type: "blob", sha });
      process.stdout.write(".");
    } catch (e) {
      console.error(`\nSkipping ${file.path}: ${e.message}`);
    }
  }
  console.log(`\n${treeItems.length} blobs created`);

  console.log("Creating tree...");
  const tree = await api("/git/trees", {
    method: "POST",
    body: JSON.stringify({ tree: treeItems }),
  });

  console.log("Creating commit...");
  const commit = await api("/git/commits", {
    method: "POST",
    body: JSON.stringify({
      message: "Initial commit: APK Assets Extractor",
      tree: tree.sha,
      parents: [baseSha],
    }),
  });

  console.log("Updating main branch...");
  await api("/git/refs/heads/main", {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: true }),
  });

  console.log(`\nDone! https://github.com/${OWNER}/${REPO}`);
}

run().catch((e) => {
  console.error("Error:", e.message);
  process.exit(1);
});
