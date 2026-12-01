import { formatClock } from "../sim/format";
import type { SimActions } from "../hooks/useSimulation";
import { Segmented } from "./controls";

function PlayIcon({ paused }: { paused: boolean }) {
  return paused ? (
    <svg width="10" height="11" viewBox="0 0 10 11" aria-hidden="true">
      <path d="M1 0.7 9.2 5.5 1 10.3Z" fill="currentColor" />
    </svg>
  ) : (
    <svg width="10" height="11" viewBox="0 0 10 11" aria-hidden="true">
      <path d="M1 0.8h2.8v9.4H1zM6.2 0.8H9v9.4H6.2z" fill="currentColor" />
    </svg>
  );
}

export function Header({
  time,
  running,
  speed,
  controllerHz,
  actions,
}: {
  time: number;
  running: boolean;
  speed: number;
  controllerHz: number;
  actions: SimActions;
}) {
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 19 19" fill="none">
            <path
              d="M1.5 12.4h3.2l2-7.2 3 11 2.4-7.4 1.6 3.6h3.8"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <div className="brand-text">
          <span className="brand-name">PIDF Lab</span>
          <span className="brand-sub">Control systems workbench</span>
        </div>
      </div>

      <div className="header-spacer" />

      <div className="transport">
        <button
          type="button"
          className={`btn btn-primary transport-main${running ? " is-running" : ""}`}
          onClick={actions.togglePlay}
          title={running ? "Pause the simulation" : "Resume the simulation"}
        >
          <PlayIcon paused={!running} />
          {running ? "Pause" : "Run"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={actions.resetSimulation}
          title="Reset to initial conditions and pause"
        >
          Reset
        </button>
        <button
          type="button"
          className="btn"
          onClick={actions.restart}
          title="Reset to initial conditions and run"
        >
          Restart
        </button>
      </div>

      <div className="header-rule" aria-hidden="true" />

      <div className="clock-group">
        <span className="clock" aria-label="Simulation time">
          {formatClock(time)}
        </span>
        <span className={`state-pill${running ? " is-running" : ""}`}>
          <span className="state-dot" aria-hidden="true" />
          {running ? "Running" : "Paused"}
        </span>
      </div>

      <div className="header-rule" aria-hidden="true" />

      <label className="header-field">
        <span className="header-field-label">Loop</span>
        <select
          className="select"
          value={controllerHz}
          onChange={(event) => actions.setControllerHz(Number(event.target.value))}
          title="Controller update rate. Physics always integrates at 1 ms."
        >
          {[50, 100, 200, 500, 1000].map((hz) => (
            <option key={hz} value={hz}>
              {hz} Hz
            </option>
          ))}
        </select>
      </label>

      <div className="header-field">
        <span className="header-field-label">Speed</span>
        <Segmented
          small
          ariaLabel="Simulation speed"
          value={speed}
          options={[
            { value: 0.25, label: "0.25×" },
            { value: 0.5, label: "0.5×" },
            { value: 1, label: "1×" },
            { value: 2, label: "2×" },
            { value: 4, label: "4×" },
          ]}
          onChange={(value) => actions.setSpeed(value)}
        />
      </div>
    </header>
  );
}
