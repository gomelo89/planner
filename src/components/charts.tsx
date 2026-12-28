type DonutSegment = {
  label: string;
  value: number;
  color?: string;
};

type ComparisonGroup = {
  label: string;
  income: number;
  expense: number;
};

const PALETTE = [
  "#187252",
  "#3b82f6",
  "#d97706",
  "#8b5cf6",
  "#dc5b5b",
  "#0891b2",
  "#64748b",
  "#94a3b8",
];

function formatCompact(value: number, currency: string) {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 1_000_000 ? 1 : 0,
  }).format(value);
}

function formatFull(value: number, currency: string) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function DonutChart({
  title,
  segments,
  currency = "COP",
  centerLabel = "Total",
  emptyText = "Sin datos suficientes para graficar este periodo.",
}: {
  title?: string;
  segments: DonutSegment[];
  currency?: string;
  centerLabel?: string;
  emptyText?: string;
}) {
  const clean = segments
    .filter((segment) => Number.isFinite(segment.value) && segment.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = clean.reduce((sum, segment) => sum + segment.value, 0);

  if (clean.length === 0 || total <= 0) {
    return (
      <div className="planner-chart-empty">
        <div className="planner-chart-empty-ring" aria-hidden="true" />
        <p>{emptyText}</p>
      </div>
    );
  }

  const size = 156;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcs = clean.reduce<
    Array<{
      label: string;
      value: number;
      color: string;
      fraction: number;
      dashLength: number;
      offset: number;
    }>
  >((acc, segment, index) => {
    const fraction = segment.value / total;
    const prevEnd = acc.reduce((sum, item) => sum + item.fraction, 0);
    const dashLength = Math.max(fraction * circumference, 2);
    const offset = -prevEnd * circumference;
    acc.push({
      ...segment,
      color: segment.color ?? PALETTE[index % PALETTE.length],
      fraction,
      dashLength,
      offset,
    });
    return acc;
  }, []);

  return (
    <div className="planner-donut-wrap">
      <div className="planner-donut-visual">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={
            title
              ? `${title}: total ${formatFull(total, currency)}`
              : `Total ${formatFull(total, currency)}`
          }
          className="planner-donut-svg"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--surface-subtle)"
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc, idx) => (
            <circle
              key={`${arc.label}-${idx}`}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${arc.dashLength} ${circumference}`}
              strokeDashoffset={arc.offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              className="planner-donut-arc"
            >
              <title>
                {arc.label}: {formatFull(arc.value, currency)} ({Math.round(arc.fraction * 100)}%)
              </title>
            </circle>
          ))}
        </svg>
        <div className="planner-donut-center">
          <span>{centerLabel}</span>
          <strong>{formatCompact(total, currency)}</strong>
        </div>
      </div>

      <ul className="planner-donut-legend">
        {arcs.slice(0, 6).map((arc, idx) => (
          <li key={`${arc.label}-legend-${idx}`}>
            <span className="planner-legend-dot" style={{ background: arc.color }} />
            <span className="planner-legend-label">{arc.label}</span>
            <span className="planner-legend-pct">{Math.round(arc.fraction * 100)}%</span>
            <strong className="planner-legend-value">{formatCompact(arc.value, currency)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ComparisonBarChart({
  groups,
  currency = "COP",
  emptyText = "Aún no hay movimientos registrados en este periodo.",
}: {
  groups: ComparisonGroup[];
  currency?: string;
  emptyText?: string;
}) {
  const maxValue = groups.reduce(
    (max, group) => Math.max(max, group.income, group.expense),
    0,
  );

  if (groups.length === 0 || maxValue <= 0) {
    return (
      <div className="planner-chart-empty compact">
        <p>{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="planner-bars-wrap">
      <div className="planner-bars-legend" aria-hidden="true">
        <span>
          <i style={{ background: "var(--primary-accent)" }} /> Ingresos
        </span>
        <span>
          <i style={{ background: "#dc5b5b" }} /> Gastos
        </span>
      </div>
      <div className="planner-bars-list">
        {groups.map((group) => {
          const incomePct =
            maxValue > 0 ? Math.max((group.income / maxValue) * 100, group.income > 0 ? 4 : 0) : 0;
          const expensePct =
            maxValue > 0
              ? Math.max((group.expense / maxValue) * 100, group.expense > 0 ? 4 : 0)
              : 0;

          return (
            <div key={group.label} className="planner-bar-row">
              <div className="planner-bar-head">
                <strong>{group.label}</strong>
                <span>
                  <b style={{ color: "var(--success)" }}>{formatCompact(group.income, currency)}</b>
                  {" · "}
                  <b style={{ color: "var(--danger)" }}>{formatCompact(group.expense, currency)}</b>
                </span>
              </div>
              <div className="planner-bar-tracks">
                <div
                  className="planner-bar-track"
                  role="img"
                  aria-label={`${group.label} ingresos ${formatFull(group.income, currency)}`}
                >
                  <div className="planner-bar-fill income" style={{ width: `${incomePct}%` }} />
                </div>
                <div
                  className="planner-bar-track"
                  role="img"
                  aria-label={`${group.label} gastos ${formatFull(group.expense, currency)}`}
                >
                  <div className="planner-bar-fill expense" style={{ width: `${expensePct}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TaskDistributionBar({
  overdue,
  today,
  upcoming,
  done,
}: {
  overdue: number;
  today: number;
  upcoming: number;
  done: number;
}) {
  const total = overdue + today + upcoming + done;
  const items = [
    { label: "Vencidas", value: overdue, color: "#dc5b5b" },
    { label: "Hoy", value: today, color: "#d97706" },
    { label: "Próximas", value: upcoming, color: "#3b82f6" },
    { label: "Hechas", value: done, color: "#187252" },
  ];

  return (
    <div className="planner-task-chart">
      <div
        className="planner-task-chart-bar"
        role="img"
        aria-label={`Resumen de ${total} tareas`}
      >
        {total > 0 ? (
          items
            .filter((item) => item.value > 0)
            .map((item) => (
              <span
                key={item.label}
                style={{
                  width: `${(item.value / total) * 100}%`,
                  background: item.color,
                }}
                title={`${item.label}: ${item.value}`}
              />
            ))
        ) : (
          <span style={{ width: "100%", background: "var(--surface-subtle)" }} />
        )}
      </div>
      <div className="planner-task-chart-stats">
        {items.map((item) => (
          <div key={item.label} className="planner-task-stat">
            <span>
              <i style={{ background: item.color }} />
              {item.label}
            </span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProgressMeter({
  label,
  percent,
  expectedPercent,
  exceeded,
  abovePace,
}: {
  label: string;
  percent: number;
  expectedPercent?: number;
  exceeded?: boolean;
  abovePace?: boolean;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const color = exceeded ? "#dc5b5b" : abovePace ? "#d97706" : "var(--primary-accent)";

  return (
    <div
      className="planner-meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-valuetext={`${percent.toFixed(1)} por ciento`}
    >
      <div
        className="planner-meter-fill"
        style={{ width: `${clamped}%`, background: color }}
      />
      {expectedPercent !== undefined && expectedPercent > 0 && expectedPercent < 100 && (
        <span
          className="planner-meter-marker"
          style={{ left: `${expectedPercent}%` }}
          title={`Ritmo esperado: ${Math.round(expectedPercent)}%`}
        />
      )}
    </div>
  );
}
