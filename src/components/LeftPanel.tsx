import { memo, useState, type ReactNode } from "react";
import { MECHANISMS } from "../sim/mechanisms";
import type {
  GainKey,
  MechanismDefinition,
  MechanismId,
  MotorConfig,
} from "../sim/mechanisms/types";
import { fmt } from "../sim/format";
import {
  MOTOR_PARAMS,
  paramDisplayValue,
  paramSiValue,
  type MechUiState,
} from "../sim/uiState";
import type { SimActions } from "../hooks/useSimulation";
import {
  Button,
  Disclosure,
  Field,
  GainSlider,
  NumberField,
  ParamSlider,
  Segmented,
  Toggle,
} from "./controls";

type TabId = "physics" | "control" | "load";

const GAIN_ROWS: {
  key: GainKey;
  letter: string;
  name: string;
  hint: string;
}[] = [
  {
    key: "kp",
    letter: "P",
    name: "Proportional",
    hint: "Responds to present error. This is the primary term.",
  },
  {
    key: "ki",
    letter: "I",
    name: "Integral",
    hint: "Removes steady-state error. The integral is clamped against windup.",
  },
  {
    key: "kd",
    letter: "D",
    name: "Derivative",
    hint: "Damps motion using measured velocity (derivative on measurement).",
  },
  {
    key: "kf",
    letter: "F",
    name: "Feedforward",
    hint: "Adds Kf × reference velocity, ahead of the feedback loop.",
  },
];

function MechGlyph({ id }: { id: MechanismId }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (id) {
    case "flywheel":
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="6.4" />
          <circle cx="10" cy="10" r="1.4" />
          <path d="M10 3.6v2.2M10 14.2v2.2M3.6 10h2.2M14.2 10h2.2" />
        </svg>
      );
    case "slide":
      return (
        <svg {...common}>
          <path d="M6 3v14M13 3v14M4 6h12" />
          <rect x="7.4" y="7.6" width="4.4" height="4" rx="0.6" />
          <path d="M10 15.5v-2" />
        </svg>
      );
    case "arm":
      return (
        <svg {...common}>
          <path d="M3 16.4h14" />
          <path d="M6.4 15.2 14 5.6" />
          <circle cx="6.4" cy="15.2" r="1.3" />
          <circle cx="14" cy="5.6" r="1.8" />
        </svg>
      );
    case "turret":
      return (
        <svg {...common}>
          <circle cx="10" cy="10.4" r="5.6" />
          <path d="M10 10.4h6.8" />
          <circle cx="10" cy="10.4" r="1.2" />
          <path d="M5.2 16.2 4 18M14.8 16.2 16 18" />
        </svg>
      );
    case "intake":
      return (
        <svg {...common}>
          <circle cx="6" cy="10" r="2.6" />
          <circle cx="14" cy="10" r="2.6" />
          <path d="M6 7.4h8M6 12.6h8" />
        </svg>
      );
    case "drivetrain":
      return (
        <svg {...common}>
          <path d="M3.6 12.6V8.2h12.8v4.4" />
          <circle cx="6.8" cy="13.4" r="2" />
          <circle cx="13.2" cy="13.4" r="2" />
          <path d="M3 18h14" />
        </svg>
      );
  }
}

