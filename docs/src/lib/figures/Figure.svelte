<!--
  One figure on the Concepts page: a small scene drawn in SVG (sharp at any
  pixel ratio), snapped by the real core. It opens already snapped, with the
  unsnapped box dashed behind, so it reads as a still picture; drag the
  accented box (or its edges, in a resize figure) to try it, or focus it and
  use the arrow keys. Each figure shows only what its section is about: the
  page passes the overlays and settings it wants, nothing else is drawn.
-->
<script lang="ts">
  import {
    guideMarks,
    type AngleOptions,
    type Box,
    type ResizeHandle,
    type SnapOptions,
    type Vec,
  } from '@appulsauce/snap-guides';

  import {untrack} from 'svelte';

  import Icon from '../components/Icon.svelte';
  import {
    FigureSnapper,
    bearing,
    degrees,
    handleAt,
    handleCursor,
    isOn,
    linesOn,
    moved,
    rotateHandle,
    snapPoints,
    split,
    stretched,
    wrapped,
    type FigureProps,
  } from './figure.ts';

  let {
    boxes,
    width = 640,
    height = 240,
    mode = 'move',
    options = {},
    lock,
    points = false,
    reach,
    settings = [],
    describe,
    handle: opening,
    only,
    release: showRelease = false,
    focus,
    label,
  }: FigureProps = $props();

  const initial = (): Record<string, unknown> => ({zoom: 1, ...options});
  let values = $state<Record<string, unknown>>(initial());

  const scene = $derived(split(boxes));
  const snapOptions = $derived.by((): SnapOptions & AngleOptions => {
    const rest = Object.entries(values).filter(([key]) => key !== 'zoom');
    return Object.fromEntries(rest) as SnapOptions & AngleOptions;
  });
  const zoom = $derived(Number(values['zoom'] ?? 1));

  const clamp = (v: number, span: number, total: number): number =>
    Math.min(Math.max(v, 0), Math.max(total - span, 0));

  // World units shown, centred on the scene's middle, narrower as it zooms.
  const view = $derived.by(() => {
    const w = width / zoom;
    const h = height / zoom;
    // At zoom 1 the scene fills the figure; zoomed in, it closes in on
    // `focus` without leaving the scene's own bounds.
    const at = focus ?? {x: width / 2, y: height / 2};
    return {
      w,
      h,
      x: zoom >= 1 ? clamp(at.x - w / 2, w, width) : (width - w) / 2,
      y: zoom >= 1 ? clamp(at.y - h / 2, h, height) : (height - h) / 2,
    };
  });

  let svgWidth = $state(untrack(() => width));
  /** Screen px per world unit: what the snapper takes as its zoom. */
  const scale = $derived(svgWidth / view.w);
  const px = (n: number): number => n / scale;

  const snapper = $derived(new FigureSnapper(snapOptions));
  let raw = $state<Box>(untrack(() => split(boxes).moving));
  let handle = $state<ResizeHandle | null>(untrack(() => opening ?? null));

  const frame = $derived(
    snapper.frame(mode, raw, scene.references, scale, handle, snapOptions)
  );

  /** The moving box as drawn: where a resize keeps it between gestures. */
  const shown = $derived(frame.box);
  const offset = $derived(
    Math.abs(shown.x - raw.x) +
      Math.abs(shown.y - raw.y) +
      Math.abs(shown.width - raw.width) +
      Math.abs(shown.height - raw.height) +
      Math.abs((shown.angle ?? 0) - (raw.angle ?? 0))
  );

  /** The references whose angle a rotate figure's box took. */
  const matched = $derived(
    frame.turn?.target.kind === 'references' ? frame.turn.target.ids : []
  );

  /** An SVG transform drawing `box` turned by its angle, about its centre. */
  const turned = (box: Box): string | undefined =>
    box.angle
      ? `rotate(${degrees(box.angle)} ${box.x + box.width / 2} ${box.y + box.height / 2})`
      : undefined;

  const marks = $derived(
    guideMarks(
      frame.result.guides.filter((g) => !only || g.axis === only),
      frame.result.gaps.filter((g) => !only || g.axis === only),
      scale
    )
  );

  // The reach band: the threshold either side of each reference line on
  // `reach`, and the release distance around the line a snap holds to.
  const threshold = $derived(snapOptions.threshold ?? 8);
  const release = $derived(snapOptions.release ?? 1.5);
  const reachLines = $derived(
    reach
      ? [
          ...new Set(
            scene.references.flatMap((b) =>
              linesOn(b, reach, snapOptions.centers !== false)
            )
          ),
        ]
      : []
  );
  const heldLines = $derived(
    reach
      ? frame.result.guides.filter((g) => g.axis === reach).map((g) => g.at)
      : []
  );

  let drag = $state<{
    readonly pointer: number;
    readonly start: Vec;
    readonly box: Box;
  } | null>(null);

  /** How far above the box a rotate figure's handle sits, in world units. */
  const HANDLE = $derived(px(18));
  let hover = $state<string>('grab');

  const isOnKnob = (p: Vec): boolean => {
    const knob = rotateHandle(shown, HANDLE);
    return Math.hypot(p.x - knob.x, p.y - knob.y) <= px(10);
  };

  // A rotate figure's snap region: an arc of the knob's path either side of
  // each angle it locks to, so the reader sees where the knob will snap.
  const angleReach = $derived(snapOptions.threshold ?? Math.PI / 90);
  const angleRelease = $derived(snapOptions.release ?? 1.5);
  const snapArcs = $derived.by(() => {
    if (mode !== 'rotate') return [];
    const step = snapOptions.step ?? Math.PI / 12;
    const steps =
      step > 0 && Number.isFinite(step)
        ? Array.from(
            {length: Math.ceil((2 * Math.PI) / step)},
            (_, k) => k * step
          )
        : [];
    const quarters = scene.references.flatMap((b) =>
      [0, 1, 2, 3].map((n) => (b.angle ?? 0) + (n * Math.PI) / 2)
    );
    const held =
      frame.turn?.target.kind === 'none' ? undefined : frame.turn?.angle;
    const centre = {
      x: shown.x + shown.width / 2,
      y: shown.y + shown.height / 2,
    };
    const d = shown.height / 2 + HANDLE;
    const on = (a: number): string =>
      `${centre.x + d * Math.sin(a)} ${centre.y - d * Math.cos(a)}`;
    // A step and a reference often offer the same angle: draw it once.
    const targets = new Map(
      [...steps, ...quarters].map((a) => [wrapped(a).toFixed(9), a])
    );
    return [...targets].map(([key, a]) => ({
      key,
      d: `M ${on(a - angleReach)} A ${d} ${d} 0 0 1 ${on(a + angleReach)}`,
      isHeld: held !== undefined && Math.abs(wrapped(held - a)) < 1e-9,
      // How far the held target reaches before it lets go.
      release: `M ${on(a - angleReach * angleRelease)} A ${d} ${d} 0 0 1 ${on(a + angleReach * angleRelease)}`,
    }));
  });

  const world = (svg: SVGSVGElement, e: PointerEvent): Vec => {
    const ctm = svg.getScreenCTM();
    if (!ctm) return {x: 0, y: 0};
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return {x: p.x, y: p.y};
  };

  const onpointerdown = (e: PointerEvent): void => {
    if (mode === 'none' && !(e.target instanceof SVGRectElement)) return;
    const svg = e.currentTarget as SVGSVGElement;
    const p = world(svg, e);
    const grip = mode === 'resize' ? handleAt(shown, p, px(10)) : null;
    // A rotate figure turns from its knob only, as an editor's does: grabbed
    // near the centre, a pixel of pointer travel would be several degrees.
    const isGrabbed = mode === 'rotate' ? isOnKnob(p) : isOn(shown, p);
    const canStart = mode === 'resize' ? grip !== null : isGrabbed;
    if (!canStart) return;
    // A gesture starts from what is drawn, as an editor's does.
    raw = shown;
    handle = grip;
    snapper.reset();
    drag = {pointer: e.pointerId, start: p, box: shown};
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onpointermove = (e: PointerEvent): void => {
    const svg = e.currentTarget as SVGSVGElement;
    const p = world(svg, e);
    if (!drag || drag.pointer !== e.pointerId) {
      const grip = mode === 'resize' ? handleAt(shown, p, px(10)) : null;
      const isIdle = mode === 'rotate' && !isOnKnob(p);
      if (grip) hover = handleCursor(grip);
      else hover = isIdle ? 'default' : 'grab';
      return;
    }
    if (mode === 'rotate') {
      // The box turns as far as the pointer has turned about its centre.
      const by = wrapped(bearing(drag.box, p) - bearing(drag.box, drag.start));
      raw = {...drag.box, angle: (drag.box.angle ?? 0) + by};
      return;
    }
    const d = {x: p.x - drag.start.x, y: p.y - drag.start.y};
    raw =
      mode === 'resize' && handle
        ? stretched(drag.box, handle, d)
        : moved(drag.box, d, lock);
  };

  const onpointerup = (e: PointerEvent): void => {
    if (drag?.pointer === e.pointerId) drag = null;
  };

  const STEPS: Readonly<Record<string, Vec>> = {
    ArrowLeft: {x: -1, y: 0},
    ArrowRight: {x: 1, y: 0},
    ArrowUp: {x: 0, y: -1},
    ArrowDown: {x: 0, y: 1},
  };

  const onkeydown = (e: KeyboardEvent): void => {
    const step = STEPS[e.key];
    if (!step || (mode !== 'move' && mode !== 'rotate')) return;
    e.preventDefault();
    const by = e.shiftKey ? 10 : 1;
    // In a rotate figure, left and right turn the box a degree at a time.
    raw =
      mode === 'rotate'
        ? {...raw, angle: (raw.angle ?? 0) + (step.x * by * Math.PI) / 180}
        : moved(raw, {x: step.x * by, y: step.y * by}, lock);
  };

  const reset = (): void => {
    values = initial();
    raw = scene.moving;
    handle = opening ?? null;
  };

  const measure = (svg: SVGSVGElement) => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) svgWidth = entry.contentRect.width;
    });
    observer.observe(svg);
    return () => observer.disconnect();
  };

  // With the points drawn, a label sits above the centre point, not on it.
  const labelAt = $derived(points ? 0.3 : 0.5);

  const num = (n: number): string =>
    Number.isSafeInteger(n) ? String(n) : n.toFixed(1);
