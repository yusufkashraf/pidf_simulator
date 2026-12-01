import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SimEngine, type Snapshot } from "../sim/engine";
import { createMechanism, getDefinition } from "../sim/mechanisms";
import type {
  ControlMode,
  GainKey,
  MechanismId,
  MotorConfig,
  TermToggles,
} from "../sim/mechanisms/types";
import { clamp } from "../sim/mechanisms/display";
import {
  buildSettings,
  createInitialMechStates,
  DEFAULT_MOTOR,
  type MechStates,
  type MechUiState,
} from "../sim/uiState";

export interface TargetBounds {
  min: number;
  max: number;
  step: number;
}

export interface SimActions {
  selectMechanism: (id: MechanismId) => void;
  setMode: (mode: ControlMode) => void;
  setParam: (key: string, si: number) => void;
  resetParams: () => void;
  setTargetDisplay: (value: number) => void;
  setProfileLimit: (key: "maxVel" | "maxAcc", display: number) => void;
  setGain: (key: GainKey, value: number) => void;
  toggleTerm: (key: keyof TermToggles) => void;
  resetGains: () => void;
  setGravityEnabled: (enabled: boolean) => void;
  setGravityGain: (value: number) => void;
  setMotorValue: (key: keyof MotorConfig, value: number) => void;
  resetMotor: () => void;
  setControllerHz: (hz: number) => void;
  setSpeed: (speed: number) => void;
  togglePlay: () => void;
  resetSimulation: () => void;
  restart: () => void;
  clearChart: () => void;
  injectDisturbance: () => void;
  setDisturbanceMagnitude: (value: number) => void;
  setDisturbanceDuration: (value: number) => void;
  setDisturbanceContinuous: (value: boolean) => void;
}

