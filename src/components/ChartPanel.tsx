import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import type { ChartSlice, SimEngine, Snapshot } from "../sim/engine";
import type { MechanismId } from "../sim/mechanisms/types";
import { clamp } from "../sim/mechanisms/display";
import { fmt, fmtSigned } from "../sim/format";
import { Segmented } from "./controls";

type SeriesKey =
  | "setpoint"
  | "actual"
  | "error"
  | "command"
  | "speed"
  | "voltage"
  | "current"
  | "p"
  | "i"
  | "d"
  | "f"
  | "g";

interface SeriesMeta {
  key: SeriesKey;
  label: string;
  color: string;
  width: number;
  dash?: [number, number];
  chart: "top" | "bottom";
  title: string;
}

const SERIES: SeriesMeta[] = [
  {
    key: "setpoint",
    label: "Setpoint",
    color: "#8792a2",
    width: 1.4,
    dash: [5, 4],
    chart: "top",
    title: "Profile reference (position or velocity)",
  },
  {
    key: "actual",
    label: "Actual",
    color: "#1f5bcc",
    width: 2.2,
    chart: "top",
    title: "Measured output",
  },
  {
    key: "error",
    label: "Error",
    color: "#c2410c",
    width: 1.3,
    chart: "top",
    title: "Setpoint − measurement",
  },
  {
    key: "command",
    label: "Target",
    color: "#a7b2c2",
    width: 1.2,
    dash: [2, 4],
    chart: "top",
    title: "Final commanded target",
  },
  {
    key: "speed",
    label: "Speed",
    color: "#0891b2",
    width: 1.3,
    chart: "top",
    title: "Output speed (right axis)",
  },
  {
    key: "voltage",
    label: "Voltage",
    color: "#dc2626",
    width: 1.6,
    chart: "bottom",
    title: "Motor voltage / controller output",
  },
  {
    key: "current",
    label: "Current",
    color: "#16a34a",
    width: 1.4,
    chart: "bottom",
    title: "Motor current (right axis)",
  },
  {
    key: "p",
    label: "P",
    color: "#2563eb",
    width: 1.1,
    chart: "bottom",
    title: "Proportional contribution",
  },
  {
    key: "i",
    label: "I",
    color: "#7c3aed",
    width: 1.1,
    chart: "bottom",
    title: "Integral contribution",
  },
  {
    key: "d",
    label: "D",
    color: "#db2777",
    width: 1.1,
    chart: "bottom",
    title: "Derivative contribution",
  },
  {
    key: "f",
    label: "F",
    color: "#65a30d",
    width: 1.1,
    chart: "bottom",
    title: "Feedforward contribution",
  },
  {
    key: "g",
    label: "G",
    color: "#94a3b8",
    width: 1.1,
    chart: "bottom",
    title: "Gravity compensation voltage",
  },
];

const TOP_KEYS = SERIES.filter((s) => s.chart === "top").map((s) => s.key);
const BOTTOM_KEYS = SERIES.filter((s) => s.chart === "bottom").map((s) => s.key);

const DEFAULT_ENABLED: Record<SeriesKey, boolean> = {
  setpoint: true,
  actual: true,
  error: true,
  command: false,
  speed: false,
  voltage: true,
  current: true,
  p: false,
  i: false,
  d: false,
  f: false,
  g: false,
};

const AXIS_FONT = '11px "Segoe UI", "Segoe UI Variable", system-ui, sans-serif';
const LABEL_FONT = '10px "Segoe UI", "Segoe UI Variable", system-ui, sans-serif';
const AXIS_STROKE = "#9aa3b1";
const GRID_STROKE = "#eef1f5";
const TICK_STROKE = "#d7dce4";

interface View {
  min: number;
  max: number;
}

interface Hover {
  time: number;
  actual: number;
  target: number;
  error: number;
  voltage: number;
  current: number;
}

interface Baseline {
  mechId: MechanismId;
  mode: "position" | "velocity";
  t: number[];
  y: number[];
}

interface PlotGeom {
  left: number;
  width: number;
  top: number;
  height: number;
  topHeight: number;
}

function initialData(count: number): uPlot.AlignedData {
  const data: (number | null)[][] = [[0]];
  for (let index = 1; index < count; index++) data.push([null]);
  return data as uPlot.AlignedData;
}

