const UNITS = ['B', 'KB', 'MB', 'GB']

// A file size people can read, e.g. "1.2 MB". Uses 1024 per step, like a file manager.
export const formatBytes = (bytes: number): string => {
  let value = bytes
  let unit = 0

  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit += 1
  }

  // Whole bytes need no decimal; larger units show one, trimmed when it is a round number.
  const text = unit === 0 ? String(value) : value.toFixed(1).replace(/\.0$/, '')

  return `${text} ${UNITS[unit]}`
}
