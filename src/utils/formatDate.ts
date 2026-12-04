// A short date in the browser's language, e.g. "Dec 4, 2026".
export const formatDate = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
