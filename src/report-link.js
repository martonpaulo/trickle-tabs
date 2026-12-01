// The settings page's «Report a bug» link opens the shared bug form (bench-setup's report
// shortcut, #26). Its href in options.html holds the repository, the template and the title
// prefix; this adds the fields the extension knows, by their shared id. A user agent and a
// version name no person, and the reporter reviews the form before sending it.

export function withReportFields(reportUrl, fields) {
  const url = new URL(reportUrl);
  for (const [id, value] of Object.entries(fields)) {
    const text = (value ?? '').trim();
    if (text) url.searchParams.set(id, text);
  }
  return url.href;
}
