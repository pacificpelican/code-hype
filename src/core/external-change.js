export function externalChangeAction(bufferMtimeMs, diskMtimeMs, savedText, diskText, dirty) {
  if (bufferMtimeMs === diskMtimeMs && savedText === diskText) return 'unchanged';
  return dirty ? 'preserve-dirty' : 'reload';
}
