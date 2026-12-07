export const DEFAULT_FILE_EXTENSIONS = new Set([
  // Web/Markup
  ".js",
  ".css",
  ".html",
  ".htm",
  ".css",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".tsx",
  ".xml",
  ".xhtml",
  // Image
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".avif",
  ".bmp",
  ".tiff",
  ".svg",
  // Documents
  ".txt",
  // files
  ".ico",
  ".woff",
  ".woff2",
  ".json",
]);

function normalizeExtension(extension: string): string {
  const trimmed = extension.trim().toLowerCase();
  if (!trimmed) return "";
  return trimmed.startsWith(".") ? trimmed : `.${trimmed}`;
}

export function isFile(
  _path: string,
  additionalExtensions: ReadonlySet<string> = new Set(),
) {
  const filename = _path.slice(_path.lastIndexOf("/") + 1).toLowerCase();
  const accepted = [...DEFAULT_FILE_EXTENSIONS, ...additionalExtensions]
    .map(normalizeExtension)
    .filter(Boolean);
  return accepted.some((extension) => filename.endsWith(extension));
}
