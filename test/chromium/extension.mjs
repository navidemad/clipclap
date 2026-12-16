import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';

async function diagnostics(context, messages) {
  await mkdir('test-results', { recursive: true });
  const dir = await mkdtemp('test-results/chromium-');
  console.error(`Diagnostics Chromium dans ${dir}`);
  for (const [index, page] of context.pages().entries()) {
    if (page.url() === 'about:blank') continue;
    messages.push(page.url());
    const dialogs = await page
      .locator('dialog[open], [role=alert]')
      .allInnerTexts()
      .catch(() => []);
    messages.push(...dialogs);
    await page.screenshot({ path: `${dir}/page-${index}.png`, timeout: 3000 }).catch(console.error);
  }
  await writeFile(`${dir}/diagnostic.txt`, messages.join('\n'));
  await context.tracing.stop({ path: `${dir}/trace.zip` });
}

export function testExtension(name, run, { nativeDownloads = false, offline = false } = {}) {
  test(name, { timeout: 40_000 }, async (t) => {
    const extension = resolve('.output/chrome-mv3');
    const dir = nativeDownloads ? await mkdtemp(resolve(tmpdir(), 'studio-image-')) : '';
    const profile = dir && resolve(dir, 'profil');
    const downloads = dir && resolve(dir, 'sortie');
    if (nativeDownloads) {
      await mkdir(resolve(profile, 'Default'), { recursive: true });
      await mkdir(downloads);
      await writeFile(
        resolve(profile, 'Default', 'Preferences'),
        JSON.stringify({
          download: { default_directory: downloads, prompt_for_download: false },
        }),
      );
    }
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
        ...(offline ? ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'] : []),
      ],
    });
    t.after(async () => {
      await context.close();
      if (dir) await rm(dir, { recursive: true, force: true });
    });
    const messages = [name];
    context.on('console', (message) => {
      if (message.type() === 'error') messages.push(message.text());
    });
    context.on('weberror', (event) => messages.push(String(event.error())));
    await context.tracing.start({ screenshots: true, snapshots: true });
    try {
      await run(context, downloads);
    } catch (error) {
      // Une page déjà fermée ne doit pas masquer la cause de l’échec.
      await diagnostics(context, messages).catch(console.error);
      throw error;
    }
  });
}
