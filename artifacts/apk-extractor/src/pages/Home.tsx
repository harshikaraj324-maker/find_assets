import { useState, useRef, useCallback } from "react";
import { Upload, Download, Image, FileText, Package, RefreshCw, CheckCircle2 } from "lucide-react";

interface FileEntry {
  name: string;
  path: string;
  size: number;
  type: string;
}

interface ExtractionResult {
  sessionId: string;
  totalFiles: number;
  files: FileEntry[];
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Home() {
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState("");
  const [apkName, setApkName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setLoading(true);
    setError("");
    setResult(null);
    setApkName(file.name);

    const form = new FormData();
    form.append("apk", file);

    try {
      const res = await fetch("/api/extract-assets", { method: "POST", body: form });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Extraction fail ho gayi");
      }
      const data: ExtractionResult = await res.json();
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Kuch galat ho gaya");
    } finally {
      setLoading(false);
    }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const reset = () => {
    setResult(null);
    setError("");
    setApkName("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const images = result?.files.filter((f) => f.type === "image") ?? [];
  const htmlFiles = result?.files.filter((f) => f.type === "html") ?? [];
  const others = result?.files.filter((f) => f.type === "other") ?? [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-2">
            <Package className="w-9 h-9 text-indigo-400" />
            <h1 className="text-3xl font-bold text-white">APK Assets Extractor</h1>
          </div>
          <p className="text-slate-400 text-sm">APK upload karo → assets ka complete ZIP download karo</p>
        </div>

        {!result ? (
          <div className="bg-slate-800/60 backdrop-blur rounded-2xl border border-slate-700 p-6">
            <div
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${
                dragging
                  ? "border-indigo-400 bg-indigo-900/30"
                  : "border-slate-600 hover:border-indigo-500 hover:bg-slate-700/40"
              } ${loading ? "pointer-events-none opacity-60" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => !loading && fileRef.current?.click()}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".apk,.zip,.xapk"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
              />
              {loading ? (
                <div className="flex flex-col items-center gap-4">
                  <div className="w-14 h-14 border-4 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                  <div>
                    <p className="text-slate-200 font-semibold">Assets extract ho rahi hain...</p>
                    <p className="text-slate-400 text-sm mt-1">{apkName}</p>
                  </div>
                </div>
              ) : (
                <>
                  <Upload className="w-14 h-14 text-indigo-400 mx-auto mb-4" />
                  <p className="text-lg font-semibold text-slate-200 mb-1">APK yahan drop karo</p>
                  <p className="text-slate-400 text-sm">ya click karke select karo</p>
                  <p className="text-slate-500 text-xs mt-3">.apk • .xapk • .zip &nbsp;|&nbsp; Max 500 MB</p>
                </>
              )}
            </div>

            {error && (
              <div className="mt-4 bg-red-900/40 border border-red-500/40 text-red-300 rounded-xl p-3 text-sm text-center">
                ⚠️ {error}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-slate-800/60 backdrop-blur rounded-2xl border border-slate-700 p-6 space-y-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-green-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-white truncate">{apkName}</p>
                <p className="text-slate-400 text-sm">{result.totalFiles} files assets folder mein</p>
              </div>
              <button onClick={reset} className="text-slate-400 hover:text-slate-200 transition-colors text-sm flex items-center gap-1">
                <RefreshCw className="w-4 h-4" /> Dobara
              </button>
            </div>

            <div className="flex gap-3 text-sm">
              {images.length > 0 && (
                <div className="flex items-center gap-1.5 bg-green-900/30 border border-green-700/40 text-green-300 px-3 py-1.5 rounded-lg">
                  <Image className="w-4 h-4" /> {images.length} images
                </div>
              )}
              {htmlFiles.length > 0 && (
                <div className="flex items-center gap-1.5 bg-orange-900/30 border border-orange-700/40 text-orange-300 px-3 py-1.5 rounded-lg">
                  <FileText className="w-4 h-4" /> {htmlFiles.length} HTML files
                </div>
              )}
              {others.length > 0 && (
                <div className="flex items-center gap-1.5 bg-slate-700/60 border border-slate-600 text-slate-300 px-3 py-1.5 rounded-lg">
                  <Package className="w-4 h-4" /> {others.length} other
                </div>
              )}
            </div>

            <a
              href={`/api/download-assets/${result.sessionId}`}
              download="assets.zip"
              className="flex items-center justify-center gap-3 w-full bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-semibold text-lg py-4 rounded-xl transition-colors shadow-lg shadow-indigo-900/40"
            >
              <Download className="w-5 h-5" />
              Download Assets ZIP
            </a>

            <p className="text-center text-xs text-slate-500">
              Images + HTML + sab kuch andar hoga — complete assets folder
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
