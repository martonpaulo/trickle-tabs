// The version of the data the extension keeps in the browser's local storage area (#41): the
// settings, the on and off switch and the daily count. A later change of format raises
// STORED_DATA_VERSION and adds its step to upgradeStoredData, so old data is told from new.
// The session area needs no version: the browser clears it when it closes or updates the extension.
// No browser API here, so Node tests can import it.
export const VERSION_KEY = 'trickle-tabs.version';
export const STORED_DATA_VERSION = 1;

// Returns the values to write so the stored data matches this version; {} when it already does.
// Version 1 is the format kept before the version existed, so data with no version only gains it.
// A newer version, written by a later release, is never lowered.
export function upgradeStoredData(stored) {
  const version = stored?.[VERSION_KEY];
  if (Number.isInteger(version) && version >= STORED_DATA_VERSION) return {};
  return { [VERSION_KEY]: STORED_DATA_VERSION };
}
