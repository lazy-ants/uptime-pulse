/**
 * Parses a newline separated URL list. Blank lines and `#` comments are ignored. A comment starts
 * the line or follows a space; any other `#` belongs to the URL.
 */
export function parseUrlList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|\s)#.*$/, "").trim())
    .filter((line) => line.length > 0);
}