export function useSimulation() {
  const [mechId, setMechId] = useState<MechanismId>("flywheel");
  const [mechStates, setMechStates] = useState<MechStates>(createInitialMechStates);
  const [motor, setMotor] = useState<MotorConfig>({ ...DEFAULT_MOTOR });
  const [controllerHz, setControllerHz] = useState(200);
  const [speed, setSpeed] = useState(1);
  const [running, setRunning] = useState(true);
  const [disturbanceDuration, setDisturbanceDurationState] = useState(0.4);
  const [disturbanceContinuous, setDisturbanceContinuousState] = useState(false);

  const def = getDefinition(mechId);
  const state = mechStates[mechId];
  const mode = state.mode;

  const mech = useMemo(
    () => createMechanism(mechId, state.params),
    [mechId, state.params],
  );

  const settings = useMemo(
    () =>
      buildSettings({
        state,
        motor,
        controllerHz,
        disturbanceDuration,
        disturbanceContinuous,
      }),
    [state, motor, controllerHz, disturbanceDuration, disturbanceContinuous],
  );

  const engineRef = useRef<SimEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new SimEngine(mech, settings);
  }
  const engine = engineRef.current;

  const [snapshot, setSnapshot] = useState<Snapshot>(() => engine.snapshot());

  const runningRef = useRef(running);
  runningRef.current = running;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const latest = useRef({ mech, settings });
  latest.current = { mech, settings };

  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    engine.reset(latest.current.mech, latest.current.settings);
    setSnapshot(engine.snapshot());
  }, [mechId, mode, engine]);

  useEffect(() => {
    engine.setMechanism(mech);
    setSnapshot(engine.snapshot());
  }, [mech, engine]);

  useEffect(() => {
    engine.updateSettings(settings);
    setSnapshot(engine.snapshot());
  }, [settings, engine]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let lastSnapshot = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      last = now;
      if (runningRef.current) {
        engine.advance(Math.min(dt, 0.1), speedRef.current);
      }
      const period = runningRef.current ? 33 : 120;
      if (now - lastSnapshot >= period) {
        lastSnapshot = now;
        setSnapshot(engine.snapshot());
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [engine]);

  const patchState = useCallback(
    (update: (current: MechUiState) => MechUiState) => {
      setMechStates((prev) => ({
        ...prev,
        [mechId]: update(prev[mechId]),
      }));
    },
    [mechId],
  );

  const selectMechanism = useCallback((id: MechanismId) => {
    setMechId(id);
  }, []);

  const setMode = useCallback(
    (nextMode: ControlMode) => {
      patchState((current) =>
        current.mode === nextMode ? current : { ...current, mode: nextMode },
      );
    },
    [patchState],
  );

  const setParam = useCallback(
    (key: string, value: number) => {
      patchState((current) => {
        const params = { ...current.params, [key]: value };
        const candidate = createMechanism(mechId, params);
        let targets = current.targets;
        if (candidate.limits) {
          const clamped = clamp(
            targets.position,
            candidate.limits.min,
            candidate.limits.max,
          );
          if (clamped !== targets.position) {
            targets = { ...targets, position: clamped };
          }
        }
        return { ...current, params, targets };
      });
    },
    [mechId, patchState],
  );

  const resetParams = useCallback(() => {
    patchState((current) => {
      const params = { ...def.defaults };
      const candidate = createMechanism(mechId, params);
      let targets = current.targets;
      if (candidate.limits) {
        targets = {
          ...targets,
          position: clamp(targets.position, candidate.limits.min, candidate.limits.max),
        };
      }
      return { ...current, params, targets };
    });
  }, [def, mechId, patchState]);

  const setTargetDisplay = useCallback(
    (value: number) => {
      patchState((current) => {
        const si =
          current.mode === "position"
            ? mech.toSiPosition(value)
            : mech.toSiVelocity(value);
        const clamped =
          current.mode === "position" && mech.limits
            ? clamp(si, mech.limits.min, mech.limits.max)
            : si;
        return {
          ...current,
          targets: { ...current.targets, [current.mode]: clamped },
        };
      });
    },
    [mech, patchState],
  );

  const setProfileLimit = useCallback(
    (key: "maxVel" | "maxAcc", display: number) => {
      patchState((current) => ({
        ...current,
        profile: { ...current.profile, [key]: mech.toSiVelocity(display) },
      }));
    },
    [mech, patchState],
  );

  const setGain = useCallback(
    (key: GainKey, value: number) => {
      patchState((current) => ({
        ...current,
        gains: {
          ...current.gains,
          [current.mode]: { ...current.gains[current.mode], [key]: value },
        },
      }));
    },
    [patchState],
  );

  const toggleTerm = useCallback(
    (key: keyof TermToggles) => {
      patchState((current) => ({
        ...current,
        enabled: { ...current.enabled, [key]: !current.enabled[key] },
      }));
    },
    [patchState],
  );

  const resetGains = useCallback(() => {
    patchState((current) => ({
      ...current,
      gains: {
        ...current.gains,
        [current.mode]: { ...def.presets[current.mode].gains },
      },
    }));
  }, [def, patchState]);

  const setGravityEnabled = useCallback(
    (enabled: boolean) => {
      patchState((current) => ({
        ...current,
        gravity: { ...current.gravity, enabled },
      }));
    },
    [patchState],
  );

  const setGravityGain = useCallback(
    (value: number) => {
      patchState((current) => ({
        ...current,
        gravity: { ...current.gravity, gain: value },
      }));
    },
    [patchState],
  );

  const setMotorValue = useCallback((key: keyof MotorConfig, value: number) => {
    setMotor((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetMotor = useCallback(() => setMotor({ ...DEFAULT_MOTOR }), []);

  const togglePlay = useCallback(() => setRunning((prev) => !prev), []);

  const resetSimulation = useCallback(() => {
    engine.reset(latest.current.mech, latest.current.settings);
    setRunning(false);
    setSnapshot(engine.snapshot());
  }, [engine]);

  const restart = useCallback(() => {
    engine.reset(latest.current.mech, latest.current.settings);
    setRunning(true);
    setSnapshot(engine.snapshot());
  }, [engine]);

  const clearChart = useCallback(() => {
    engine.clearHistory();
    setSnapshot(engine.snapshot());
  }, [engine]);

  const injectDisturbance = useCallback(() => {
    engine.injectPulse();
    setSnapshot(engine.snapshot());
  }, [engine]);

  const setDisturbanceMagnitude = useCallback(
    (value: number) => {
      patchState((current) => ({ ...current, disturbanceMagnitude: value }));
    },
    [patchState],
  );

  const setDisturbanceDuration = useCallback((value: number) => {
    setDisturbanceDurationState(clamp(value, 0.05, 10));
  }, []);

  const setDisturbanceContinuous = useCallback((value: boolean) => {
    setDisturbanceContinuousState(value);
  }, []);

  const actions = useMemo<SimActions>(
    () => ({
      selectMechanism,
      setMode,
      setParam,
      resetParams,
      setTargetDisplay,
      setProfileLimit,
      setGain,
      toggleTerm,
      resetGains,
      setGravityEnabled,
      setGravityGain,
      setMotorValue,
      resetMotor,
      setControllerHz,
      setSpeed,
      togglePlay,
      resetSimulation,
      restart,
      clearChart,
      injectDisturbance,
      setDisturbanceMagnitude,
      setDisturbanceDuration,
      setDisturbanceContinuous,
    }),
    [
      selectMechanism,
      setMode,
      setParam,
      resetParams,
      setTargetDisplay,
      setProfileLimit,
      setGain,
      toggleTerm,
      resetGains,
      setGravityEnabled,
      setGravityGain,
      setMotorValue,
      resetMotor,
      togglePlay,
      resetSimulation,
      restart,
      clearChart,
      injectDisturbance,
      setDisturbanceMagnitude,
      setDisturbanceDuration,
      setDisturbanceContinuous,
    ],
  );

  const targetDisplay =
    mode === "position"
      ? mech.toDisplayPosition(state.targets.position)
      : mech.toDisplayVelocity(state.targets.velocity);

  const targetBounds: TargetBounds =
    mode === "position"
      ? {
          min: mech.limits
            ? mech.toDisplayPosition(mech.limits.min)
            : def.presets.position.targetRange.min,
          max: mech.limits
            ? mech.toDisplayPosition(mech.limits.max)
            : def.presets.position.targetRange.max,
          step: def.positionStep,
        }
      : def.presets.velocity.targetRange;

  const profileDisplay = {
    maxVel: mech.toDisplayVelocity(state.profile.maxVel),
    maxAcc: mech.toDisplayVelocity(state.profile.maxAcc),
  };

  const profileRanges = def.presets.position.profileRange ?? {
    maxVel: { min: 0, max: 100, step: 1 },
    maxAcc: { min: 0, max: 100, step: 1 },
  };

  return {
    mechId,
    def,
    state,
    mode,
    mech,
    motor,
    controllerHz,
    speed,
    running,
    disturbanceDuration,
    disturbanceContinuous,
    snapshot,
    engine,
    targetDisplay,
    targetBounds,
    profileDisplay,
    profileRanges,
    actions,
  };
}

export type Simulation = ReturnType<typeof useSimulation>;