function Group({
  title,
  action,
  children,
  spaced = false,
}: {
  title: string;
  action?: React.ReactNode;
  children: ReactNode;
  spaced?: boolean;
}) {
  return (
    <section className={`group${spaced ? " group-spaced" : ""}`}>
      <div className="group-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export interface LeftPanelProps {
  def: MechanismDefinition;
  state: MechUiState;
  motor: MotorConfig;
  controllerHz: number;
  disturbanceDuration: number;
  disturbanceContinuous: boolean;
  actions: SimActions;
}

export const LeftPanel = memo(function LeftPanel({
  def,
  state,
  motor,
  controllerHz,
  disturbanceDuration,
  disturbanceContinuous,
  actions,
}: LeftPanelProps) {
  const [tab, setTab] = useState<TabId>("physics");
  const preset = def.presets[state.mode];
  const physical = def.params.filter((spec) => spec.group !== "drive");
  const drive = def.params.filter((spec) => spec.group === "drive");
  const liveParams = def.params.filter((spec) => spec.live);
  const select = def.select;
  const gravityPossible =
    def.id === "arm" || (def.id === "slide" && state.params.orientation > 0.5);
  const gravityActive = gravityPossible && state.gravity.enabled;

  return (
    <aside className="left-panel" aria-label="Mechanism and controller setup">
      <div className="left-top">
        <div className="group-label-row">
          <span className="eyebrow">Mechanism</span>
          <span className="count-note">{MECHANISMS.length} models</span>
        </div>
        <div className="mech-grid" role="radiogroup" aria-label="Mechanism">
          {MECHANISMS.map((definition) => (
            <button
              key={definition.id}
              type="button"
              role="radio"
              aria-checked={definition.id === def.id}
              className={`mech-tile${definition.id === def.id ? " is-active" : ""}`}
              onClick={() => actions.selectMechanism(definition.id)}
              title={definition.blurb}
            >
              <MechGlyph id={definition.id} />
              <span>{definition.short}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Setup sections">
        {(
          [
            ["physics", "Physical"],
            ["control", "Controller"],
            ["load", "Load"],
          ] as [TabId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab${tab === id ? " is-active" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="tab-body" role="tabpanel">
        {tab === "physics" && (
          <div className="tab-pane">
            <Group
              title="Physical parameters"
              action={
                <button type="button" className="link-btn" onClick={actions.resetParams}>
                  Reset
                </button>
              }
            >
              {select && (
                <div className="select-row">
                  <span className="param-label" title={select.hint}>
                    {select.label}
                  </span>
                  <Segmented
                    small
                    ariaLabel={select.label}
                    value={state.params[select.key]}
                    options={select.options.map((option) => ({
                      value: option.value,
                      label: option.label,
                      title: option.hint,
                    }))}
                    onChange={(value) => actions.setParam(select.key, value)}
                  />
                </div>
              )}
              {physical.map((spec) => (
                <ParamSlider
                  key={spec.key}
                  label={spec.label}
                  unit={spec.unit}
                  value={paramDisplayValue(spec, state.params[spec.key])}
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  decimals={spec.decimals}
                  hint={spec.hint}
                  live={spec.live}
                  onChange={(value) =>
                    actions.setParam(spec.key, paramSiValue(spec, value))
                  }
                />
              ))}
              <div className="subhead">Drive</div>
              {drive.map((spec) => (
                <ParamSlider
                  key={spec.key}
                  label={spec.label}
                  unit={spec.unit}
                  value={paramDisplayValue(spec, state.params[spec.key])}
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  decimals={spec.decimals}
                  hint={spec.hint}
                  onChange={(value) =>
                    actions.setParam(spec.key, paramSiValue(spec, value))
                  }
                />
              ))}
            </Group>

            <Disclosure
              title="Motor & supply"
              summary={
                <span className="mono-summary">
                  {fmt(motor.supplyVoltage, 1)} V · {fmt(motor.resistance, 3)} Ω ·{" "}
                  {fmt(motor.kt * 1000, 1)} mN·m/A
                </span>
              }
            >
              <div className="group-head inner">
                <h2>Brushed DC motor</h2>
                <button type="button" className="link-btn" onClick={actions.resetMotor}>
                  Reset
                </button>
              </div>
              {MOTOR_PARAMS.map((spec) => (
                <ParamSlider
                  key={spec.key}
                  label={spec.label}
                  unit={spec.unit}
                  value={paramDisplayValue(spec, motor[spec.key])}
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  decimals={spec.decimals}
                  hint={spec.hint}
                  onChange={(value) =>
                    actions.setMotorValue(spec.key, paramSiValue(spec, value))
                  }
                />
              ))}
              <p className="hint-line">
                Voltage is the saturation limit. There is no current limit or
                inductance in this model.
              </p>
            </Disclosure>

            <Disclosure title="Model assumptions">
              <p className="body-copy">
                Parameters are editable assumptions, not measured data for a
                specific motor or mechanism. The model uses lumped inertia,
                brushed-DC back-EMF, Coulomb plus viscous friction, quadratic
                aerodynamic drag, and compliant hard stops.
              </p>
              <p className="body-copy">
                Physics integrates at a fixed 1 ms step. The controller runs at{" "}
                {controllerHz} Hz on its own schedule. History is sampled every
                5 ms and kept for 120 s.
              </p>
            </Disclosure>
          </div>
        )}

        {tab === "control" && (
          <div className="tab-pane">
            <div className="mode-box">
              <div className="mode-head">
                <span className="param-label">Control mode</span>
                {def.modes.length > 1 ? (
                  <Segmented
                    small
                    ariaLabel="Control mode"
                    value={state.mode}
                    options={[
                      { value: "position", label: "Position" },
                      { value: "velocity", label: "Velocity" },
                    ]}
                    onChange={(value) => actions.setMode(value)}
                  />
                ) : (
                  <span className="mode-fixed">{state.mode}</span>
                )}
              </div>
              <p className="mode-note">
                {def.modes.length === 1
                  ? def.modes[0] === "velocity"
                    ? "Velocity control only. This axis has no bounded travel to position against."
                    : "Position control only. A velocity reference would drive this axis into its hard stops."
                  : "A motion profile shapes the reference, so the feedforward term sees a real velocity."}
              </p>
            </div>

            <Group
              title="PIDF gains"
              action={
                <button type="button" className="link-btn" onClick={actions.resetGains}>
                  Reset
                </button>
              }
            >
              {GAIN_ROWS.map((row) => (
                <GainSlider
                  key={row.key}
                  letter={row.letter}
                  name={row.name}
                  unit={preset.gainUnits[row.key]}
                  value={state.gains[state.mode][row.key]}
                  min={preset.gainRanges[row.key].min}
                  max={preset.gainRanges[row.key].max}
                  step={preset.gainRanges[row.key].step}
                  enabled={state.enabled[row.key[1] as "p" | "i" | "d" | "f"]}
                  onChange={(value) => actions.setGain(row.key, value)}
                  onToggle={() =>
                    actions.toggleTerm(row.key[1] as "p" | "i" | "d" | "f")
                  }
                  hint={row.hint}
                />
              ))}
              <div className="formula" aria-label="Controller equation">
                u = K<sub>p</sub>e + K<sub>i</sub>∫e dt + K<sub>d</sub>(−dy/dt) +
                K<sub>f</sub>r<sub>v</sub> + V<sub>g</sub>
              </div>
            </Group>

            {gravityPossible ? (
              <div className="gravity-box">
                <div className="switch-row">
                  <div>
                    <span className="row-label">Gravity compensation</span>
                    <p className="row-hint">
                      A separate holding voltage from the modelled gravity torque.
                      It is not part of K<sub>f</sub>.
                    </p>
                  </div>
                  <Toggle
                    checked={state.gravity.enabled}
                    onChange={actions.setGravityEnabled}
                    label="Gravity compensation"
                  />
                </div>
                {gravityActive && (
                  <div className="gravity-trim">
                    <Field
                      label="Compensation trim"
                      unit="×"
                      hint="1.00 applies the full modelled holding torque."
                    >
                      <NumberField
                        value={state.gravity.gain}
                        min={0}
                        max={1.5}
                        step={0.05}
                        decimals={2}
                        onChange={actions.setGravityGain}
                        ariaLabel="Gravity compensation trim"
                        width={58}
                      />
                    </Field>
                    <span className="row-hint">1.00 = full model torque</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="hint-line inset">
                {def.id === "slide"
                  ? "Horizontal axis: gravity is carried by the guide, so there is no gravity load to compensate."
                  : "This axis has no gravity load. Speed, inertia and friction dominate."}
              </p>
            )}

            <div className="note-block">
              <span className="note-title">Derivative on measurement</span>
              <p>
                D acts on measured velocity, so a target step does not produce a
                derivative kick. I is clamped to the voltage limit, and the
                controller saturates at the supply rails.
              </p>
            </div>
          </div>
        )}

        {tab === "load" && (
          <div className="tab-pane">
            <Group title="Disturbance">
              <ParamSlider
                label="Load magnitude"
                unit={def.disturbance.unit}
                value={state.disturbanceMagnitude}
                min={0}
                max={def.disturbance.maxMagnitude}
                step={def.disturbance.maxMagnitude > 50 ? 5 : 0.5}
                decimals={1}
                hint="Applied opposite the direction of motion while active."
                onChange={actions.setDisturbanceMagnitude}
              />
              <ParamSlider
                label="Pulse length"
                unit="s"
                value={disturbanceDuration}
                min={0.05}
                max={3}
                step={0.05}
                decimals={2}
                onChange={actions.setDisturbanceDuration}
              />
              <div className="switch-row">
                <div>
                  <span className="row-label">Continuous load</span>
                  <p className="row-hint">
                    Holds the load on until switched off. Applies immediately.
                  </p>
                </div>
                <Toggle
                  checked={disturbanceContinuous}
                  onChange={actions.setDisturbanceContinuous}
                  label="Continuous disturbance"
                />
              </div>
              <Button
                variant="warm"
                disabled={
                  disturbanceContinuous || state.disturbanceMagnitude <= 0
                }
                onClick={actions.injectDisturbance}
                title={
                  disturbanceContinuous
                    ? "Switch off the continuous load to inject a pulse."
                    : "Apply the load as a pulse while the simulation runs."
                }
              >
                <span className="inject-dot" aria-hidden="true" />
                Apply {fmt(state.disturbanceMagnitude, 1)} {def.disturbance.unit} pulse
              </Button>
              <p className="hint-line">
                The load opposes motion. It cannot push a stationary axis.
              </p>
            </Group>

            {liveParams.length > 0 && (
              <div className="note-block">
                <span className="note-title">Live load parameters</span>
                <p>
                  Change{" "}
                  {liveParams.map((spec) => spec.label.toLowerCase()).join(", ")} in
                  the Physical tab while the simulation runs to apply a step change
                  in the physical load.
                </p>
              </div>
            )}

            <div className="note-block">
              <span className="note-title">Reading the response</span>
              <p>
                Metrics restart when the target changes. Settling is only reported
                once the response has stayed inside ±2% of the step for 0.2 s.
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});
