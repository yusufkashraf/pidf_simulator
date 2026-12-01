import type { ReactNode } from "react";
import type { MechanismDefinition } from "../sim/mechanisms/types";
import type { Snapshot } from "../sim/engine";
import { fmt, fmtSigned } from "../sim/format";
import type { SimActions } from "../hooks/useSimulation";
import { MechanismView } from "./MechanismView";
import { NumberField, Range } from "./controls";

function measuredLabel(mode: Snapshot["mode"]): string {
  return mode === "position" ? "Measured position" : "Measured velocity";
}

export function VizPanel({
  def,
  params,
  snapshot,
  controllerHz,
}: {
  def: MechanismDefinition;
  params: Record<string, number>;
  snapshot: Snapshot;
  controllerHz: number;
}) {
  const tags = [];
  tags.push(
    <span key="mode" className="tag tag-mode">
      {snapshot.mode === "position" ? "Position" : "Velocity"}
    </span>,
  );
  if (snapshot.saturated) {
    tags.push(
      <span key="sat" className="tag tag-sat" title="Controller output is at the supply limit">
        Sat
      </span>,
    );
  }
  if (snapshot.disturbanceActive) {
    tags.push(
      <span key="load" className="tag tag-load" title="A disturbance load is applied">
        Load
      </span>,
    );
  }
  if (snapshot.atLimit) {
    tags.push(
      <span key="stop" className="tag tag-stop" title="At a travel limit">
        Stop
      </span>,
    );
  }
  if (snapshot.profileActive) {
    tags.push(
      <span key="profile" className="tag tag-profile" title="Motion profile is in progress">
        Profile
      </span>,
    );
  }

  return (
    <section className="viz-panel" aria-label={`${def.name} schematic`}>
      <div className="viz-head">
        <div className="viz-title">
          <h1>{def.name}</h1>
          <p>{def.blurb}</p>
        </div>
        <div className="viz-meta">
          <div className="tag-row">{tags}</div>
          <span className="meta-rule" aria-hidden="true" />
          <span className="meta-text">dt 1 ms</span>
          <span className="meta-text">loop {controllerHz} Hz</span>
        </div>
      </div>
      <div className="viz-stage">
        <MechanismView mechId={def.id} params={params} snapshot={snapshot} />
      </div>
    </section>
  );
}

function Readout({
  label,
  value,
  unit,
  primary = false,
  badge,
  hint,
}: {
  label: string;
  value: string;
  unit: string;
  primary?: boolean;
  badge?: ReactNode;
  hint?: string;
}) {
  return (
    <div className={`readout${primary ? " is-primary" : ""}`} title={hint}>
      <span className="readout-label">
        {label}
        {badge}
      </span>
      <span className="readout-value">
        {value}
        <span className="readout-unit">{unit}</span>
      </span>
    </div>
  );
}

export function ReadoutStrip({
  snapshot,
  running,
}: {
  snapshot: Snapshot;
  running: boolean;
}) {
  const measured =
    snapshot.mode === "position"
      ? snapshot.displayPosition
      : snapshot.displayVelocity;
  const decimals =
    snapshot.mode === "position"
      ? snapshot.positionDecimals
      : snapshot.velocityDecimals;
  const unit =
    snapshot.mode === "position" ? snapshot.positionUnit : snapshot.velocityUnit;

  return (
    <div className="readout-strip">
      <Readout
        primary
        label={
          running ? `${measuredLabel(snapshot.mode)}` : `${measuredLabel(snapshot.mode)} · paused`
        }
        value={fmt(measured, decimals)}
        unit={unit}
        hint="The simulated state used by the controller."
      />
      <Readout
        label="Target"
        value={fmt(snapshot.displayCommand, decimals)}
        unit={unit}
        badge={
          snapshot.disturbanceActive ? (
            <span className="mini-badge is-load">load</span>
          ) : undefined
        }
        hint="The final commanded target. In position mode the dashed setpoint may differ while the profile is moving."
      />
      <Readout
        label="Error"
        value={fmtSigned(snapshot.errorDisplay, decimals)}
        unit={unit}
        hint="Setpoint minus measurement, at the latest controller update."
      />
      <Readout
        label="Motor voltage"
        value={fmt(snapshot.voltage, 2)}
        unit="V"
        badge={
          snapshot.saturated ? (
            <span className="mini-badge is-sat">sat</span>
          ) : undefined
        }
        hint="Applied motor voltage. The supply voltage is the hard limit."
      />
      <Readout
        label="Motor current"
        value={fmt(snapshot.current, 1)}
        unit="A"
        hint="Current from V = R·i + Ke·ω. Negative during regenerative braking."
      />
      <TermReadout snapshot={snapshot} />
    </div>
  );
}

