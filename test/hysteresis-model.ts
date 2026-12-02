/*
 * A reference model of `createSnapper`, written from the documented rules
 * rather than from snap.ts, for the property tests to compare against.
 *
 * Fresh snap: every (moving point, reference point) pair within threshold /
 * zoom on the axis is a candidate. If any candidate is already aligned
 * (offset within EPSILON / zoom), those win (snapping is idempotent);
 * otherwise candidates are taken in order of distance and cut at the first
 * jump wider than clusterBreak / zoom. Among what is left the winner is the
 * smallest offset, then the nearest, then the lowest reference x, then y,
 * then the lowest moving point index. Tolerances are EPSILON / zoom.
 *
 * Hysteresis: a held target is kept while it is still there and the kept
 * offset is within release * threshold / zoom, unless a fresh target is nearer
 * by switchAdvantage / zoom. "Still there" is either any reference point of
 * the same role on that line (`"line"`, what snap.ts does) or the same point
 * of the same reference box (`"box"`, matched by id).
 */
import { EPSILON, boxPoints, type Axis, type Box, type Role, type SnapOptions, type SnapPoint, type Vec } from "../src/core/index.js";

export type HoldBy = "line" | "box";

interface Target {
  /** Index of the moving point in `boxPoints`. */
  readonly index: number;
  /** Id of the reference box and index of its point in `boxPoints`. */
  readonly ref: string | undefined;
  readonly point: number;
  readonly role: Role;
  readonly at: number;
}

interface Candidate extends Target {
  readonly offset: number;
  readonly distance: number;
  readonly toX: number;
  readonly toY: number;
}

const DEFAULTS: Required<SnapOptions> = { threshold: 8, centers: true, roles: "any", clusterBreak: 200, release: 1.5, switchAdvantage: 2, gaps: false };

export class HysteresisModel {
  readonly #o: Required<SnapOptions>;
  readonly #holdBy: HoldBy;
  #held: Partial<Record<Axis, Target>> = {};

  constructor(options: SnapOptions, holdBy: HoldBy) {
    this.#o = { ...DEFAULTS, ...options };
    this.#holdBy = holdBy;
  }

  #axis(axis: Axis, points: readonly SnapPoint[], references: readonly Box[], zoom: number): number {
    const reach = this.#o.threshold / zoom;
    const tol = EPSILON / zoom;
    const fresh = this.#fresh(axis, points, references, reach, this.#o.clusterBreak / zoom, tol);
    const held = this.#held[axis];
    const from = held && points[held.index];
    if (held && from && this.#stillThere(axis, held, references, tol)) {
      const kept = held.at - from[axis];
      const beaten = fresh !== undefined && Math.abs(fresh.offset) + this.#o.switchAdvantage / zoom < Math.abs(kept) - tol;
      if (!beaten && Math.abs(kept) <= reach * this.#o.release + tol) return kept;
    }
    this.#held = { ...this.#held, [axis]: fresh };
    return fresh?.offset ?? 0;
  }

  #stillThere(axis: Axis, held: Target, references: readonly Box[], tol: number): boolean {
    const onLine = (p: SnapPoint | undefined): boolean => p !== undefined && p.role === held.role && Math.abs(p[axis] - held.at) <= tol;
    if (this.#holdBy === "line") return references.some((r) => boxPoints(r, this.#o.centers).some((p) => onLine(p)));
    const box = references.find((r) => r.id !== undefined && r.id === held.ref);
    return box !== undefined && onLine(boxPoints(box, this.#o.centers)[held.point]);
  }

  #fresh(axis: Axis, points: readonly SnapPoint[], references: readonly Box[], reach: number, gap: number, tol: number): Candidate | undefined {
    const sameRole = this.#o.roles === "same";
    const candidates: Candidate[] = [];
    for (const [index, from] of points.entries()) {
      for (const r of references) {
        for (const [point, to] of boxPoints(r, this.#o.centers).entries()) {
          if ((sameRole && to.role !== from.role) || Math.abs(to[axis] - from[axis]) > reach + tol) continue;
          const distance = Math.hypot(to.x - from.x, to.y - from.y);
          candidates.push({ index, ref: r.id, point, role: to.role, at: to[axis], offset: to[axis] - from[axis], distance, toX: to.x, toY: to.y });
        }
      }
    }
    const aligned = candidates.filter((c) => Math.abs(c.offset) <= tol);
    const sorted = candidates.toSorted((a, b) => a.distance - b.distance);
    const cut = sorted.findIndex((c, i) => i > 0 && c.distance - (sorted[i - 1]?.distance ?? 0) > gap);
    const cluster = cut === -1 ? sorted : sorted.slice(0, cut);
    const pool = aligned.length > 0 ? aligned : cluster;
    const ranked = pool.toSorted(
      (a, b) => Math.abs(a.offset) - Math.abs(b.offset) || a.distance - b.distance || a.toX - b.toX || a.toY - b.toY || a.index - b.index,
    );
    return ranked[0];
  }

  snap(moving: Box, references: readonly Box[], zoom: number): Vec {
    const points = boxPoints(moving, this.#o.centers);
    return { x: this.#axis("x", points, references, zoom), y: this.#axis("y", points, references, zoom) };
  }
}
