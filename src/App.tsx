import { useSimulation } from "./hooks/useSimulation";
import { ChartPanel } from "./components/ChartPanel";
import { Header } from "./components/Header";
import { LeftPanel } from "./components/LeftPanel";
import {
  MetricsStrip,
  ReadoutStrip,
  TargetBar,
  VizPanel,
} from "./components/Bench";

export default function App() {
  const sim = useSimulation();
  const snapshot = sim.snapshot;

  return (
    <div className="app">
      <Header
        time={snapshot.time}
        running={sim.running}
        speed={sim.speed}
        controllerHz={sim.controllerHz}
        actions={sim.actions}
      />

      <div className="workspace">
        <LeftPanel
          def={sim.def}
          state={sim.state}
          motor={sim.motor}
          controllerHz={sim.controllerHz}
          disturbanceDuration={sim.disturbanceDuration}
          disturbanceContinuous={sim.disturbanceContinuous}
          actions={sim.actions}
        />

        <main className="bench">
          <VizPanel
            def={sim.def}
            params={sim.state.params}
            snapshot={snapshot}
            controllerHz={sim.controllerHz}
          />
          <ReadoutStrip snapshot={snapshot} running={sim.running} />
          <TargetBar
            snapshot={snapshot}
            targetDisplay={sim.targetDisplay}
            targetBounds={sim.targetBounds}
            profileDisplay={sim.profileDisplay}
            profileRanges={sim.profileRanges}
            actions={sim.actions}
          />
          <MetricsStrip snapshot={snapshot} />
        </main>
      </div>

      <ChartPanel
        engine={sim.engine}
        mechId={sim.mechId}
        snapshot={snapshot}
        running={sim.running}
        onClear={sim.actions.clearChart}
      />
    </div>
  );
}
