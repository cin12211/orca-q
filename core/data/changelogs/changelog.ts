// Changelog configuration
// The actual changelog content is loaded from core/data/changelogs/*.md files

export interface ChangelogEntry {
  version: string;
  date: string;
  content: string; // Markdown content
}

// Define changelog versions and their metadata
// The markdown content will be imported at build time
export const changelogMeta: Array<{ version: string; date: string }> = [
  { version: '1.1.30', date: '2026-12-22' },
  { version: '1.1.29', date: '2026-12-22' },
  { version: '1.1.28', date: '2026-12-22' },
  { version: '1.1.27', date: '2026-12-22' },
  { version: '1.1.26', date: '2026-12-21' },
  { version: '1.1.25', date: '2026-12-21' },
  { version: '1.1.24', date: '2026-12-20' },
  { version: '1.1.23', date: '2026-12-19' },
  { version: '1.1.22', date: '2026-12-15' },
  { version: '1.1.21', date: '2026-12-15' },
  { version: '1.1.20', date: '2026-12-14' },
  { version: '1.1.19', date: '2026-12-07' },
  { version: '1.1.18', date: '2026-11-28' },
  { version: '1.1.17', date: '2026-11-02' },
  { version: '1.1.16', date: '2026-11-01' },
  { version: '1.1.15', date: '2026-10-31' },
  { version: '1.1.14', date: '2026-10-21' },
  { version: '1.1.13', date: '2026-09-19' },
  { version: '1.1.12', date: '2026-09-08' },
  { version: '1.1.11', date: '2026-08-09' },
  { version: '1.1.10', date: '2026-06-30' },
  { version: '1.1.9', date: '2026-06-23' },
  { version: '1.1.8', date: '2026-06-03' },
  { version: '1.1.7', date: '2026-05-26' },
  { version: '1.1.6', date: '2026-05-24' },
  { version: '1.1.2', date: '2026-04-29' },
  { version: '1.1.1', date: '2026-04-26' },
  { version: '1.1.0', date: '2026-04-25' },
  { version: '1.0.26', date: '2026-02-02' },
  { version: '1.0.25', date: '2026-02-01' },
  { version: '1.0.22', date: '2026-01-15' },
  { version: '1.0.0', date: '2025-09-21' },
];

// Get the latest version
export const getLatestVersion = () => changelogMeta[0]?.version || '0.0.0';

// Get versions newer than the last seen version
export const getVersionsSince = (lastSeenVersion: string): string[] => {
  const lastSeenIndex = changelogMeta.findIndex(
    entry => entry.version === lastSeenVersion
  );

  // If version not found, return all versions
  if (lastSeenIndex === -1) return changelogMeta.map(e => e.version);

  // Return all versions newer than the last seen
  return changelogMeta.slice(0, lastSeenIndex).map(e => e.version);
};

// Compare versions (returns true if v1 > v2)
export const isNewerVersion = (v1: string, v2: string): boolean => {
  const parts1 = v1.split('.').map(Number);
  const parts2 = v2.split('.').map(Number);

  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 > p2) return true;
    if (p1 < p2) return false;
  }
  return false;
};