const TERM_ITEMS = [
  { key: "p", label: "P", color: "#2563eb" },
  { key: "i", label: "I", color: "#7c3aed" },
  { key: "d", label: "D", color: "#db2777" },
  { key: "f", label: "F", color: "#65a30d" },
] as const;

function TermReadout({ snapshot }: { snapshot: Snapshot }) {
  return (
    <div
      className="readout terms-readout"
      title="Each controller term in volts. Gravity compensation is added separately and is not part of this sum."
    >
      <span className="readout-label">Controller terms</span>
      <span className="term-bar" aria-hidden="true">
        {TERM_ITEMS.map((term) => (
          <span
            key={term.key}
            style={{
              flexGrow: Math.abs(snapshot.terms[term.key]) + 1e-6,
              background: term.color,
            }}
          />
        ))}
      </span>
      <span className="term-values">
        {TERM_ITEMS.map((term) => (
          <span key={term.key}>
            <i style={{ color: term.color }}>{term.label}</i>
            {fmt(snapshot.terms[term.key], 1)}
          </span>
        ))}
      </span>
    </div>
  );
}

export function TargetBar({
  snapshot,
  targetDisplay,
  targetBounds,
  profileDisplay,
  profileRanges,
  actions,
}: {
  snapshot: Snapshot;
  targetDisplay: number;
  targetBounds: { min: number; max: number; step: number };
  profileDisplay: { maxVel: number; maxAcc: number };
  profileRanges: {
    maxVel: { min: number; max: number; step: number };
    maxAcc: { min: number; max: number; step: number };
  };
  actions: SimActions;
}) {
  const positionMode = snapshot.mode === "position";
  const decimals = positionMode
    ? snapshot.positionDecimals
    : snapshot.velocityDecimals;
  const unit = positionMode ? snapshot.positionUnit : snapshot.velocityUnit;
  const velocityDecimals = snapshot.velocityUnit === "m/s" ? 2 : 0;

  return (
    <div className="target-bar">
      <div className="target-control">
        <div className="bar-head">
          <span className="bar-label">
            Target {positionMode ? "position" : "velocity"}
          </span>
          <span className="bar-bounds">
            {fmt(targetBounds.min, decimals)} to {fmt(targetBounds.max, decimals)}{" "}
            {unit}
          </span>
        </div>
        <div className="target-row">
          <NumberField
            value={targetDisplay}
            min={targetBounds.min}
            max={targetBounds.max}
            step={targetBounds.step}
            decimals={decimals}
            onChange={actions.setTargetDisplay}
            ariaLabel={`Target ${positionMode ? "position" : "velocity"}`}
            width={84}
          />
          <span className="bar-unit">{unit}</span>
          <Range
            value={targetDisplay}
            min={targetBounds.min}
            max={targetBounds.max}
            step={targetBounds.step}
            onChange={actions.setTargetDisplay}
            ariaLabel="Target slider"
          />
        </div>
      </div>

      <div className="bar-divider" aria-hidden="true" />

      {positionMode ? (
        <div className="profile-control">
          <span className="bar-label">Motion profile</span>
          <div className="profile-fields">
            <label className="inline-field">
              <span>Max vel</span>
              <NumberField
                value={profileDisplay.maxVel}
                min={profileRanges.maxVel.min}
                max={profileRanges.maxVel.max}
                step={profileRanges.maxVel.step}
                decimals={velocityDecimals}
                onChange={(value) => actions.setProfileLimit("maxVel", value)}
                ariaLabel="Profile maximum velocity"
                width={62}
              />
              <span className="inline-unit">{snapshot.velocityUnit}</span>
            </label>
            <label className="inline-field">
              <span>Max acc</span>
              <NumberField
                value={profileDisplay.maxAcc}
                min={profileRanges.maxAcc.min}
                max={profileRanges.maxAcc.max}
                step={profileRanges.maxAcc.step}
                decimals={velocityDecimals}
                onChange={(value) => actions.setProfileLimit("maxAcc", value)}
                ariaLabel="Profile maximum acceleration"
                width={62}
              />
              <span className="inline-unit">{snapshot.velocityUnit}/s</span>
            </label>
          </div>
        </div>
      ) : (
        <div className="step-note">
          <span className="bar-label">Step reference</span>
          <span className="step-note-text">
            Velocity commands are applied directly. There is no motion profile.
          </span>
        </div>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  unit,
  hint,
  muted = false,
}: {
  label: string;
  value: string;
  unit: string;
  hint: string;
  muted?: boolean;
}) {
  return (
    <div className={`metric${muted ? " is-muted" : ""}`} title={hint}>
      <span className="metric-label">{label}</span>
      <span className="metric-value">
        {value}
        {value !== "—" && <span className="metric-unit">{unit}</span>}
      </span>
    </div>
  );
}

export function MetricsStrip({ snapshot }: { snapshot: Snapshot }) {
  const m = snapshot.metrics;
  const positionMode = snapshot.mode === "position";
  const ssUnit = positionMode ? snapshot.positionUnit : snapshot.velocityUnit;
  const ssDecimals = positionMode
    ? snapshot.positionDecimals
    : snapshot.velocityDecimals;
  const peakSpeedDecimals = snapshot.velocityDecimals;

  return (
    <div className="metrics-strip" aria-label="Controller metrics">
      <Metric
        label="Rise time"
        value={m.riseTime === null ? "—" : fmt(m.riseTime, 2)}
        unit="s"
        hint="10% to 90% of the commanded step."
        muted={m.riseTime === null}
      />
      <Metric
        label="Overshoot"
        value={m.overshootPct === null ? "—" : fmt(m.overshootPct, 1)}
        unit="%"
        hint="Peak excursion beyond the target, as a percentage of the step."
        muted={m.overshootPct === null}
      />
      <Metric
        label="Settling"
        value={m.settlingTime === null ? "—" : fmt(m.settlingTime, 2)}
        unit="s"
        hint="Time to enter and stay inside ±2% of the step for 0.2 s. Not reported until the response is quiet."
        muted={m.settlingTime === null}
      />
      <Metric
        label="Steady-state err"
        value={
          m.steadyStateError === null
            ? "—"
            : fmtSigned(m.steadyStateError, Math.max(ssDecimals, 2))
        }
        unit={ssUnit}
        hint="Mean error over the last 0.5 s of the episode."
        muted={m.steadyStateError === null}
      />
      <Metric
        label="Peak speed"
        value={m.peakVelocity === null ? "—" : fmt(m.peakVelocity, peakSpeedDecimals)}
        unit={snapshot.velocityUnit}
        hint="Largest absolute output speed in this episode."
        muted={m.peakVelocity === null}
      />
      <Metric
        label="Peak current"
        value={m.peakCurrent === null ? "—" : fmt(m.peakCurrent, 1)}
        unit="A"
        hint="Largest absolute motor current, including braking."
        muted={m.peakCurrent === null}
      />
      <Metric
        label="RMS current"
        value={m.rmsCurrent === null ? "—" : fmt(m.rmsCurrent, 1)}
        unit="A"
        hint="Root-mean-square current over the episode — a heating proxy."
        muted={m.rmsCurrent === null}
      />
      <Metric
        label="Max |voltage|"
        value={m.maxVoltage === null ? "—" : fmt(m.maxVoltage, 2)}
        unit="V"
        hint="Largest absolute controller output. Reaching the supply means saturation."
        muted={m.maxVoltage === null}
      />
    </div>
  );
}
