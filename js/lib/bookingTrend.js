import { fromISO } from "./dates.js?v=20261207.18";

const monthName = new Intl.DateTimeFormat("en-PH", { month: "short" });
const monthYear = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric" });
const monthDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });
const fullDate = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" });
const fullAxisAmount = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 });
const compactAxisAmount = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", notation: "compact", maximumFractionDigits: 1,
});
const compactCount = new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 1 });

export function trendPointLabel(date, period, compact = false) {
  const day = fromISO(date);
  if (period === "year") return String(day.getFullYear());
  if (period === "month") return (compact ? monthName : monthYear).format(day);
  return (compact ? monthDay : fullDate).format(day);
}

export function sampleBookingTrend({ period, year, month }, today, bookings) {
  const firstYear = period === "year" ? Math.max(1970, year - 4) : year;
  const firstMonth = period === "day" ? month - 1 : 0;
  const end = Date.UTC(year, period === "day" ? month : 12, 1);
  const cursor = new Date(Date.UTC(firstYear, firstMonth, 1));
  const points = [];
  while (cursor.getTime() < end && cursor.getTime() <= Date.parse(today)) {
    points.push({ date: cursor.toISOString().slice(0, 10), bookings: 0, amountMinor: 0, missingAmounts: 0 });
    if (period === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (period === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
  }
  const pointByDate = new Map(points.map((point) => [point.date, point]));
  for (const booking of bookings) {
    if (booking.status !== "confirmed" || booking.createdDate > today) continue;
    const [year, month] = booking.createdDate.split("-");
    const date = period === "day" ? booking.createdDate : `${year}-${period === "month" ? month : "01"}-01`;
    const point = pointByDate.get(date);
    if (point) {
      point.bookings++;
      if (booking.amountMinor === null) point.missingAmounts++;
      else point.amountMinor += booking.amountMinor;
    }
  }
  for (const point of points) {
    if (point.bookings > 0 && point.bookings === point.missingAmounts) point.amountMinor = null;
  }
  return { period, currency: "PHP", points };
}

function paintTrendSeries(context, positions, bottom) {
  const segments = [[]];
  for (const point of positions) {
    if (point.y === null) {
      if (segments.at(-1).length) segments.push([]);
    } else {
      segments.at(-1).push(point);
    }
  }

  context.strokeStyle = "#4b7d2c";
  context.lineWidth = 1.8;
  for (const segment of segments) {
    if (segment.length > 1) {
      const [first, ...remaining] = segment;
      context.beginPath();
      context.moveTo(first.x, first.y);
      for (const point of remaining) context.lineTo(point.x, point.y);
      context.stroke();
      context.lineTo(segment.at(-1).x, bottom);
      context.lineTo(first.x, bottom);
      context.closePath();
      context.fillStyle = "rgba(107, 157, 55, 0.13)";
      context.fill();
    }
    context.fillStyle = "#fff";
    for (const point of segment) {
      context.beginPath();
      context.arc(point.x, point.y, 3, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
    }
  }
}

export function drawBookingTrend(canvas, { points, period }, metric) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  context.font = '11px "DM Sans", system-ui, sans-serif';
  const isAmount = metric === "amountMinor";
  const values = points.map((point) => point[metric]);
  const max = Math.max(isAmount ? 100 : 1, ...values.filter((value) => value !== null));
  const magnitude = 10 ** Math.floor(Math.log10(max / 3));
  const step = Math.max(1, Math.round(Math.ceil(max / (3 * magnitude)) * magnitude));
  const peak = Math.ceil(max / step) * step;
  const axisAmount = width < 430 ? compactAxisAmount : fullAxisAmount;
  const axisLabel = (value) => isAmount ? axisAmount.format(value / 100) : compactCount.format(value);
  const left = Math.ceil(context.measureText(axisLabel(peak)).width) + 14;
  const right = width - 17;
  const top = 12;
  const bottom = height - 26;
  const x = (index) => points.length === 1 ? (left + right) / 2 : left + index * (right - left) / (points.length - 1);
  const y = (value) => bottom - (value / peak) * (bottom - top);

  context.fillStyle = "#545861";
  context.strokeStyle = "#e0e1e7";
  context.lineWidth = 1;
  for (let tick = 0; tick <= peak; tick += step) {
    context.fillText(axisLabel(tick), 0, y(tick) + 4);
    context.beginPath();
    context.moveTo(left, y(tick));
    context.lineTo(right, y(tick));
    context.stroke();
  }

  const labelSpace = period === "year" ? 42 : 55;
  const limit = Math.min(points.length, Math.max(2, Math.floor((right - left) / labelSpace) + 1));
  context.textAlign = "center";
  for (let index = 0; index < limit; index++) {
    const point = limit === 1 ? 0 : Math.round(index * (points.length - 1) / (limit - 1));
    const label = trendPointLabel(points[point].date, period, true);
    const halfLabel = context.measureText(label).width / 2;
    context.fillText(label, Math.max(halfLabel, Math.min(width - halfLabel, x(point))), height - 5);
  }

  const positions = values.map((value, index) => ({ x: x(index), y: value === null ? null : y(value) }));
  paintTrendSeries(context, positions, bottom);
  return { positions, left, right, top, bottom, width, height };
}
