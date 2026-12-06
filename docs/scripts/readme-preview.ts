/**
 * Photographs the README's preview: the order-pipeline board on the docs'
 * unlinked /preview page, with "Reserve stock" held mid-drag a few pixels off
 * the free slot in its column, so the shot shows the node snapped there and
 * the guides and gap marks the snapper drew for it.
 *
 * usage: node scripts/readme-preview.ts BASE_URL OUT.png
 * (`just readme-preview` builds the docs, serves them and runs this.)
 */
import {chromium, type Locator, type Page} from 'playwright';

const [base, out] = process.argv.slice(2);
if (!base || !out) {
  throw new Error('usage: node scripts/readme-preview.ts BASE_URL OUT.png');
}

/** How far off the slot the pointer leaves the node, in screen px: within the 8 px threshold. */
const MISS = {x: 5, y: 4};

const box = async (node: Locator) => {
  const b = await node.boundingBox();
  if (!b) throw new Error('a board node is not on screen');
  return b;
};

const node = (page: Page, id: string): Locator =>
  page.locator(`.svelte-flow__node[data-id="${id}"]`);

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: {width: 1100, height: 600},
    deviceScaleFactor: 2,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(new URL('/preview', base).href, {waitUntil: 'networkidle'});
  const board = page.getByTestId('readme-preview');
  await board.locator('.svelte-flow__node').first().waitFor();

  // The free slot: the column of "Capture payment", the row of "Apply coupon".
  const column = await box(node(page, 'capture'));
  const row = await box(node(page, 'coupon'));
  const slot = {x: column.x, y: row.y};

  const reserve = node(page, 'reserve');
  const start = await box(reserve);
  const grab = {x: start.width / 2, y: start.height / 2};
  await page.mouse.move(start.x + grab.x, start.y + grab.y);
  await page.mouse.down();
  // xyflow starts a drag only after the pointer has moved, and measures from
  // there, so walk to the target and then correct by what is left over.
  const aim = {x: slot.x + MISS.x + grab.x, y: slot.y + MISS.y + grab.y};
  await page.mouse.move(aim.x, aim.y, {steps: 20});
  for (let i = 0; i < 3; i++) {
    const at = await box(reserve);
    const isSnapped =
      Math.abs(at.x - slot.x) < 0.5 && Math.abs(at.y - slot.y) < 0.5;
    if (isSnapped) break;
    aim.x -= at.x - (slot.x + MISS.x);
    aim.y -= at.y - (slot.y + MISS.y);
    await page.mouse.move(aim.x, aim.y, {steps: 4});
  }

  const snapped = await box(reserve);
  if (
    Math.abs(snapped.x - slot.x) > 0.5 ||
    Math.abs(snapped.y - slot.y) > 0.5
  ) {
    throw new Error(
      `Reserve stock did not snap into its slot: at ${snapped.x},${snapped.y}, slot ${slot.x},${slot.y}`
    );
  }
  const marks = await board.locator('.snap-guides *').count();
  if (marks === 0) throw new Error('no guides were drawn');
  if ((await board.locator('.svelte-flow__attribution').count()) === 0) {
    throw new Error('the Svelte Flow attribution is missing');
  }

  await board.screenshot({path: out});
  await page.mouse.up();
  console.log(`wrote ${out}: ${marks} guide marks`);
} finally {
  await browser.close();
}
