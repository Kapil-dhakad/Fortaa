export const MONTH_OPTIONS = [
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Feb' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Apr' },
  { value: 5, label: 'May' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Aug' },
  { value: 9, label: 'Sep' },
  { value: 10, label: 'Oct' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dec' },
];

export const EMPLOYMENT_TYPES = [
  'Direct Selling',
  'Independent Distributor',
  'Business Owner',
  'Team Leader / Mentor',
  'Full-time',
  'Part-time',
  'Freelance / Consultant',
];

export function getExperienceYearOptions() {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear; y >= 1975; y -= 1) {
    years.push(y);
  }
  return years;
}

export function formatExperienceDateRange(exp) {
  if (!exp || !exp.start_year) return '';
  const monthLabel = (m) => {
    const num = Number(m);
    if (!num || num < 1 || num > 12) return '';
    return MONTH_OPTIONS[num - 1]?.label || '';
  };

  const sMonth = monthLabel(exp.start_month);
  const startLabel = sMonth ? `${sMonth} ${exp.start_year}` : `${exp.start_year}`;

  const isCurrent = Boolean(exp.is_current);
  let endLabel = '';
  let endTotalMonths;

  if (isCurrent) {
    endLabel = 'Present';
    const now = new Date();
    endTotalMonths = now.getFullYear() * 12 + (now.getMonth() + 1);
  } else if (exp.end_year) {
    const eMonth = monthLabel(exp.end_month);
    endLabel = eMonth ? `${eMonth} ${exp.end_year}` : `${exp.end_year}`;
    endTotalMonths = Number(exp.end_year) * 12 + (Number(exp.end_month) || 12);
  }

  const startTotalMonths = Number(exp.start_year) * 12 + (Number(exp.start_month) || 1);
  let durationText = '';
  if (endTotalMonths && endTotalMonths >= startTotalMonths) {
    const diffMonths = endTotalMonths - startTotalMonths + 1;
    const yrs = Math.floor(diffMonths / 12);
    const mos = diffMonths % 12;
    const parts = [];
    if (yrs > 0) parts.push(`${yrs} ${yrs === 1 ? 'yr' : 'yrs'}`);
    if (mos > 0) parts.push(`${mos} ${mos === 1 ? 'mo' : 'mos'}`);
    if (parts.length > 0) durationText = parts.join(' ');
  }

  const rangeText = endLabel ? `${startLabel} – ${endLabel}` : startLabel;
  return durationText ? `${rangeText} · ${durationText}` : rangeText;
}
