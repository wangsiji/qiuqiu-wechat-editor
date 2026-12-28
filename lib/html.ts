export const escapeHtml = (s: string) => s
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

export const safeUrl = (url: string) => {
  const trimmed = url.trim();
  return /^(https?:|\.{0,2}\/|#)/i.test(trimmed) ? trimmed : "#";
};