</script>

<figure class="figure" aria-label={label}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg
    class="stage"
    viewBox="{view.x} {view.y} {view.w} {view.h}"
    role="application"
    aria-label="{label}: drag the accented box, or focus it and use the arrow keys"
    tabindex="0"
    style:cursor={drag ? 'grabbing' : hover}
    style:--figure-font="{px(12)}px"
    {@attach measure}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    {onkeydown}
  >
    {#each reachLines as at (at)}
      {const r = $derived(px(threshold))}
      {const isHeld = $derived(heldLines.includes(at))}
      {#if reach === 'x'}
        <rect
          class="reach"
          x={at - r}
          y={view.y}
          width={r * 2}
          height={view.h}
        />
      {:else}
        <rect
          class="reach"
          x={view.x}
          y={at - r}
          width={view.w}
          height={r * 2}
        />
      {/if}
      {#if showRelease && isHeld}
        {const rr = $derived(px(threshold * release))}
        {#if reach === 'x'}
          <rect
            class="release"
            x={at - rr}
            y={view.y}
            width={rr * 2}
            height={view.h}
          />
        {:else}
          <rect
            class="release"
            x={view.x}
            y={at - rr}
            width={view.w}
            height={rr * 2}
          />
        {/if}
      {/if}
    {/each}

    {#each scene.references as box (box.id)}
      <rect
        class={['box', {matched: matched.includes(box.id)}]}
        transform={turned(box)}
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        rx={px(4)}
      />
      {#if box.label}
        <text
          class="label"
          x={box.x + box.width / 2}
          y={box.y + box.height * labelAt}
        >
          {box.label}
        </text>
      {/if}
    {/each}

    {#if offset > 1e-9}
      <rect
        class="ghost"
        transform={turned(raw)}
        x={raw.x}
        y={raw.y}
        width={raw.width}
        height={raw.height}
        rx={px(4)}
        stroke-dasharray="{px(4)} {px(3)}"
      />
    {/if}
    <rect
      class="box moving"
      transform={turned(shown)}
      x={shown.x}
      y={shown.y}
      width={shown.width}
      height={shown.height}
      rx={px(4)}
    />
    {#if scene.moving.label}
      <text
        class="label"
        x={shown.x + shown.width / 2}
        y={shown.y + shown.height * labelAt}
      >
        {scene.moving.label}
      </text>
    {/if}

    {#each snapArcs as arc (arc.key)}
      <path
        class={['snap-arc', {held: arc.isHeld}]}
        d={arc.d}
        stroke-width={px(10)}
      />
      {#if arc.isHeld}
        <path class="release" d={arc.release} />
      {/if}
    {/each}
    {#if mode === 'rotate'}
      {const knob = $derived(rotateHandle(shown, HANDLE))}
      {const top = $derived(rotateHandle(shown, 0))}
      <line class="stem" x1={top.x} y1={top.y} x2={knob.x} y2={knob.y} />
      <circle class="knob" cx={knob.x} cy={knob.y} r={px(5)} />
    {/if}

    {#if points}
      {#each [...scene.references, shown] as box, i (i)}
        {#each snapPoints(box) as point, j (j)}
          {#if !point.centre || snapOptions.centers !== false}
            <circle
              class={point.centre ? 'point centre' : 'point'}
              cx={point.p.x}
              cy={point.p.y}
              r={px(3)}
            />
          {/if}
        {/each}
      {/each}
    {/if}

    <g class="guides">
      {#each marks as mark (mark.key)}
        {#if mark.kind === 'line'}
          <line
            x1={mark.from.x}
            y1={mark.from.y}
            x2={mark.to.x}
            y2={mark.to.y}
            stroke-dasharray={mark.dash?.join(' ')}
          />
        {:else}
          <path d={mark.d} />
        {/if}
      {/each}
    </g>
  </svg>

  <figcaption class="bar" data-settings={settings.length > 0}>
    <p class="readout">
      {describe
        ? describe({frame, raw, values, scale})
        : `offset ${num(shown.x - raw.x)}, ${num(shown.y - raw.y)}`}
    </p>
    {#if settings.length > 0}
      <div class="controls">
        {#each settings as setting (setting.key)}
          {#if 'choices' in setting}
            <div class="segmented" role="group" aria-label={setting.label}>
              <span class="setting">{setting.label}</span>
              {#each setting.choices as choice (choice.label)}
                <button
                  type="button"
                  class="choice"
                  data-label={choice.label}
                  aria-pressed={values[setting.key] === choice.value}
                  onclick={() => (values[setting.key] = choice.value)}
                >
                  {choice.label}
                </button>
              {/each}
            </div>
          {:else}
            <label class="range">
              <span class="setting">{setting.label}</span>
              <input
                type="range"
                min={setting.range.min}
                max={setting.range.max}
                step={setting.range.step}
                value={Number(values[setting.key])}
                oninput={(e) =>
                  (values[setting.key] = Number(e.currentTarget.value))}
              />
              <span class="value">
                {num(
                  Math.round(
                    Number(values[setting.key]) * (setting.factor ?? 1) * 10
                  ) / 10
                )}{setting.unit ?? ''}
              </span>
            </label>
          {/if}
        {/each}
      </div>
    {/if}
    <button
      type="button"
      class="icon-button"
      aria-label="Reset"
      title="Reset"
      onclick={reset}
    >
      <Icon name="reset" />
    </button>
  </figcaption>
</figure>

<style>
  .figure {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: var(--hairline);
    border-radius: var(--radius-md);
  }

  .stage {
    display: block;
    inline-size: 100%;
    block-size: auto;
    background: var(--color-raised);
    touch-action: none;
    user-select: none;
  }

  .stage:focus-visible {
    outline: var(--focus-ring);
    outline-offset: calc(var(--space-1) * -1);
  }

  .box {
    fill: var(--color-surface);
    stroke: var(--color-ink-dim);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }

  .moving {
    fill: var(--color-accent-soft);
    stroke: var(--color-accent);
  }

  .matched {
    stroke: var(--color-guide);
  }

  .stem {
    stroke: var(--color-accent);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }

  .knob {
    fill: var(--color-surface);
    stroke: var(--color-accent);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }

  .ghost {
    fill: none;
    stroke: var(--color-ink-dim);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }

  .label {
    fill: var(--color-ink-dim);
    font-family: var(--font-ui);
    font-size: var(--figure-font);
    text-anchor: middle;
    dominant-baseline: central;
    pointer-events: none;
  }

  .point {
    fill: var(--color-surface);
    stroke: var(--color-ink);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }

  .point.centre {
    fill: var(--color-ink);
  }

  .reach {
    fill: color-mix(in oklch, var(--color-accent) 10%, transparent);
  }

  .snap-arc {
    fill: none;
    stroke: color-mix(in oklch, var(--color-accent) 10%, transparent);
  }

  .snap-arc.held {
    stroke: color-mix(in oklch, var(--color-guide) 30%, transparent);
  }

  .release {
    fill: none;
    stroke: var(--color-accent);
    stroke-width: 1px;
    stroke-dasharray: 2 3;
    vector-effect: non-scaling-stroke;
  }

  .guides {
    fill: none;
    stroke: var(--color-guide);
    stroke-width: 1px;
  }

  .guides :is(line, path) {
    vector-effect: non-scaling-stroke;
  }

  /* The caption wraps inside its own column, and the controls and the
     reset button keep theirs, so a caption that grows by a word never
     pushes them to another line. A narrow figure with settings moves them
     to a row of their own at a fixed width instead, which depends on the
     figure, not on what the caption says. The caption's first line shares
     a baseline with the controls. */
  .bar {
    display: grid;
    grid-template-areas: 'readout reset';
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-2) var(--space-4);
    align-items: first baseline;
    padding: var(--space-2) var(--space-3);
    border-block-start: var(--hairline);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
  }

  .bar[data-settings='true'] {
    grid-template-areas: 'readout controls reset';
    grid-template-columns: minmax(0, 1fr) auto auto;
  }

  /* Two lines are kept for every caption, so one that wraps onto a second
     line as the figure changes does not change the bar's height. */
  .readout {
    grid-area: readout;
    min-block-size: 2lh;
    margin: 0;
    color: var(--color-ink-dim);
    font-variant-numeric: tabular-nums;
    text-wrap: pretty;
  }

  .controls {
    grid-area: controls;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    justify-content: end;
    align-items: center;
  }

  @container (inline-size < 34rem) {
    .bar[data-settings='true'] {
      grid-template-areas:
        'readout reset'
        'controls controls';
      grid-template-columns: minmax(0, 1fr) auto;
    }
  }

  .segmented,
  .range {
    display: flex;
    gap: var(--space-1);
    align-items: center;
  }

  .setting {
    color: var(--color-ink-dim);
    white-space: nowrap;
  }

  .choice {
    padding: var(--space-1) var(--space-2);
    border: var(--hairline);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-ink-dim);
    white-space: nowrap;
    cursor: pointer;
  }

  .choice[aria-pressed='true'] {
    border-color: var(--color-accent);
    color: var(--color-ink);
    font-weight: 600;
  }

  /* An invisible bold copy of the label holds the button at its bold width,
     so pressing it does not nudge its neighbours. */
  .choice::after {
    content: attr(data-label);
    display: block;
    block-size: 0;
    overflow: hidden;
    font-weight: 600;
    visibility: hidden;
  }

  .range input {
    accent-color: var(--color-accent);
  }

  /* As wide as the widest value any range here shows ("32 px", "0.75×"),
     so dragging a slider does not shift the controls beside it. */
  .value {
    min-inline-size: 5ch;
    font-variant-numeric: tabular-nums;
  }

  .icon-button {
    grid-area: reset;
    display: grid;
    inline-size: var(--icon-button);
    block-size: var(--icon-button);
    place-items: center;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-ink-dim);
    cursor: pointer;
  }

  .icon-button:hover {
    background: var(--color-accent-soft);
    color: var(--color-ink);
  }
</style>
