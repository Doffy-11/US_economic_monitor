// Close a Puppeteer browser completely. About 20 seconds after it starts, Chrome launches its own
// updater, which, like its crash handler, outlives Chrome and keeps Chrome's output pipes open: the
// test process then waits for output that never ends. Once Chrome has exited, close our ends of them.
export async function closeBrowser(browser) {
  const chrome = browser?.process();
  await browser?.close();
  for (const stream of chrome?.stdio ?? []) stream?.destroy();
}
