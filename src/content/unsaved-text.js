// Tells Trickle Tabs while this page holds text the person typed and did not send, so the tab
// stays awake and the text is not lost. It reads no text: it only knows that a field changed.
(() => {
  const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'number']);
  const edited = new Set();
  let unsaved = false;

  const isTextField = (element) =>
    element instanceof HTMLTextAreaElement
    || (element instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(element.type))
    || Boolean(element?.isContentEditable);

  const isEmpty = (element) => (element.isContentEditable ? element.textContent : element.value).trim() === '';

  function report(value) {
    if (value === unsaved) return;
    unsaved = value;
    chrome.runtime.sendMessage({ type: globalThis.MESSAGES.unsavedText, unsaved }).catch(() => {});
  }

  addEventListener('input', (event) => {
    if (!event.isTrusted || !isTextField(event.target)) return;
    edited.add(event.target);
    // Text that was typed and then erased again is not worth keeping a tab awake for.
    report([...edited].some((field) => field.isConnected && !isEmpty(field)));
  }, true);

  addEventListener('submit', () => {
    edited.clear();
    report(false);
  }, true);
})();
