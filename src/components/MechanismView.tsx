import type { ReactNode } from "react";
import type { MechanismId } from "../sim/mechanisms/types";
import type { Snapshot } from "../sim/engine";
import { clamp } from "../sim/mechanisms/display";
import { fmt, fmtGain } from "../sim/format";

const C = {
  ink: "#2a3444",
  sub: "#5c6778",
  mute: "#8c96a5",
  line: "#c9d0da",
  faint: "#e4e8ee",
  panel: "#f7f8fb",
  accent: "#1f5bcc",
  accentSoft: "#eaf1ff",
  warn: "#b45309",
  warnSoft: "#fdf3e7",
  danger: "#b91c1c",
};

type Tone = "accent" | "warn" | "mute" | "ink" | "danger";

function Arrow({
  x1,
  y1,
  x2,
  y2,
  tone = "accent",
  width = 1.7,
  dash,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone?: Tone;
  width?: number;
  dash?: string;
}) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={C[tone]}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dash}
      markerEnd={`url(#arrow-${tone})`}
    />
  );
}

function HatchedGround({
  x1,
  x2,
  y,
}: {
  x1: number;
  x2: number;
  y: number;
}) {
  const marks: number[] = [];
  for (let x = x1 + 8; x < x2; x += 16) marks.push(x);
  return (
    <g>
      <line x1={x1} y1={y} x2={x2} y2={y} stroke={C.line} strokeWidth={2} />
      {marks.map((x) => (
        <line
          key={x}
          x1={x}
          y1={y}
          x2={x - 8}
          y2={y + 9}
          stroke={C.line}
          strokeWidth={1.2}
        />
      ))}
    </g>
  );
}

function Marker({ id, fill }: { id: string; fill: string }) {
  return (
    <marker
      id={id}
      viewBox="0 0 10 10"
      refX="8.5"
      refY="5"
      markerWidth="6"
      markerHeight="6"
      orient="auto-start-reverse"
    >
      <path d="M 0 0 L 10 5 L 0 10 z" fill={fill} />
    </marker>
  );
}

function Frame({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <svg
      viewBox="0 0 720 440"
      className="mechanism-svg"
      role="img"
      aria-label={`${label} schematic drawn from the simulated state`}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <Marker id="arrow-accent" fill={C.accent} />
        <Marker id="arrow-warn" fill={C.warn} />
        <Marker id="arrow-mute" fill={C.mute} />
        <Marker id="arrow-ink" fill={C.ink} />
        <Marker id="arrow-danger" fill={C.danger} />
      </defs>
      {children}
    </svg>
  );
}

function Flywheel({
  snapshot,
  params,
}: {
  snapshot: Snapshot;
  params: Record<string, number>;
}) {
  const cx = 492;
  const cy = 216;
  const r = 122;
  const angle = ((snapshot.displayPosition * 180) / Math.PI) % 360;
  const spokes = [0, 60, 120, 180, 240, 300].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return {
      x1: cx + Math.cos(rad) * 18,
      y1: cy + Math.sin(rad) * 18,
      x2: cx + Math.cos(rad) * 100,
      y2: cy + Math.sin(rad) * 100,
    };
  });

  return (
    <Frame label="Flywheel">
      <HatchedGround x1={60} x2={610} y={374} />
      {/* base / mount */}
      <rect x={236} y={250} width={26} height={124} fill={C.panel} stroke={C.line} />
      <rect x={88} y={272} width={160} height={102} fill={C.panel} stroke={C.line} />
      <line x1={236} y1={258} x2={366} y2={258} stroke={C.line} />

      {/* motor */}
      <rect
        x={92}
        y={166}
        width={92}
        height={72}
        rx={5}
        fill="#ffffff"
        stroke={C.sub}
        strokeWidth={1.5}
      />
      <path
        d="M184 166h18a36 36 0 0 1 0 72h-18z"
        fill="#f1f4f8"
        stroke={C.sub}
        strokeWidth={1.5}
      />
      <text x={138} y={207} textAnchor="middle" className="sv-value">
        M
      </text>
      <line x1={238} y1={202} x2={268} y2={202} stroke={C.ink} strokeWidth={4} />

      {/* gearbox */}
      <rect
        x={268}
        y={180}
        width={62}
        height={44}
        rx={3}
        fill="#ffffff"
        stroke={C.sub}
        strokeWidth={1.5}
      />
      <circle cx={299} cy={202} r={11} fill="none" stroke={C.sub} strokeWidth={1.4} />
      <path
        d="M299 187v6M299 211v6M284 202h6M308 202h6"
        stroke={C.sub}
        strokeWidth={1.2}
      />
      <line x1={330} y1={202} x2={370} y2={202} stroke={C.ink} strokeWidth={4} />

      {/* wheel */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#fbfcfe"
        stroke={C.ink}
        strokeWidth={3}
      />
      <circle cx={cx} cy={cy} r={r - 9} fill="none" stroke={C.faint} strokeWidth={1.5} />
      <g transform={`rotate(${angle} ${cx} ${cy})`}>
        {spokes.map((line, index) => (
          <line
            key={index}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke={index % 2 === 0 ? C.sub : C.line}
            strokeWidth={index % 2 === 0 ? 4 : 2}
            strokeLinecap="round"
          />
        ))}
        <circle cx={cx} cy={cy} r={72} fill="none" stroke={C.faint} strokeWidth={1.2} />
        <line
          x1={cx}
          y1={cy - 104}
          x2={cx}
          y2={cy - 84}
          stroke={C.accent}
          strokeWidth={5}
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy - 112} r={3.2} fill={C.accent} />
      </g>
      <circle cx={cx} cy={cy} r={16} fill="#ffffff" stroke={C.ink} strokeWidth={2} />
      <circle cx={cx} cy={cy} r={4} fill={C.ink} />

      {/* labels */}
      <text x={62} y={50} className="sv-note">
        flywheel shooter
      </text>
      <text x={62} y={72} className="sv-small">
        r {fmt(params.wheelRadius * 1000, 0)} mm · m {fmt(params.wheelMass, 2)} kg
      </text>
      <text x={62} y={90} className="sv-small">
        J {fmtGain(snapshot.mechanismInertia * 1000)} × 10⁻³ kg·m²
      </text>
      <text x={62} y={108} className="sv-small">
        G {fmt(params.gearRatio, 1)}:1 · η {fmt(params.efficiency * 100, 0)}%
      </text>

      <text x={112} y={156} className="sv-small">
        motor
      </text>
      <text x={268} y={172} className="sv-small">
        gearbox
      </text>
      <text x={330} y={240} className="sv-small">
        bearing + aero drag
      </text>
      <text x={84} y={300} className="sv-note">
        output speed
      </text>
      <text x={84} y={324} className="sv-value">
        {fmt(snapshot.displayVelocity, 0)} RPM
      </text>
    </Frame>
  );
}

