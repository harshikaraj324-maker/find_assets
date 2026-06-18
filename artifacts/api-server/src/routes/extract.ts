import { Router, Request, Response } from "express";
import multer from "multer";
import AdmZip from "adm-zip";
import path from "path";
import fs from "fs";
import os from "os";
import { v4 as uuidv4 } from "uuid";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
});

function getTempDir(sessionId: string): string {
  return path.join(os.tmpdir(), "apk-extractor", sessionId);
}

function cleanupOldSessions() {
  const baseTmp = path.join(os.tmpdir(), "apk-extractor");
  if (!fs.existsSync(baseTmp)) return;
  try {
    const dirs = fs.readdirSync(baseTmp);
    const now = Date.now();
    for (const dir of dirs) {
      const fullPath = path.join(baseTmp, dir);
      try {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > 30 * 60 * 1000) {
          fs.rmSync(fullPath, { recursive: true, force: true });
        }
      } catch {}
    }
  } catch {}
}

router.post("/extract-assets", upload.single("apk"), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "Koi file upload nahi hui" });
      return;
    }

    cleanupOldSessions();

    const zip = new AdmZip(req.file.buffer);
    const entries = zip.getEntries();

    const assetEntries = entries.filter(
      (e) => !e.isDirectory && (e.entryName.startsWith("assets/") || e.entryName.startsWith("assets\\"))
    );

    if (assetEntries.length === 0) {
      res.status(404).json({ error: "Is APK mein koi 'assets' folder nahi mila" });
      return;
    }

    const sessionId = uuidv4();
    const tmpDir = getTempDir(sessionId);
    fs.mkdirSync(tmpDir, { recursive: true });

    for (const entry of assetEntries) {
      const outPath = path.join(tmpDir, entry.entryName);
      const outDir = path.dirname(outPath);
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(outPath, entry.getData());
    }

    const fileList = assetEntries.map((e) => {
      const ext = path.extname(e.entryName).toLowerCase().replace(".", "");
      let type = "other";
      if (["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg"].includes(ext)) type = "image";
      else if (["html", "htm", "xml"].includes(ext)) type = "html";
      return { name: path.basename(e.entryName), path: e.entryName, size: e.header.size, type };
    });

    res.json({ sessionId, totalFiles: fileList.length, files: fileList });
  } catch {
    res.status(500).json({ error: "APK extract karne mein error aayi. Valid APK/ZIP file upload karein." });
  }
});

router.get("/download-assets/:sessionId", (req: Request, res: Response) => {
  const { sessionId } = req.params;
  const tmpDir = getTempDir(sessionId);
  const assetsDir = path.join(tmpDir, "assets");

  if (!fs.existsSync(assetsDir)) {
    res.status(404).json({ error: "Session nahi mili ya expire ho gayi" });
    return;
  }

  try {
    const outZip = new AdmZip();

    function addDirToZip(dirPath: string, zipPath: string) {
      const entries = fs.readdirSync(dirPath);
      for (const entry of entries) {
        const full = path.join(dirPath, entry);
        const zipEntry = zipPath ? `${zipPath}/${entry}` : entry;
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
          addDirToZip(full, zipEntry);
        } else {
          outZip.addFile(zipEntry, fs.readFileSync(full));
        }
      }
    }

    addDirToZip(assetsDir, "assets");

    const buffer = outZip.toBuffer();
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", "attachment; filename=assets.zip");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  } catch {
    res.status(500).json({ error: "ZIP banana mein error aayi" });
  }
});

router.get("/file/:sessionId", (req: Request, res: Response) => {
  const { sessionId } = req.params;
  const filePath = req.query.p as string;
  if (!filePath) {
    res.status(400).json({ error: "Missing file path" });
    return;
  }
  const tmpDir = getTempDir(sessionId);
  const fullPath = path.resolve(tmpDir, filePath);

  if (!fullPath.startsWith(tmpDir + path.sep) && fullPath !== tmpDir) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  res.sendFile(fullPath);
});

export default router;
