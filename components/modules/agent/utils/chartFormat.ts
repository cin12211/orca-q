/** Number and label formatting for the agent's chart block. */

const COMPACT = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const FULL = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const MONTH = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});
const DAY = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/;

export const formatCompactNumber = (value: number) =>
  Math.abs(value) < 10_000 ? FULL.format(value) : COMPACT.format(value);

export const formatFullNumber = (value: number) => FULL.format(value);

/**
 * Shortens ISO dates on the category axis: month starts become `Sep 26`,
 * other dates `Sep 3`. Labels that are not all dates are left as they are.
 */
export function formatCategoryLabels(labels: string[]): string[] {
  const dates = labels.map(label => ISO_DATE.exec(label));
  if (!labels.length || dates.some(match => !match)) return labels;
  const monthStarts = dates.every(match => match![3] === '01');
  return dates.map(match => {
    const date = new Date(
      Date.UTC(Number(match![1]), Number(match![2]) - 1, Number(match![3]))
    );
    return (monthStarts ? MONTH : DAY).format(date);
  });
}