function nearestIndex(times: number[], value: number): number {
  const n = times.length;
  if (n === 0) return 0;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(times[lo - 1] - value) < Math.abs(times[lo] - value)) {
    return lo - 1;
  }
  return lo;
}

function axisNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  if (abs >= 10_000) return `${(value / 1000).toFixed(0)}k`;
  if (abs >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(0);
  if (abs >= 1) return value.toFixed(1);
  if (abs === 0) return "0";
  return value.toFixed(2);
}

function padRange(_u: uPlot, min: number, max: number): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const pad = Math.max(Math.abs(min) * 0.1, 1);
    return [min - pad, max + pad];
  }
  const pad = (max - min) * 0.08;
  return [min - pad, max + pad];
}

function topSeries(enabled: Record<SeriesKey, boolean>): uPlot.Series[] {
  return [
    { label: "t" },
    ...SERIES.filter((s) => s.chart === "top").map((meta) => ({
      label: meta.label,
      stroke: meta.color,
      width: meta.width,
      dash: meta.dash,
      points: { show: false },
      spanGaps: true,
      show: enabled[meta.key],
      scale: meta.key === "speed" ? "y2" : "y",
    })),
  ];
}

function bottomSeries(enabled: Record<SeriesKey, boolean>): uPlot.Series[] {
  return [
    { label: "t" },
    ...SERIES.filter((s) => s.chart === "bottom").map((meta) => ({
      label: meta.label,
      stroke: meta.color,
      width: meta.width,
      points: { show: false },
      spanGaps: true,
      show: enabled[meta.key],
      scale: meta.key === "current" ? "cur" : "v",
    })),
  ];
}

function formatAxisValue(value: number, kind: "value" | "voltage" | "current"): string {
  if (kind === "voltage") return value.toFixed(0);
  if (kind === "current") return Math.abs(value) >= 10 ? value.toFixed(0) : value.toFixed(1);
  return axisNumber(value);
}

function makeTopOptions(
  width: number,
  height: number,
  view: () => View,
  modeLabel: string,
  speedLabel: string,
  enabled: Record<SeriesKey, boolean>,
  baseline: () => { min: number; max: number } | null,
): uPlot.Options {
  return {
    width,
    height,
    padding: [8, 4, 0, 0],
    legend: { show: false },
    cursor: {
      show: false,
      drag: { x: false, y: false, setScale: false },
    },
    scales: {
      x: { time: false, auto: false, range: () => [view().min, view().max] },
      y: {
        auto: true,
        range: (plot, min, max) => {
          const saved = baseline();
          let lo = Number.isFinite(min) ? min : Infinity;
          let hi = Number.isFinite(max) ? max : -Infinity;
          if (saved) {
            lo = Math.min(lo, saved.min);
            hi = Math.max(hi, saved.max);
          }
          if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
          return padRange(plot, lo, hi);
        },
      },
      y2: { auto: true, range: padRange },
    },
    series: topSeries(enabled),
    axes: [
      { show: false, scale: "x" },
      {
        scale: "y",
        side: 3,
        size: 50,
        gap: 6,
        font: AXIS_FONT,
        stroke: AXIS_STROKE,
        label: modeLabel,
        labelFont: LABEL_FONT,
        labelSize: 15,
        labelGap: 3,
        grid: { stroke: GRID_STROKE, width: 1 },
        ticks: { stroke: TICK_STROKE, size: 4, width: 1 },
        values: (_u, splits) => splits.map((v) => formatAxisValue(v, "value")),
      },
      {
        scale: "y2",
        side: 1,
        size: 48,
        gap: 6,
        font: AXIS_FONT,
        stroke: AXIS_STROKE,
        label: speedLabel,
        labelFont: LABEL_FONT,
        labelSize: 15,
        labelGap: 3,
        grid: { show: false },
        ticks: { stroke: TICK_STROKE, size: 4, width: 1 },
        values: (_u, splits) => splits.map((v) => formatAxisValue(v, "value")),
      },
    ],
  };
}

