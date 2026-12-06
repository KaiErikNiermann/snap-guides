/**
 * Browser regression checks for what the docs' interactive demos promise and
 * no unit test sees: the flow examples' resize edges answer the pointer on a
 * band either side of the line, not on the 1px line the editors draw, and the
 * Concepts page's angle figure turns from its knob, holds a snapped angle
 * past the threshold, and renders without errors.
 *
 * usage: node scripts/demo-checks.ts BASE_URL
 * (`just docs-e2e` builds the docs, serves them and runs this.)
 * Exits non-zero, listing every failed check, when any check fails.
 */
import {chromium, type Page} from 'playwright';

const [base] = process.argv.slice(2);
if (!base) throw new Error('usage: node scripts/demo-checks.ts BASE_URL');
const at = (path: string): string =>
  new URL(path, base.endsWith('/') ? base : `${base}/`).href;

/** How far inside and outside an edge the pointer must still grab it, in css px. */
const BAND = 5;
const EDITORS = ['svelte-flow', 'react-flow', 'vue-flow'] as const;

const failures: string[] = [];
const expectThat = (isOk: boolean, what: string): void => {
  if (!isOk) failures.push(what);
};

/** Fails the run on any error the page logs or throws while it is checked. */
const watchErrors = (page: Page, where: string): void => {
  page.on('console', (m) => {
    if (m.type() === 'error')
      failures.push(`${where}: console error: ${m.text()}`);
  });
  page.on('pageerror', (e) => {
    failures.push(`${where}: ${e.message}`);
  });
};

/** What the element under a viewport point is: a resize line or corner, a connection handle, or other. */
const hitAt = (page: Page, x: number, y: number): Promise<string> =>
  page.evaluate(
    ([px = 0, py = 0]) => {
      const el = document.elementFromPoint(px, py);
      const cls = el?.getAttribute('class') ?? '';
      if (cls.includes('resize-control'))
        return cls.includes('handle') ? 'corner' : 'edge';
      if (/__handle(\s|$)/.test(cls)) return 'connection';
      return 'other';
    },
    [x, y]
  );

const checkEditor = async (page: Page, editor: string): Promise<void> => {
  watchErrors(page, editor);
  await page.goto(at(`examples/${editor}`), {waitUntil: 'networkidle'});
  // An upright node: a turned one has no resizer.
  const card = page.locator('.flow-card[style*="--card-angle: 0rad"]').first();
  await card.waitFor();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.locator('[class*="resize-control"]').first().waitFor();
  const b = await card.boundingBox();
  if (!b) throw new Error(`${editor}: the node is not on screen`);
  const right = b.x + b.width;
  const across = b.y + b.height * 0.3;
  const along = b.x + b.width * 0.3;
  for (const d of [-BAND, 0, BAND]) {
    expectThat(
      (await hitAt(page, right + d, across)) === 'edge',
      `${editor}: ${d} px from the right edge does not grab it`
    );
    expectThat(
      (await hitAt(page, along, b.y - d)) === 'edge',
      `${editor}: ${d} px from the top edge does not grab it`
    );
  }
  expectThat(
    (await hitAt(page, right + BAND - 1, b.y + b.height + BAND - 1)) ===
      'corner',
    `${editor}: just outside the bottom right corner does not grab it`
  );
  expectThat(
    (await hitAt(page, right, b.y + b.height / 2)) === 'connection',
    `${editor}: the resize band covers the connection handle`
  );

  // A real drag that starts outside the drawn line resizes the node.
  await page.mouse.move(right + 4, across);
  await page.mouse.down();
  await page.mouse.move(right + 44, across, {steps: 10});
  await page.mouse.up();
  const after = await card.boundingBox();
  expectThat(
    after !== null && after.width > b.width + 20,
    `${editor}: dragging from 4 px outside the right edge did not resize (${String(b.width)} -> ${String(after?.width)})`
  );
};

const checkAngleFigure = async (page: Page): Promise<void> => {
  watchErrors(page, 'concepts');
  await page.goto(at('docs/guide/concepts'), {waitUntil: 'networkidle'});
  const figure = page.locator('figure[aria-label^="A box being rotated"]');
  await figure.scrollIntoViewIfNeeded();
  const readout = figure.locator('.readout');
  const opening = await readout.textContent();
  expectThat(
    (await figure.locator('.snap-arc').count()) > 0,
    'concepts: the angle figure draws no snap arcs'
  );

  // Grabbing the body, not the knob, does not turn the box.
  const body = await figure.locator('.moving').boundingBox();
  if (!body) throw new Error('concepts: the moving box is not on screen');
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2);
  await page.mouse.down();
  await page.mouse.move(body.x + body.width, body.y + body.height, {
    steps: 8,
  });
  await page.mouse.up();
  expectThat(
    (await readout.textContent()) === opening,
    'concepts: dragging the box body turned it'
  );

  // The knob turns it.
  const knob = await figure.locator('.knob').boundingBox();
  if (!knob) throw new Error('concepts: the knob is not on screen');
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    knob.x + knob.width / 2 + 40,
    knob.y + knob.height / 2 + 20,
    {steps: 8}
  );
  await page.mouse.up();
  expectThat(
    (await readout.textContent()) !== opening,
    'concepts: dragging the knob did not turn the box'
  );

  // The hold, a degree at a time from the opening 21.4 (snapped to A's 20)
  // with a 2 degree threshold: 22.4 is held, 23.4 is past 1.5 times it.
  await figure.getByRole('button', {name: 'Reset'}).click();
  await figure.locator('input[type=range]').evaluate((input) => {
    const range = input as HTMLInputElement;
    range.value = String((2 * Math.PI) / 180);
    range.dispatchEvent(new Event('input', {bubbles: true}));
  });
  const stage = figure.getByRole('application');
  await stage.focus();
  await stage.press('ArrowRight');
  const held = (await readout.textContent()) ?? '';
  expectThat(
    held.includes('angle of A') &&
      (await figure.locator('path.release').count()) === 1,
    `concepts: 22.4° with a 2° threshold did not hold A's angle: ${held}`
  );
  await stage.press('ArrowRight');
  const free = (await readout.textContent()) ?? '';
  expectThat(
    free.includes('M is at 23.4°'),
    `concepts: 23.4° did not let go: ${free}`
  );
};

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: {width: 1100, height: 800},
  });
  // A page that does not come up fails fast, and the errors it logged say why.
  context.setDefaultTimeout(10_000);
  /** Runs one check; one that throws is a failure, and the rest still run. */
  const attempt = async (
    name: string,
    run: (page: Page) => Promise<void>
  ): Promise<void> => {
    try {
      await run(await context.newPage());
    } catch (error) {
      failures.push(
        `${name}: ${error instanceof Error ? error.message.split('\n', 1)[0] : String(error)}`
      );
    }
  };
  for (const editor of EDITORS)
    await attempt(editor, (page) => checkEditor(page, editor));
  await attempt('concepts', checkAngleFigure);
} finally {
  await browser.close();
}

if (failures.length > 0) {
  console.error(failures.map((f) => `FAIL ${f}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(
    `ok: resize bands in ${EDITORS.join(', ')}; the angle figure's knob, hold and render`
  );
}
