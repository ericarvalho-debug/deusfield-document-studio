const DEFAULT_ALLOWED_ORIGINS = [
  "https://deusfiel.onrender.com",
  "https://deusfieloficial.onrender.com",
  "https://deusfielbak.onrender.com",
  "https://deusfield-document-studio.lovable.app",
  "https://preview--deusfield-document-studio.lovable.app",
  "http://localhost:5173",
  "http://localhost:8080",
  "http://localhost:3000",
];

export function isAllowedOrigin(origin, configuredOrigins = "") {
  if (!origin) return true;
  const allowedOrigins = new Set([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...String(configuredOrigins).split(",").map((value) => value.trim()).filter(Boolean),
  ]);
  return allowedOrigins.has(origin);
}