function Slide({
  snapshot,
  params,
}: {
  snapshot: Snapshot;
  params: Record<string, number>;
}) {
  const vertical = params.orientation > 0.5;
  const travelMm = params.travel * 1000;
  const xMm = clamp(snapshot.displayPosition, -50, travelMm + 50);
  const frac = clamp(xMm / Math.max(travelMm, 1), 0, 1);
  const velocity = snapshot.displayVelocity;
  const motionEps =
    snapshot.velocityUnit === "m/s" ? 0.03 : snapshot.velocityUnit === "RPM" ? 4 : 2;
  const moving = Math.abs(velocity) > motionEps;
  const verticalDir = velocity > 0 ? -1 : 1;
  const horizontalDir = velocity >= 0 ? 1 : -1;
  const spoolAngle = ((xMm / 1000 / Math.max(params.spoolRadius, 0.001)) * 180) / Math.PI;
  const mass = params.carriageMass + params.addedMass;
  const gravity = vertical ? mass * 9.81 : 0;

  if (vertical) {
    const yTop = 170;
    const yBottom = 352;
    const y = yBottom - frac * (yBottom - yTop);
    const spoolX = 466;
    const spoolY = 118;
    const ticks = [0, 1, 2, 3, 4, 5, 6];
    return (
      <Frame label="Vertical linear slide">
        <HatchedGround x1={382} x2={556} y={404} />
        <rect x={398} y={394} width={140} height={10} fill={C.panel} stroke={C.line} />
        <rect x={428} y={84} width={112} height={12} rx={2} fill={C.panel} stroke={C.line} />
        <line x1={432} y1={96} x2={432} y2={392} stroke={C.line} strokeWidth={7} />
        <line x1={500} y1={96} x2={500} y2={392} stroke={C.line} strokeWidth={7} />
        <line x1={436} y1={96} x2={436} y2={392} stroke={C.faint} strokeWidth={1.5} />
        <line x1={496} y1={96} x2={496} y2={392} stroke={C.faint} strokeWidth={1.5} />


        {/* spool + drive */}
        <circle cx={spoolX} cy={spoolY} r={27} fill="#ffffff" stroke={C.sub} strokeWidth={1.8} />
        <g transform={`rotate(${spoolAngle} ${spoolX} ${spoolY})`}>
          <line x1={spoolX - 20} y1={spoolY} x2={spoolX + 20} y2={spoolY} stroke={C.sub} strokeWidth={2.4} />
          <line x1={spoolX} y1={spoolY - 20} x2={spoolX} y2={spoolY + 20} stroke={C.sub} strokeWidth={2.4} />
          <circle cx={spoolX} cy={spoolY - 18} r={2.4} fill={C.accent} />
        </g>
        <circle cx={spoolX} cy={spoolY} r={4} fill={C.ink} />
        <rect x={332} y={94} width={76} height={48} rx={4} fill="#ffffff" stroke={C.sub} strokeWidth={1.4} />
        <line x1={408} y1={118} x2={439} y2={118} stroke={C.ink} strokeWidth={3.5} />
        <text x={370} y={122} textAnchor="middle" className="sv-value">
          M
        </text>

        {/* cable + carriage */}
        <line x1={spoolX} y1={spoolY + 27} x2={spoolX} y2={y - 26} stroke={C.ink} strokeWidth={1.6} />
        <rect x={410} y={y - 26} width={112} height={52} rx={4} fill={C.accentSoft} stroke={C.accent} strokeWidth={1.8} />
        <rect x={426} y={y - 42} width={80} height={14} rx={2} fill="#e3e9f1" stroke={C.line} />
        <line x1={420} y1={y} x2={512} y2={y} stroke={C.accent} strokeWidth={1} strokeDasharray="3 4" />
        <circle cx={424} cy={y - 18} r={4} fill="#ffffff" stroke={C.sub} />
        <circle cx={508} cy={y - 18} r={4} fill="#ffffff" stroke={C.sub} />
        <circle cx={424} cy={y + 18} r={4} fill="#ffffff" stroke={C.sub} />
        <circle cx={508} cy={y + 18} r={4} fill="#ffffff" stroke={C.sub} />

        {/* gravity */}
        {vertical && (
          <>
            <Arrow x1={466} y1={y + 28} x2={466} y2={y + 66} tone="warn" />
            <text x={476} y={y + 58} className="sv-small">
              mg = {fmt(gravity, 0)} N
            </text>
          </>
        )}

        {/* motion */}
        {moving && (
          <>
            <Arrow x1={548} y1={y + 20} x2={548} y2={y + 20 + verticalDir * 40} tone="accent" />
            <text x={558} y={y + 8} className="sv-small">
              {fmt(Math.abs(velocity), 0)} mm/s
            </text>
          </>
        )}

        {/* travel scale */}
        {ticks.map((k) => {
          const ty = yBottom - (k / 6) * (yBottom - yTop);
          return (
            <g key={k}>
              <line x1={398} y1={ty} x2={408} y2={ty} stroke={C.mute} strokeWidth={1.2} />
              {k % 3 === 0 && (
                <text x={392} y={ty + 3.5} textAnchor="end" className="sv-small">
                  {fmt((k / 6) * travelMm, 0)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={412} y1={yTop} x2={514} y2={yTop} stroke={C.danger} strokeWidth={1} strokeDasharray="3 4" opacity={0.5} />
        <line x1={412} y1={yBottom} x2={514} y2={yBottom} stroke={C.danger} strokeWidth={1} strokeDasharray="3 4" opacity={0.5} />

        <text x={62} y={124} className="sv-note">
          vertical axis
        </text>
        <text x={62} y={146} className="sv-small">
          spool r {fmt(params.spoolRadius * 1000, 0)} mm
        </text>
        <text x={62} y={164} className="sv-small">
          G {fmt(params.gearRatio, 1)}:1 · η {fmt(params.efficiency * 100, 0)}%
        </text>
        <text x={62} y={182} className="sv-small">
          carriage {fmt(mass, 2)} kg
        </text>
        <text x={62} y={214} className="sv-note">
          travel
        </text>
        <text x={62} y={238} className="sv-value">
          {fmt(travelMm, 0)} mm
        </text>
        <text x={62} y={278} className="sv-note">
          limit stops
        </text>
        <text x={62} y={296} className="sv-small">
          0 / {fmt(travelMm, 0)} mm
        </text>
        <text x={574} y={286} className="sv-small">
          guide friction
        </text>
        <text x={574} y={302} className="sv-small">
          {fmt(params.frictionForce, 1)} N
        </text>
      </Frame>
    );
  }

  const xLeft = 196;
  const xRight = 596;
  const x = xLeft + frac * (xRight - xLeft);
  const spoolX = 112;
  const spoolY = 300;
  return (
    <Frame label="Horizontal linear slide">
      <HatchedGround x1={60} x2={640} y={396} />
      <rect x={86} y={384} width={534} height={10} fill={C.panel} stroke={C.line} />
      <rect x={150} y={276} width={470} height={9} fill={C.panel} stroke={C.line} />
      <line x1={150} y1={292} x2={620} y2={292} stroke={C.line} strokeWidth={6} />
      <line x1={150} y1={318} x2={620} y2={318} stroke={C.line} strokeWidth={6} />

      <circle cx={spoolX} cy={spoolY} r={24} fill="#ffffff" stroke={C.sub} strokeWidth={1.8} />
      <g transform={`rotate(${spoolAngle} ${spoolX} ${spoolY})`}>
        <line x1={spoolX - 18} y1={spoolY} x2={spoolX + 18} y2={spoolY} stroke={C.sub} strokeWidth={2.2} />
        <line x1={spoolX} y1={spoolY - 18} x2={spoolX} y2={spoolY + 18} stroke={C.sub} strokeWidth={2.2} />
      </g>
      <rect x={58} y={342} width={78} height={42} rx={4} fill="#ffffff" stroke={C.sub} strokeWidth={1.4} />
      <line x1={97} y1={342} x2={97} y2={325} stroke={C.ink} strokeWidth={3} />
      <text x={88} y={367} textAnchor="middle" className="sv-value">
        M
      </text>
      <line x1={spoolX + 24} y1={spoolY} x2={x - 34} y2={spoolY} stroke={C.ink} strokeWidth={1.5} />

      <rect x={x - 34} y={spoolY - 30} width={68} height={56} rx={4} fill={C.accentSoft} stroke={C.accent} strokeWidth={1.8} />
      <rect x={x - 22} y={spoolY - 46} width={44} height={14} rx={2} fill="#e3e9f1" stroke={C.line} />
      <circle cx={x - 24} cy={spoolY - 14} r={4} fill="#ffffff" stroke={C.sub} />
      <circle cx={x + 24} cy={spoolY - 14} r={4} fill="#ffffff" stroke={C.sub} />
      <circle cx={x - 24} cy={spoolY + 14} r={4} fill="#ffffff" stroke={C.sub} />
      <circle cx={x + 24} cy={spoolY + 14} r={4} fill="#ffffff" stroke={C.sub} />

      <Arrow x1={x} y1={spoolY + 34} x2={x} y2={spoolY + 72} tone="warn" />
      <text x={x + 10} y={spoolY + 60} className="sv-small">
        mg supported
      </text>
      {moving && (
        <>
          <Arrow x1={x - 18} y1={spoolY - 62} x2={x - 18 + horizontalDir * 34} y2={spoolY - 62} tone="accent" />
          <text x={x - 18} y={spoolY - 72} className="sv-small" textAnchor="middle">
            {fmt(Math.abs(velocity), 0)} mm/s
          </text>
        </>
      )}

      {[0, 1, 2, 3, 4, 5, 6].map((k) => {
        const tx = xLeft - 24 + (k / 6) * (xRight - xLeft + 48);
        return (
          <g key={k}>
            <line x1={tx} y1={330} x2={tx} y2={338} stroke={C.mute} />
            {k % 3 === 0 && (
              <text x={tx} y={354} textAnchor="middle" className="sv-small">
                {fmt((k / 6) * travelMm, 0)}
              </text>
            )}
          </g>
        );
      })}

      <text x={62} y={116} className="sv-note">
        horizontal axis
      </text>
      <text x={62} y={138} className="sv-small">
        spool r {fmt(params.spoolRadius * 1000, 0)} mm
      </text>
      <text x={62} y={156} className="sv-small">
        G {fmt(params.gearRatio, 1)}:1 · η {fmt(params.efficiency * 100, 0)}%
      </text>
      <text x={62} y={174} className="sv-small">
        carriage {fmt(mass, 2)} kg
      </text>
      <text x={62} y={212} className="sv-note">
        travel
      </text>
      <text x={62} y={236} className="sv-value">
        {fmt(travelMm, 0)} mm
      </text>
      <text x={560} y={110} className="sv-small">
        guide friction {fmt(params.frictionForce, 1)} N
      </text>
    </Frame>
  );
}

function Arm({
  snapshot,
  params,
}: {
  snapshot: Snapshot;
  params: Record<string, number>;
}) {
  const pivot = { x: 250, y: 312 };
  const lengthM = params.armLength;
  const len = clamp(120 + 220 * lengthM, 150, 212);
  const rad = (snapshot.displayPosition * Math.PI) / 180;
  const dir = { x: Math.cos(rad), y: -Math.sin(rad) };
  const perp = { x: Math.sin(rad), y: Math.cos(rad) };
  const tip = { x: pivot.x + dir.x * len, y: pivot.y + dir.y * len };
  const comFrac = clamp(params.comDistance / Math.max(lengthM, 0.001), 0, 1);
  const com = {
    x: pivot.x + dir.x * len * comFrac,
    y: pivot.y + dir.y * len * comFrac,
  };
  const arcR = 74;
  const arcEnd = {
    x: pivot.x + Math.cos(rad) * arcR,
    y: pivot.y - Math.sin(rad) * arcR,
  };
  const angle = snapshot.displayPosition;
  const largeArc = Math.abs(angle) > 180 ? 1 : 0;
  const sweep = angle >= 0 ? 0 : 1;
  const gravityMoment =
    (params.armMass * params.comDistance + params.payloadMass * lengthM) * 9.81;
  const gMag = Math.abs(gravityMoment * Math.cos(rad));
  const gLen = clamp(gMag * 7, 14, 78);
  const limitMin = params.minAngle * (180 / Math.PI);
  const limitMax = params.maxAngle * (180 / Math.PI);
  const targetRad = (snapshot.displayCommand * Math.PI) / 180;
  const targetEnd = {
    x: pivot.x + Math.cos(targetRad) * (len + 14),
    y: pivot.y - Math.sin(targetRad) * (len + 14),
  };
  const limitEnd = (deg: number, radius: number) => {
    const rr = (deg * Math.PI) / 180;
    return {
      x: pivot.x + Math.cos(rr) * radius,
      y: pivot.y - Math.sin(rr) * radius,
    };
  };
  const lowerEnd = limitEnd(Math.min(limitMin, limitMax), len + 10);
  const upperEnd = limitEnd(Math.max(limitMin, limitMax), len + 10);
  const midRad = rad / 2;
  const arcLabel = {
    x: pivot.x + Math.cos(midRad) * 94,
    y: pivot.y - Math.sin(midRad) * 94 + 4,
  };

  return (
    <Frame label="Single-joint arm">
      <HatchedGround x1={130} x2={420} y={384} />
      <path
        d={`M 205 384 L 295 384 L 278 340 L 222 340 Z`}
        fill={C.panel}
        stroke={C.line}
        strokeWidth={1.5}
      />
      <rect x={214} y={332} width={72} height={12} rx={2} fill="#e8ecf2" stroke={C.line} />

      {/* limit rays */}
      <line
        x1={pivot.x}
        y1={pivot.y}
        x2={lowerEnd.x}
        y2={lowerEnd.y}
        stroke={C.mute}
        strokeWidth={1.2}
        strokeDasharray="5 5"
      />
      <line
        x1={pivot.x}
        y1={pivot.y}
        x2={upperEnd.x}
        y2={upperEnd.y}
        stroke={C.mute}
        strokeWidth={1.2}
        strokeDasharray="5 5"
      />
      <text x={lowerEnd.x + 4} y={lowerEnd.y + 14} className="sv-small">
        {fmt(Math.min(limitMin, limitMax), 0)}°
      </text>
      <text x={upperEnd.x - 4} y={upperEnd.y - 6} className="sv-small" textAnchor="end">
        {fmt(Math.max(limitMin, limitMax), 0)}°
      </text>
      <line x1={pivot.x} y1={pivot.y} x2={pivot.x + 120} y2={pivot.y} stroke={C.faint} strokeWidth={1} />

      {/* target ray */}
      <line
        x1={pivot.x + Math.cos(targetRad) * 30}
        y1={pivot.y - Math.sin(targetRad) * 30}
        x2={targetEnd.x}
        y2={targetEnd.y}
        stroke={C.accent}
        strokeWidth={1.2}
        strokeDasharray="2 4"
        opacity={0.65}
      />

      {/* arm */}
      <polygon
        points={`${pivot.x + perp.x * 11},${pivot.y + perp.y * 11} ${
          tip.x + perp.x * 6
        },${tip.y + perp.y * 6} ${tip.x - perp.x * 6},${tip.y - perp.y * 6} ${
          pivot.x - perp.x * 11
        },${pivot.y - perp.y * 11}`}
        fill="#3b4759"
        stroke={C.ink}
        strokeWidth={1}
      />
      <line
        x1={pivot.x}
        y1={pivot.y}
        x2={tip.x}
        y2={tip.y}
        stroke={C.accent}
        strokeWidth={1.6}
        opacity={0.7}
      />

      {/* payload */}
      <g transform={`rotate(${-snapshot.displayPosition} ${tip.x} ${tip.y})`}>
        <rect
          x={tip.x - 15}
          y={tip.y - 12}
          width={30}
          height={24}
          rx={2}
          fill="#e6ebf2"
          stroke={C.sub}
          strokeWidth={1.3}
        />
        <text x={tip.x} y={tip.y + 3.5} textAnchor="middle" className="sv-small">
          mₚ
        </text>
      </g>

      {/* angle arc */}
      <path
        d={`M ${pivot.x + arcR} ${pivot.y} A ${arcR} ${arcR} 0 ${largeArc} ${sweep} ${arcEnd.x} ${arcEnd.y}`}
        fill="none"
        stroke={C.accent}
        strokeWidth={1.6}
      />
      <text x={arcLabel.x} y={arcLabel.y} className="sv-value" textAnchor="middle">
        {fmt(snapshot.displayPosition, 1)}°
      </text>

      {/* COM + gravity */}
      <circle cx={com.x} cy={com.y} r={4.5} fill={C.warn} stroke="#ffffff" strokeWidth={1.5} />
      <Arrow x1={com.x} y1={com.y + 6} x2={com.x} y2={com.y + 6 + gLen} tone="warn" />
      <text x={com.x + 8} y={com.y + gLen + 2} className="sv-small">
        τg {fmt(gMag, 1)} N·m
      </text>

      <circle cx={pivot.x} cy={pivot.y} r={13} fill="#ffffff" stroke={C.ink} strokeWidth={2} />
      <circle cx={pivot.x} cy={pivot.y} r={4} fill={C.ink} />

      <text x={58} y={112} className="sv-note">
        single-joint arm
      </text>
      <text x={58} y={134} className="sv-small">
        L {fmt(lengthM * 1000, 0)} mm
      </text>
      <text x={58} y={152} className="sv-small">
        arm {fmt(params.armMass, 2)} kg · payload {fmt(params.payloadMass, 2)} kg
      </text>
      <text x={58} y={170} className="sv-small">
        COM {fmt(params.comDistance * 1000, 0)} mm
      </text>
      <text x={58} y={188} className="sv-small">
        G {fmt(params.gearRatio, 0)}:1 · η {fmt(params.efficiency * 100, 0)}%
      </text>
      <text x={58} y={222} className="sv-note">
        output angle
      </text>
      <text x={58} y={246} className="sv-value">
        {fmt(snapshot.displayPosition, 1)}°
      </text>
      <text x={330} y={352} className="sv-small">
        target {fmt(snapshot.displayCommand, 0)}°
      </text>
    </Frame>
  );
}

function Turret({
  snapshot,
  params,
}: {
  snapshot: Snapshot;
  params: Record<string, number>;
}) {
  const cx = 372;
  const cy = 220;
  const baseR = 152;
  const lower = (Math.min(params.minAngle, params.maxAngle) * 180) / Math.PI;
  const upper = (Math.max(params.minAngle, params.maxAngle) * 180) / Math.PI;
  const arcR = 116;
  const p = (deg: number, r: number) => ({
    x: cx + Math.cos((deg * Math.PI) / 180) * r,
    y: cy - Math.sin((deg * Math.PI) / 180) * r,
  });
  const a0 = p(lower, arcR);
  const a1 = p(upper, arcR);
  const large = upper - lower > 180 ? 1 : 0;
  const angleLabel = p(snapshot.displayPosition / 2, 96);
  const ticks = [];
  for (let deg = -180; deg < 180; deg += 30) {
    const inner = p(deg, baseR - 10);
    const outer = p(deg, baseR);
    ticks.push(
      <line
        key={`tick-${deg}`}
        x1={inner.x}
        y1={inner.y}
        x2={outer.x}
        y2={outer.y}
        stroke={C.mute}
        strokeWidth={1.2}
      />,
    );
  }
  const mountR = clamp(40 + params.mountRadius * 400, 55, baseR - 36);
  const mount = p(snapshot.displayPosition, mountR);

  return (
    <Frame label="Turret">
      <ellipse cx={cx} cy={cy + baseR + 8} rx={baseR + 8} ry={12} fill="#eef1f5" />
      <circle cx={cx} cy={cy} r={baseR} fill="#fbfcfe" stroke={C.line} strokeWidth={2} />
      <circle cx={cx} cy={cy} r={baseR - 12} fill="none" stroke={C.faint} strokeWidth={1} />
      {ticks}
      {[0, 90, 180, -90].map((deg) => {
        const label = p(deg, baseR + 20);
        return (
          <text
            key={`lbl-${deg}`}
            x={label.x}
            y={label.y + 4}
            textAnchor="middle"
            className="sv-small"
          >
            {deg}°
          </text>
        );
      })}

      {/* travel arc */}
      <path
        d={`M ${a0.x} ${a0.y} A ${arcR} ${arcR} 0 ${large} 0 ${a1.x} ${a1.y}`}
        fill="none"
        stroke={C.faint}
        strokeWidth={10}
      />
      <line x1={a0.x} y1={a0.y} x2={p(lower, baseR - 4).x} y2={p(lower, baseR - 4).y} stroke={C.mute} />
      <line x1={a1.x} y1={a1.y} x2={p(upper, baseR - 4).x} y2={p(upper, baseR - 4).y} stroke={C.mute} />
      <text x={p(lower, baseR + 34).x} y={p(lower, baseR + 34).y + 4} textAnchor="middle" className="sv-small">
        {fmt(lower, 0)}°
      </text>
      <text x={p(upper, baseR + 34).x} y={p(upper, baseR + 34).y + 4} textAnchor="middle" className="sv-small">
        {fmt(upper, 0)}°
      </text>

      {/* target */}
      <line
        x1={p(snapshot.displayCommand, 60).x}
        y1={p(snapshot.displayCommand, 60).y}
        x2={p(snapshot.displayCommand, baseR + 6).x}
        y2={p(snapshot.displayCommand, baseR + 6).y}
        stroke={C.accent}
        strokeWidth={1.2}
        strokeDasharray="2 4"
        opacity={0.7}
      />

      {/* rotating assembly */}
      <g transform={`rotate(${-snapshot.displayPosition} ${cx} ${cy})`}>
        <circle cx={cx} cy={cy} r={64} fill={C.accentSoft} stroke={C.accent} strokeWidth={1.6} />
        <rect x={cx} y={cy - 13} width={182} height={26} rx={4} fill="#3b4759" stroke={C.ink} />
        <rect x={cx + 168} y={cy - 15} width={12} height={30} rx={2} fill="#2a3444" />
        <rect
          x={cx + mountR - 13}
          y={cy - 13}
          width={26}
          height={26}
          rx={2}
          fill="#e3e9f1"
          stroke={C.sub}
          strokeWidth={1.2}
        />
        <circle cx={cx} cy={cy} r={18} fill="#ffffff" stroke={C.ink} strokeWidth={2} />
        <circle cx={cx} cy={cy} r={5} fill={C.ink} />
        <line x1={cx + 64} y1={cy} x2={cx + 182} y2={cy} stroke={C.faint} strokeWidth={1} opacity={0.5} />
      </g>

      {/* angle arc */}
      <path
        d={`M ${cx + 88} ${cy} A 88 88 0 ${Math.abs(snapshot.displayPosition) > 180 ? 1 : 0} ${
          snapshot.displayPosition >= 0 ? 0 : 1
        } ${p(snapshot.displayPosition, 88).x} ${p(snapshot.displayPosition, 88).y}`}
        fill="none"
        stroke={C.accent}
        strokeWidth={1.8}
      />
      <text x={angleLabel.x} y={angleLabel.y} textAnchor="middle" className="sv-value">
        {fmt(snapshot.displayPosition, 1)}°
      </text>

      <text x={70} y={112} className="sv-note">
        turret · top view
      </text>
      <text x={70} y={134} className="sv-small">
        J {fmtGain(snapshot.mechanismInertia * 1000)} × 10⁻³ kg·m²
      </text>
      <text x={70} y={152} className="sv-small">
        mass {fmt(params.attachedMass, 2)} kg @ {fmt(params.mountRadius * 1000, 0)} mm
      </text>
      <text x={70} y={170} className="sv-small">
        G {fmt(params.gearRatio, 0)}:1 · η {fmt(params.efficiency * 100, 0)}%
      </text>
      <text x={70} y={206} className="sv-note">
        travel
      </text>
      <text x={70} y={230} className="sv-value">
        {fmt(lower, 0)}° … {fmt(upper, 0)}°
      </text>
      <text x={70} y={268} className="sv-small">
        vertical axis · no gravity torque
      </text>
      <text x={70} y={286} className="sv-small">
        target {fmt(snapshot.displayCommand, 0)}°
      </text>
      <circle cx={mount.x} cy={mount.y} r={3} fill={C.warn} />
      <text x={mount.x + 7} y={mount.y - 8} className="sv-small">
        mounted mass
      </text>
      <text x={cx} y={cy + baseR + 34} textAnchor="middle" className="sv-small">
        friction {fmt(params.frictionTorque * 1000, 0)} mN·m · damping{" "}
        {fmt(params.damping * 1000, 0)} mN·m·s/rad
      </text>
      {/* target angle printed on the base, using an arc at the rim */}
      <line
        x1={p(snapshot.displayCommand, baseR - 4).x}
        y1={p(snapshot.displayCommand, baseR - 4).y}
        x2={p(snapshot.displayCommand, baseR + 8).x}
        y2={p(snapshot.displayCommand, baseR + 8).y}
        stroke={C.accent}
        strokeWidth={2}
      />
    </Frame>
  );
}

function Intake({
  snapshot,
  params,
}: {
  snapshot: Snapshot;
  params: Record<string, number>;
}) {
  const left = { x: 292, y: 230, r: 58 };
  const right = { x: 520, y: 230, r: 58 };
  const angle = (snapshot.displayPosition * 180) / Math.PI;
  const offset = ((snapshot.displayPosition * left.r) % 20 + 20) % 20;
  const pieceX = [0, 1, 2].map((i) => 340 + ((i * 64 + offset) % 150));
  const surface = snapshot.displayVelocity * (params.rollerRadius * Math.PI / 30);
  const moving = Math.abs(snapshot.displayVelocity) > 4;
  const direction = snapshot.displayVelocity >= 0 ? 1 : -1;
  const load = params.gamePieceLoad;

  return (
    <Frame label="Intake roller">
      <HatchedGround x1={60} x2={640} y={392} />
      <rect x={80} y={380} width={520} height={10} fill={C.panel} stroke={C.line} />

      {/* belt loop */}
      <path
        d="M 292 172 L 520 172 A 58 58 0 0 1 520 288 L 292 288 A 58 58 0 0 1 292 172 Z"
        fill="none"
        stroke="#b9c2ce"
        strokeWidth={5}
      />
      <path
        d="M 292 172 L 520 172 A 58 58 0 0 1 520 288 L 292 288 A 58 58 0 0 1 292 172 Z"
        fill="none"
        stroke={C.faint}
        strokeWidth={1.6}
        strokeDasharray="8 12"
        strokeDashoffset={-offset}
      />

      {/* rollers */}
      {[left, right].map((roller, index) => (
        <g key={index}>
          <circle cx={roller.x} cy={roller.y} r={roller.r} fill="#fbfcfe" stroke={C.ink} strokeWidth={2.2} />
          <circle cx={roller.x} cy={roller.y} r={roller.r - 8} fill="none" stroke={C.faint} />
          <g transform={`rotate(${angle} ${roller.x} ${roller.y})`}>
            {[0, 60, 120, 180, 240, 300].map((deg) => {
              const rr = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={roller.x + Math.cos(rr) * 10}
                  y1={roller.y + Math.sin(rr) * 10}
                  x2={roller.x + Math.cos(rr) * (roller.r - 12)}
                  y2={roller.y + Math.sin(rr) * (roller.r - 12)}
                  stroke={index === 0 ? C.sub : C.line}
                  strokeWidth={index === 0 ? 3 : 2}
                  strokeLinecap="round"
                />
              );
            })}
            <circle cx={roller.x} cy={roller.y - roller.r + 14} r={3} fill={C.accent} />
          </g>
          <circle cx={roller.x} cy={roller.y} r={8} fill="#ffffff" stroke={C.ink} strokeWidth={1.5} />
        </g>
      ))}

      {/* game pieces */}
      {pieceX.map((x, index) => (
        <rect
          key={index}
          x={x}
          y={148}
          width={26}
          height={17}
          rx={3}
          fill={index === 1 ? "#eaf1ff" : "#e8edf3"}
          stroke={index === 1 ? C.accent : C.line}
          strokeWidth={1.2}
        />
      ))}
      <Arrow x1={430} y1={96} x2={430} y2={132} tone="warn" />
      <text x={442} y={118} className="sv-small">
        piece load {fmt(load, 1)} N
      </text>

      {moving && (
        <>
          <Arrow
            x1={360}
            y1={314}
            x2={360 + direction * 74}
            y2={314}
            tone="accent"
          />
          <text x={360} y={332} className="sv-small" textAnchor="middle">
            surface {fmt(Math.abs(surface), 2)} m/s
          </text>
        </>
      )}

      {/* drive */}
      <rect x={140} y={196} width={78} height={52} rx={4} fill="#ffffff" stroke={C.sub} strokeWidth={1.4} />
      <text x={179} y={228} textAnchor="middle" className="sv-value">
        M
      </text>
      <line x1={218} y1={222} x2={234} y2={222} stroke={C.ink} strokeWidth={3} />
      <circle cx={250} cy={222} r={14} fill="none" stroke={C.sub} strokeWidth={1.4} />
      <line x1={264} y1={230} x2={292} y2={240} stroke={C.line} strokeWidth={4} />

      <text x={70} y={112} className="sv-note">
        intake roller
      </text>
      <text x={70} y={134} className="sv-small">
        roller r {fmt(params.rollerRadius * 1000, 1)} mm
      </text>
      <text x={70} y={152} className="sv-small">
        J {fmtGain(params.rollerInertia * 1000)} × 10⁻³ kg·m²
      </text>
      <text x={70} y={170} className="sv-small">
        G {fmt(params.gearRatio, 1)}:1 · η {fmt(params.efficiency * 100, 0)}%
      </text>
      <text x={70} y={292} className="sv-note">
        output speed
      </text>
      <text x={70} y={316} className="sv-value">
        {fmt(snapshot.displayVelocity, 0)} RPM
      </text>
      <text x={70} y={346} className="sv-small">
        bearing {fmt(params.frictionTorque * 1000, 0)} mN·m
      </text>
      <text x={622} y={134} className="sv-small" textAnchor="end">
        game pieces
      </text>
      <text x={622} y={152} className="sv-small" textAnchor="end">
        load {fmt(load, 1)} N
      </text>
    </Frame>
  );
}

function Drivetrain({
  snapshot,
  params,
}: {
  snapshot: Snapshot;
  params: Record<string, number>;
}) {
  const wheelR = clamp(params.wheelRadius * 1100, 34, 70);
  const wheelY = 342;
  const leftX = 286;
  const rightX = 512;
  const angle = ((snapshot.displayPosition / Math.max(params.wheelRadius, 0.01)) * 180) / Math.PI;
  const speed = snapshot.displayVelocity;
  const moving = Math.abs(speed) > 0.02;
  const arrowLen = clamp(Math.abs(speed) * 26, 18, 110);
  const direction = speed >= 0 ? 1 : -1;
  const offset = ((snapshot.displayPosition * 100) % 40 + 40) % 40;
  const ticks = [];
  for (let i = 0; i < 17; i++) {
    const x = 60 + i * 40 - offset;
    ticks.push(<line key={i} x1={x} y1={404} x2={x} y2={414} stroke={C.mute} strokeWidth={1.2} />);
  }
  const resistance = params.rollingResistance + params.extraResistance;

  return (
    <Frame label="Drivetrain">
      <line x1={48} y1={400} x2={672} y2={400} stroke={C.line} strokeWidth={2.5} />
      {ticks}

      <rect
        x={168}
        y={238}
        width={452}
        height={76}
        rx={10}
        fill="#eef2f8"
        stroke={C.line}
        strokeWidth={2}
      />
      <rect x={196} y={250} width={396} height={38} rx={5} fill="#f7f9fc" stroke={C.faint} />
      <text x={394} y={274} textAnchor="middle" className="sv-small">
        chassis {fmt(params.effectiveMass, 0)} kg
      </text>
      <line x1={220} y1={314} x2={220} y2={wheelY} stroke={C.line} strokeWidth={6} />
      <line x1={568} y1={314} x2={568} y2={wheelY} stroke={C.line} strokeWidth={6} />

      {[leftX, rightX].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={wheelY} r={wheelR} fill="#fbfcfe" stroke={C.ink} strokeWidth={2.6} />
          <circle cx={cx} cy={wheelY} r={wheelR - 8} fill="none" stroke={C.faint} strokeWidth={1.2} />
          <g transform={`rotate(${angle} ${cx} ${wheelY})`}>
            {[0, 72, 144, 216, 288].map((deg) => {
              const rr = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={cx + Math.cos(rr) * 9}
                  y1={wheelY + Math.sin(rr) * 9}
                  x2={cx + Math.cos(rr) * (wheelR - 10)}
                  y2={wheelY + Math.sin(rr) * (wheelR - 10)}
                  stroke={C.sub}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                />
              );
            })}
            <circle cx={cx} cy={wheelY - wheelR + 12} r={3.4} fill={C.accent} />
          </g>
          <circle cx={cx} cy={wheelY} r={8} fill="#ffffff" stroke={C.ink} strokeWidth={1.5} />
        </g>
      ))}

      {/* velocity + resistance */}
      {moving && (
        <Arrow
          x1={560 - direction * arrowLen}
          y1={218}
          x2={560}
          y2={218}
          tone="accent"
          width={2}
        />
      )}
      <text x={560} y={206} textAnchor="end" className="sv-value">
        {fmt(speed, 2)} m/s
      </text>
      <Arrow x1={218} y1={330} x2={168} y2={330} tone="warn" />
      <text x={170} y={350} className="sv-small">
        resistance {fmt(resistance, 0)} N
      </text>

      <text x={62} y={112} className="sv-note">
        equivalent drivetrain
      </text>
      <text x={62} y={134} className="sv-small">
        wheel r {fmt(params.wheelRadius * 1000, 0)} mm
      </text>
      <text x={62} y={152} className="sv-small">
        mass {fmt(params.effectiveMass, 0)} kg · wheel J{" "}
        {fmtGain(params.wheelInertia * 1000)} × 10⁻³
      </text>
      <text x={62} y={170} className="sv-small">
        G {fmt(params.gearRatio, 1)}:1 · η {fmt(params.efficiency * 100, 0)}%
      </text>
      <text x={62} y={208} className="sv-note">
        position
      </text>
      <text x={62} y={232} className="sv-value">
        {fmt(snapshot.displayPosition, 2)} m
      </text>
      <text x={62} y={266} className="sv-small">
        rolling {fmt(params.rollingResistance, 0)} N + external{" "}
        {fmt(params.extraResistance, 0)} N
      </text>
      <text x={622} y={368} className="sv-small" textAnchor="end">
        ground contact
      </text>
    </Frame>
  );
}

export function MechanismView({
  mechId,
  params,
  snapshot,
}: {
  mechId: MechanismId;
  params: Record<string, number>;
  snapshot: Snapshot;
}) {
  switch (mechId) {
    case "flywheel":
      return <Flywheel snapshot={snapshot} params={params} />;
    case "slide":
      return <Slide snapshot={snapshot} params={params} />;
    case "arm":
      return <Arm snapshot={snapshot} params={params} />;
    case "turret":
      return <Turret snapshot={snapshot} params={params} />;
    case "intake":
      return <Intake snapshot={snapshot} params={params} />;
    case "drivetrain":
      return <Drivetrain snapshot={snapshot} params={params} />;
  }
}
