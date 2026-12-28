// Une capture stable de l’app simulée, commune à la visite et à l’atelier de relecture.

/** Attend ce qui bouge encore, puis capture la page entière, la fenêtre ouverte ou la partie `cible`. */
export async function capturer(page, chemin, { cible } = {}) {
  await cible?.waitFor();
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const visibles = [...document.images].filter((i) => i.checkVisibility());
    await Promise.all(
      visibles.map((i) =>
        Object.assign(i, { loading: 'eager' })
          .decode()
          .catch(() => {}),
      ),
    );
  });
  // Un message éphémère cacherait le bas de l’écran.
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status].fixed')].every((e) => getComputedStyle(e).opacity === '0'));
  const calque = (await page.locator('dialog[open], :popover-open').count()) > 0;
  if (cible) await cible.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  else if (!calque) await page.evaluate(() => scrollTo(0, 0));
  return page.screenshot({
    path: chemin,
    type: 'jpeg',
    quality: 82,
    scale: 'css',
    animations: 'disabled',
    fullPage: !calque && !cible,
  });
}
