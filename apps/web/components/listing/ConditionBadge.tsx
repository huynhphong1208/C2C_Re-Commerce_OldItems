import { CONDITION_META, ConditionGrade } from '@/lib/format';

interface ConditionBadgeProps {
  grade: ConditionGrade;
  showTooltip?: boolean;
  subtle?: boolean;
  className?: string;
}

export function ConditionBadge({
  grade,
  showTooltip = true,
  subtle = false,
  className = '',
}: ConditionBadgeProps) {
  const meta = CONDITION_META[grade];

  if (subtle) {
    return (
      <span
        title={showTooltip ? meta.description : undefined}
        className={`inline-flex items-center rounded-full bg-card/92 px-2 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-sm ${className}`}
      >
        {meta.label}
      </span>
    );
  }

  return (
    <span
      title={showTooltip ? meta.description : undefined}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight ${meta.className} ${className}`}
    >
      {meta.label}
    </span>
  );
}