function makeBottomOptions(
  width: number,
  height: number,
  view: () => View,
  supplyVoltage: () => number,
  enabled: Record<SeriesKey, boolean>,
): uPlot.Options {
  return {
    width,
    height,
    padding: [8, 4, 0, 0],
    legend: { show: false },
    cursor: {
      show: false,
      drag: { x: false, y: false, setScale: false },
    },
    scales: {
      x: { time: false, auto: false, range: () => [view().min, view().max] },
      v: {
        auto: false,
        range: () => {
          const vmax = Math.max(1, supplyVoltage()) * 1.08;
          return [-vmax, vmax];
        },
      },
      cur: {
        auto: true,
        range: (_u, min, max) => {
          if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
          const lo = Math.min(0, min) * 1.15;
          const hi = Math.max(1, max) * 1.15;
          return [lo, hi];
        },
      },
    },
    series: bottomSeries(enabled),
    axes: [
      {
        scale: "x",
        side: 2,
        size: 21,
        gap: 4,
        font: AXIS_FONT,
        stroke: AXIS_STROKE,
        label: "time (s)",
        labelFont: LABEL_FONT,
        labelSize: 14,
        labelGap: 2,
        grid: { stroke: GRID_STROKE, width: 1 },
        ticks: { stroke: TICK_STROKE, size: 4, width: 1 },
        values: (_u, splits) =>
          splits.map((v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1))),
      },
      {
        scale: "v",
        side: 3,
        size: 50,
        gap: 6,
        font: AXIS_FONT,
        stroke: AXIS_STROKE,
        label: "voltage (V)",
        labelFont: LABEL_FONT,
        labelSize: 15,
        labelGap: 3,
        grid: { stroke: GRID_STROKE, width: 1 },
        ticks: { stroke: TICK_STROKE, size: 4, width: 1 },
        values: (_u, splits) => splits.map((v) => formatAxisValue(v, "voltage")),
      },
      {
        scale: "cur",
        side: 1,
        size: 48,
        gap: 6,
        font: AXIS_FONT,
        stroke: AXIS_STROKE,
        label: "current (A)",
        labelFont: LABEL_FONT,
        labelSize: 15,
        labelGap: 3,
        grid: { show: false },
        ticks: { stroke: TICK_STROKE, size: 4, width: 1 },
        values: (_u, splits) => splits.map((v) => formatAxisValue(v, "current")),
      },
    ],
  };
}

