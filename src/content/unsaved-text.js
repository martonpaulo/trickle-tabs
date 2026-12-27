// Tells Trickle Tabs while this page holds text the person typed and did not send, so the tab
// stays awake and the text is not lost. It looks at a changed field only to know whether it is empty,
// and reports only yes or no: the text is never kept, copied or sent.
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
    globalThis.PAGE_BROWSER.send({ type: globalThis.MESSAGES.unsavedText, unsaved }).catch(() => {});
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
