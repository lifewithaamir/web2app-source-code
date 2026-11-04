import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminDashboard } from "@workspace/api-client-react";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

type ActivityPoint = AdminDashboard["activity"][number];

const chartConfig = {
  appRequests: {
    label: "App requests",
    color: "#347fb2",
  },
  successfulBuilds: {
    label: "Ready builds",
    color: "#45a586",
  },
  apkDownloads: {
    label: "APK downloads",
    color: "#d99a49",
  },
} satisfies ChartConfig;

export function formatUtcDay(day: Date | string): string {
  const date =
    day instanceof Date
      ? day
      : /^\d{4}-\d{2}-\d{2}$/.test(day)
        ? new Date(`${day}T00:00:00.000Z`)
        : new Date(day);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function AdminOverviewActivityChart({
  data,
}: {
  data: ActivityPoint[];
}) {
  return (
    <section
      className="admin-activity-card card-surface"
      aria-labelledby="admin-activity-title"
      data-testid="admin-activity-chart"
    >
      <div className="admin-activity-heading">
        <div>
          <div className="eyebrow">LAST 7 UTC DAYS</div>
          <h2 id="admin-activity-title">Build and download activity</h2>
          <p>Daily app requests, completed builds, and successful APK downloads.</p>
        </div>
      </div>
      <ChartContainer
        config={chartConfig}
        className="admin-activity-chart"
        role="img"
        aria-label="Grouped column chart of app requests, completed builds, and APK downloads for the last seven UTC days"
      >
        <BarChart
          accessibilityLayer
          data={data}
          margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={formatUtcDay}
            tickLine={false}
            axisLine={false}
            minTickGap={16}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            dataKey="appRequests"
            fill="var(--color-appRequests)"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="successfulBuilds"
            fill="var(--color-successfulBuilds)"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="apkDownloads"
            fill="var(--color-apkDownloads)"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartContainer>
    </section>
  );
}
