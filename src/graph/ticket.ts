const DEFAULT_PATTERN = /([a-z]+)-(\d+)/i;

export function parseTicketKey(
  branchName: string,
  pattern: RegExp = DEFAULT_PATTERN,
): string | null {
  const m = branchName.match(pattern);
  if (!m) return null;
  return `${m[1].toUpperCase()}-${m[2]}`;
}