export function ChartPanel({
  engine,
  mechId,
  snapshot,
  running,
  onClear,
}: {
  engine: SimEngine;
  mechId: MechanismId;
  snapshot: Snapshot;
  running: boolean;
  onClear: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const topHostRef = useRef<HTMLDivElement | null>(null);
  const bottomHostRef = useRef<HTMLDivElement | null>(null);
  const ghostRef = useRef<HTMLCanvasElement | null>(null);
  const baselineRange = useRef<{ min: number; max: number } | null>(null);
  const topChart = useRef<uPlot | null>(null);
  const bottomChart = useRef<uPlot | null>(null);
  const dataRef = useRef<ChartSlice | null>(null);
  const viewRef = useRef<View>({ min: 0, max: 1 });
  const enabledRef = useRef(DEFAULT_ENABLED);
  const dragRef = useRef<{ startX: number; startView: View; moved: boolean } | null>(
    null,
  );

  const [enabled, setEnabled] = useState<Record<SeriesKey, boolean>>(DEFAULT_ENABLED);
  const [follow, setFollow] = useState(true);
  const [windowKey, setWindowKey] = useState("5");
  const windowSec = windowKey === "all" ? "all" : Number(windowKey);
  const [view, setView] = useState<View | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [capture, setCapture] = useState<Baseline | null>(null);
  const [geom, setGeom] = useState<PlotGeom | null>(null);
  const geomRef = useRef<PlotGeom | null>(null);
  const [epoch, setEpoch] = useState(0);
  const lastTime = useRef(0);

  enabledRef.current = enabled;

  // A reset or mechanism change rewinds simulated time; return to live follow.
  useEffect(() => {
    if (snapshot.time + 1e-9 < lastTime.current) {
      setFollow(true);
      setView(null);
      setHover(null);
    }
    lastTime.current = snapshot.time;
  }, [snapshot.time]);

  // A saved trace only compares like with like.
  useEffect(() => {
    baselineRange.current = null;
    setCapture(null);
  }, [mechId, snapshot.mode]);

  const draw = useCallback(() => {
    const top = topChart.current;
    const bottom = bottomChart.current;
    const data = dataRef.current;
    if (!top || !bottom || !data || data.t.length === 0) return;
    const topData = [
      data.t,
      data.target,
      data.actual,
      data.error,
      data.command,
      data.speed,
    ] as uPlot.AlignedData;
    const bottomData = [
      data.t,
      data.voltage,
      data.current,
      data.p,
      data.i,
      data.d,
      data.f,
      data.g,
    ] as uPlot.AlignedData;
    top.setData(topData, true);
    bottom.setData(bottomData, true);
  }, []);

  const computeView = useCallback((): View => {
    const bounds = engine.getHistoryBounds();
    if (follow) {
      if (windowSec === "all") {
        const start = Math.min(bounds.start, bounds.end);
        return { min: start, max: Math.max(bounds.end, start + 1) };
      }
      const end = Math.max(bounds.end, 1);
      return { min: Math.max(0, end - windowSec), max: end };
    }
    if (view) return view;
    return { min: 0, max: 1 };
  }, [engine, follow, windowSec, view]);

  const remeasure = useCallback(() => {
    const host = hostRef.current;
    const top = topChart.current;
    const bottom = bottomChart.current;
    if (!host || !top || !bottom) return;
    const hostRect = host.getBoundingClientRect();
    const topOver = top.over.getBoundingClientRect();
    const bottomOver = bottom.over.getBoundingClientRect();
    const next: PlotGeom = {
      left: topOver.left - hostRect.left,
      width: topOver.width,
      top: topOver.top - hostRect.top,
      height: bottomOver.bottom - topOver.top,
      topHeight: topOver.height,
    };
    // uPlot can report a zero-sized overlay until its first data draw has run.
    if (next.width < 4 || next.topHeight < 4) return;
    const current = geomRef.current;
    if (
      current &&
      Math.abs(current.left - next.left) < 0.5 &&
      Math.abs(current.width - next.width) < 0.5 &&
      Math.abs(current.top - next.top) < 0.5 &&
      Math.abs(current.height - next.height) < 0.5 &&
      Math.abs(current.topHeight - next.topHeight) < 0.5
    ) {
      return;
    }
    geomRef.current = next;
    setGeom(next);
  }, []);

  const layout = useCallback((host: HTMLElement) => {
    // clientWidth/clientHeight include the padding of .chart-plots.
    const style = getComputedStyle(host);
    const paddingX =
      parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const total = Math.max(160, host.clientHeight - 11);
    const gap = 6;
    const avail = total - gap;
    // Minimums stay small so a short or zoomed-in viewport can shrink the
    // plot instead of having its canvas clipped by the panel.
    const topH = Math.max(70, Math.round(avail * 0.62));
    const bottomH = Math.max(50, avail - topH);
    return {
      width: Math.max(180, host.clientWidth - paddingX),
      topH,
      bottomH,
    };
  }, []);

  // Build both panes when the units or control mode change.
  useEffect(() => {
    const host = hostRef.current;
    const topEl = topHostRef.current;
    const bottomEl = bottomHostRef.current;
    if (!host || !topEl || !bottomEl) return;

    const { width, topH, bottomH } = layout(host);
    const modeLabel =
      snapshot.mode === "position"
        ? `position (${snapshot.positionUnit})`
        : `velocity (${snapshot.velocityUnit})`;
    const speedLabel = `speed (${snapshot.velocityUnit})`;

    const top = new uPlot(
      makeTopOptions(
        width,
        topH,
        () => viewRef.current,
        modeLabel,
        speedLabel,
        enabledRef.current,
        () => baselineRange.current,
      ),
      initialData(TOP_KEYS.length + 1),
      topEl,
    );
    const bottom = new uPlot(
      makeBottomOptions(
        width,
        bottomH,
        () => viewRef.current,
        () => engine.settings.motor.supplyVoltage,
        enabledRef.current,
      ),
      initialData(BOTTOM_KEYS.length + 1),
      bottomEl,
    );
    topChart.current = top;
    bottomChart.current = bottom;
    geomRef.current = null;

    // Browser zoom (and window resizes while the tab was not painting) can
    // leave the plots at their old width, so listen to both the container and
    // the window and re-apply the size idempotently.
    const applySize = () => {
      const next = layout(host);
      top.setSize({ width: next.width, height: next.topH });
      bottom.setSize({ width: next.width, height: next.bottomH });
      remeasure();
      draw();
    };

    const ro = new ResizeObserver(applySize);
    ro.observe(host);
    window.addEventListener("resize", applySize);
    remeasure();
    setEpoch((value) => value + 1);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", applySize);
      top.destroy();
      bottom.destroy();
      topChart.current = null;
      bottomChart.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.mode, snapshot.positionUnit, snapshot.velocityUnit, engine, draw, remeasure, layout]);

  // Refresh the slice and the explicit x window.
  useEffect(() => {
    const top = topChart.current;
    const bottom = bottomChart.current;
    if (!top || !bottom) return;
    const next = computeView();
    const safe: View =
      next.max - next.min > 0.05
        ? next
        : { min: next.min, max: next.min + 0.05 };
    viewRef.current = safe;
    const margin = (safe.max - safe.min) * 0.12;
    dataRef.current = engine.getSlice(
      Math.max(0, safe.min - margin),
      safe.max + margin,
    );
    draw();
    top.setScale("x", safe);
    bottom.setScale("x", safe);
    // The first draw is what gives uPlot's overlay its final size.
    remeasure();
  }, [snapshot.version, snapshot.time, computeView, engine, draw, epoch, remeasure]);

  // Apply series visibility.
  useEffect(() => {
    const top = topChart.current;
    const bottom = bottomChart.current;
    if (!top || !bottom) return;
    TOP_KEYS.forEach((key, index) => {
      top.setSeries(index + 1, { show: enabled[key] });
    });
    BOTTOM_KEYS.forEach((key, index) => {
      bottom.setSeries(index + 1, { show: enabled[key] });
    });
  }, [enabled, epoch]);

  // Paint the captured baseline onto an overlay that shares the live axes.
  useEffect(() => {
    const canvas = ghostRef.current;
    const top = topChart.current;
    if (!canvas || !top || !geom) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(geom.width));
    const height = Math.max(1, Math.round(geom.topHeight));
    if (
      canvas.width !== Math.round(width * dpr) ||
      canvas.height !== Math.round(height * dpr)
    ) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!capture || capture.mechId !== mechId || capture.mode !== snapshot.mode) {
      return;
    }
    const start = snapshot.episodeStart;
    ctx.strokeStyle = "rgba(103, 82, 168, 0.62)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    let open = false;
    for (let index = 0; index < capture.t.length; index++) {
      const x = top.valToPos(start + capture.t[index], "x");
      const y = top.valToPos(capture.y[index], "y");
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < -4 ||
        x > width + 4 ||
        y < -4 ||
        y > height + 4
      ) {
        open = false;
        continue;
      }
      if (!open) {
        ctx.moveTo(x, y);
        open = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }, [capture, geom, snapshot.version, snapshot.episodeStart, snapshot.mode, mechId]);

  // Wheel zoom, attached natively so it can be non-passive.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (event: WheelEvent) => {
      const top = topChart.current;
      if (!top) return;
      const over = top.over.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      if (
        event.clientX < over.left ||
        event.clientX > over.right ||
        event.clientY < hostRect.top ||
        event.clientY > hostRect.bottom
      ) {
        return;
      }
      event.preventDefault();
      const time = top.posToVal(event.clientX - over.left, "x");
      const current = viewRef.current;
      const span = Math.max(current.max - current.min, 0.05);
      const factor = event.deltaY < 0 ? 0.8 : 1.25;
      const nextSpan = clamp(span * factor, 0.25, 120);
      const frac = clamp((time - current.min) / span, 0, 1);
      let min = time - frac * nextSpan;
      let max = min + nextSpan;
      if (min < 0) {
        max -= min;
        min = 0;
      }
      setHover(null);
      setFollow(false);
      setView({ min, max });
    };
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => host.removeEventListener("wheel", onWheel);
  }, []);

  const pointAt = (clientX: number) => {
    const top = topChart.current;
    const data = dataRef.current;
    if (!top || !data || data.t.length === 0) return null;
    const rect = top.over.getBoundingClientRect();
    const time = top.posToVal(clientX - rect.left, "x");
    const idx = nearestIndex(data.t, time);
    return {
      time: data.t[idx],
      actual: data.actual[idx],
      target: data.target[idx],
      error: data.error[idx],
      voltage: data.voltage[idx],
      current: data.current[idx],
    } satisfies Hover;
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const host = hostRef.current;
    const top = topChart.current;
    const bottom = bottomChart.current;
    if (!host || !top || !bottom) return;
    const topRect = top.over.getBoundingClientRect();
    const bottomRect = bottom.over.getBoundingClientRect();

    if (dragRef.current) {
      const dx = event.clientX - dragRef.current.startX;
      if (Math.abs(dx) > 3) dragRef.current.moved = true;
      if (!dragRef.current.moved) return;
      const span = dragRef.current.startView.max - dragRef.current.startView.min;
      const shift = (dx / Math.max(topRect.width, 1)) * span;
      const bounds = engine.getHistoryBounds();
      let min = dragRef.current.startView.min - shift;
      let max = dragRef.current.startView.max - shift;
      if (min < 0) {
        max -= min;
        min = 0;
      }
      if (bounds.end > 0 && max > bounds.end) {
        min -= max - bounds.end;
        max = bounds.end;
      }
      if (min < 0) min = 0;
      setFollow(false);
      setView({ min, max });
      setHover(null);
      return;
    }

    if (
      event.clientX < topRect.left ||
      event.clientX > topRect.right ||
      event.clientY < topRect.top ||
      event.clientY > bottomRect.bottom
    ) {
      setHover(null);
      return;
    }
    const point = pointAt(event.clientX);
    if (point) {
      setHover((previous) =>
        previous && previous.time === point.time ? previous : point,
      );
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const top = topChart.current;
    if (!top) return;
    const rect = top.over.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right) return;
    dragRef.current = {
      startX: event.clientX,
      startView: { ...viewRef.current },
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const zoomBy = (factor: number) => {
    const current = viewRef.current;
    const centre = (current.min + current.max) / 2;
    const span = clamp((current.max - current.min) * factor, 0.25, 120);
    let min = centre - span / 2;
    let max = centre + span / 2;
    if (min < 0) {
      max -= min;
      min = 0;
    }
    setFollow(false);
    setView({ min, max });
  };

  const chooseWindow = (value: string) => {
    setWindowKey(value);
    setFollow(true);
    setView(null);
  };

  const captureBaseline = () => {
    const start = snapshot.episodeStart;
    if (snapshot.time - start < 0.05) return;
    const slice = engine.getSlice(start, snapshot.time);
    if (slice.t.length < 2) return;
    let lo = Infinity;
    let hi = -Infinity;
    for (const value of slice.actual) {
      if (value < lo) lo = value;
      if (value > hi) hi = value;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return;
    baselineRange.current = { min: lo, max: hi };
    setCapture({
      mechId,
      mode: snapshot.mode,
      t: slice.t.map((time) => time - start),
      y: slice.actual.slice(),
    });
    draw();
  };

  const clearBaseline = () => {
    baselineRange.current = null;
    setCapture(null);
    draw();
  };

  const clear = () => {
    onClear();
    setFollow(true);
    setView(null);
    setHover(null);
  };

  const toggleSeries = (key: SeriesKey) => {
    setEnabled((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  const modeUnit =
    snapshot.mode === "position" ? snapshot.positionUnit : snapshot.velocityUnit;
  const decimals =
    snapshot.mode === "position"
      ? snapshot.positionDecimals
      : snapshot.velocityDecimals;
  const viewNow = viewRef.current;
  const hoverX =
    hover && geom && viewNow.max > viewNow.min
      ? geom.left +
        clamp((hover.time - viewNow.min) / (viewNow.max - viewNow.min), 0, 1) *
          geom.width
      : null;
  const hoverVisible =
    hover !== null &&
    hover.time >= viewNow.min &&
    hover.time <= viewNow.max;

  return (
    <section className="chart-panel" aria-label="Response chart">
      <div className="chart-head">
        <div className="chart-title">
          <span className="chart-name">Response</span>
          <span className="chart-sub">
            {running ? "live simulation data" : "paused · history held"}
          </span>
        </div>
        <div className="chart-readout" aria-live="off">
          {hover ? (
            <>
              <span className="readout-time">{fmt(hover.time, 2)} s</span>
              <span>
                {fmt(hover.actual, decimals)} {modeUnit}
              </span>
              <span className="readout-muted">tgt {fmt(hover.target, decimals)}</span>
              <span className="readout-muted">
                err {fmtSigned(hover.error, decimals)}
              </span>
              <span>{fmt(hover.voltage, 2)} V</span>
              <span>{fmt(hover.current, 1)} A</span>
            </>
          ) : (
            <span className="chart-hint">
              Hover to inspect · scroll to zoom · drag to pan
            </span>
          )}
        </div>
        {capture && capture.mechId === mechId && capture.mode === snapshot.mode && (
          <button
            type="button"
            className="baseline-tag"
            onClick={clearBaseline}
            title="Remove the captured baseline"
          >
            <span className="baseline-mark" aria-hidden="true" />
            baseline
            <span className="baseline-x" aria-hidden="true">
              ×
            </span>
          </button>
        )}

        <div className="chart-tools">
          <button
            type="button"
            className="icon-btn"
            onClick={captureBaseline}
            disabled={snapshot.time - snapshot.episodeStart < 0.05}
            title="Capture the current response as a baseline to compare against after retuning"
            aria-label="Capture response baseline"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M1.8 9.8h2.1l1.4-4.4 2.1 7 1.4-4.4 1.1 2.2h2.3"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <Segmented
            small
            ariaLabel="Time window"
            value={windowKey}
            options={[
              { value: "2", label: "2s" },
              { value: "5", label: "5s" },
              { value: "10", label: "10s" },
              { value: "20", label: "20s" },
              { value: "60", label: "60s" },
              { value: "all", label: "All" },
            ]}
            onChange={chooseWindow}
          />
          <button
            type="button"
            className={`icon-btn${follow ? " is-active" : ""}`}
            onClick={() => {
              if (follow) {
                setFollow(false);
                setView({ ...viewRef.current });
              } else {
                setFollow(true);
                setView(null);
              }
            }}
            title={follow ? "Following live data — click to freeze" : "Resume following live data"}
            aria-label="Follow live data"
            aria-pressed={follow}
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2 11V7M7 11V3M12 11V5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <button type="button" className="icon-btn" onClick={() => zoomBy(1.5)} title="Zoom out" aria-label="Zoom out">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 6h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <button type="button" className="icon-btn" onClick={() => zoomBy(0.7)} title="Zoom in" aria-label="Zoom in">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 6h7M6 2.5v7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setFollow(true);
              setView(null);
            }}
            title="Reset the view"
            aria-label="Reset view"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2.5 5V2.5H5M9 2.5h2.5V5M11.5 9v2.5H9M5 11.5H2.5V9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button type="button" className="icon-btn is-text" onClick={clear} title="Clear the plotted history">
            Clear
          </button>
        </div>
      </div>

      <div className="chart-chips" role="group" aria-label="Chart series">
        {SERIES.filter((meta) => meta.chart === "top").map((meta) => (
          <SeriesChip
            key={meta.key}
            meta={meta}
            on={enabled[meta.key]}
            onToggle={() => toggleSeries(meta.key)}
          />
        ))}
        <span className="chip-divider" aria-hidden="true" />
        {SERIES.filter((meta) => meta.chart === "bottom").map((meta) => (
          <SeriesChip
            key={meta.key}
            meta={meta}
            on={enabled[meta.key]}
            onToggle={() => toggleSeries(meta.key)}
          />
        ))}
      </div>

      <div
        className="chart-plots"
        ref={hostRef}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          dragRef.current = null;
          setHover(null);
        }}
        onDoubleClick={() => {
          setFollow(true);
          setView(null);
        }}
      >
        <div className="plot-host plot-top" ref={topHostRef} />
        <div className="plot-host plot-bottom" ref={bottomHostRef} />
        {geom && (
          <canvas
            ref={ghostRef}
            className="ghost-canvas"
            style={{
              left: geom.left,
              top: geom.top,
              width: geom.width,
              height: geom.topHeight,
            }}
            aria-hidden="true"
          />
        )}
        {geom && hoverX !== null && hoverVisible && (
          <div
            className="crosshair"
            style={{
              left: hoverX,
              top: geom.top,
              height: geom.height,
            }}
          >
            <span className="crosshair-dot" />
          </div>
        )}
      </div>
    </section>
  );
}

function SeriesChip({
  meta,
  on,
  onToggle,
}: {
  meta: SeriesMeta;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`chip${on ? " is-on" : ""}`}
      onClick={onToggle}
      aria-pressed={on}
      title={`${meta.title}. Click to ${on ? "hide" : "show"}.`}
    >
      <span
        className={`chip-mark${meta.dash ? " is-dash" : ""}`}
        style={{ color: meta.color, background: meta.dash ? undefined : meta.color }}
        aria-hidden="true"
      />
      {meta.label}
    </button>
  );
}

