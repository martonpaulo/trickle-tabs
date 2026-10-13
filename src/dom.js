// Small DOM helpers shared by the popup and the settings page.
export const $ = (id) => document.getElementById(id);

// Shows a short notice that floats over the page and fades by itself, so it never moves the layout.
// Restarting the animation shows it again for each new notice.
export function notify(element, text) {
  element.textContent = text;
  element.classList.remove('shown');
  void element.offsetWidth;
  if (text) element.classList.add('shown');
}
