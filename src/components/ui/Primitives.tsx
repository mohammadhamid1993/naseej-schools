import React from 'react';
import { X } from 'lucide-react';

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#161618] dark:text-white text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  tone = 'neutral',
  icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'neutral' | 'teal' | 'green' | 'amber' | 'red';
  icon?: React.ReactNode;
}) {
  const valueTone =
    tone === 'teal'
      ? 'text-[#161618] dark:text-white'
      : tone === 'green'
        ? 'text-emerald-700 dark:text-emerald-400'
        : tone === 'amber'
          ? 'text-amber-700 dark:text-amber-400'
          : tone === 'red'
            ? 'text-rose-700 dark:text-rose-400'
            : 'text-[#161618] dark:text-zinc-100';

  const iconBubbleTone =
    tone === 'teal'
      ? 'bg-[#E7F3FA] text-[#1D5E8C] dark:bg-sky-950/60 dark:text-sky-300'
      : tone === 'green'
        ? 'bg-[#E7F3E2] text-[#2F6D36] dark:bg-emerald-950/60 dark:text-emerald-300'
        : tone === 'amber'
          ? 'bg-[#FBF1DF] text-[#9A5D12] dark:bg-amber-950/60 dark:text-amber-300'
          : tone === 'red'
            ? 'bg-[#FBE8F3] text-[#9F2C66] dark:bg-rose-950/60 dark:text-rose-300'
            : 'bg-[#EFEAFC] text-[#5C41A8] dark:bg-violet-950/60 dark:text-violet-300';

  return (
    <div className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-4 sm:p-5 transition-transform duration-150">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 leading-snug">{label}</div>
        {icon && (
          <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconBubbleTone}`}>
            {icon}
          </div>
        )}
      </div>
      <div className={`mt-2 text-xl sm:text-2xl font-bold tabular-nums tracking-tight ${valueTone}`}>{value}</div>
      {subtext && <div className="mt-1.5 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{subtext}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[26px] p-8 sm:p-10 text-center">
      <div className="text-base font-bold text-[#161618] dark:text-white">{title}</div>
      {description && (
        <p className="mt-2 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-white dark:bg-[#1A1C22] border border-black/[0.05] dark:border-white/[0.07] rounded-[24px] p-4 sm:p-5 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 rounded-2xl bg-zinc-100 dark:bg-zinc-800/80 animate-pulse" />
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-xs">
      <div
        className={`w-full ${maxWidth} max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#1A1C22] border border-black/[0.06] dark:border-white/[0.08] rounded-t-[30px] sm:rounded-[28px] overflow-hidden shadow-2xl`}
      >
        <div className="sm:hidden pt-2.5 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" aria-hidden="true" />
        </div>
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
          <h2 className="text-base sm:text-lg font-bold text-[#161618] dark:text-white truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-500 hover:text-[#161618] dark:hover:text-white bg-zinc-100 dark:bg-zinc-800 transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 sm:p-6 overflow-y-auto pb-safe">{children}</div>
      </div>
    </div>
  );
}

export function SimpleBarChart({
  data,
  unit = '',
}: {
  data: Array<{ label: string; value: number; secondaryValue?: number }>;
  unit?: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.value, d.secondaryValue ?? 0)));
  if (data.length === 0) {
    return <div className="text-sm text-zinc-500 py-8 text-center">لا توجد بيانات للعرض</div>;
  }
  return (
    <div className="space-y-3.5">
      {data.map((item, idx) => (
        <div key={idx} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-semibold text-[#161618] dark:text-zinc-200 truncate max-w-[60%]">
              {item.label}
            </span>
            <span className="tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
              {item.value.toLocaleString()} {unit}
              {item.secondaryValue !== undefined ? ` / ${item.secondaryValue.toLocaleString()}` : ''}
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#F1F1EE] dark:bg-zinc-800 rounded-full overflow-hidden flex gap-0.5">
            <div
              className="h-full bg-[#161618] dark:bg-[#9FD8AF] rounded-full transition-all duration-200"
              style={{ width: `${Math.min(100, (item.value / maxVal) * 100)}%` }}
            />
            {item.secondaryValue !== undefined && item.secondaryValue > 0 && (
              <div
                className="h-full bg-[#F2B58A] rounded-full transition-all duration-200"
                style={{ width: `${Math.min(100, (item.secondaryValue / maxVal) * 100)}%` }}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SchoolOfficialStampSvg({
  schoolNameAr,
  schoolNameEn,
}: {
  schoolNameAr: string;
  schoolNameEn: string;
}) {
  return (
    <svg viewBox="0 0 180 180" className="w-28 h-28 text-teal-900 select-none" aria-label="Official School Stamp">
      <circle cx="90" cy="90" r="82" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="90" cy="90" r="74" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 2" />
      <circle cx="90" cy="90" r="46" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text x="90" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">
        {schoolNameAr.slice(0, 24)}
      </text>
      <text x="90" y="86" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">
        الختم الرسمي
      </text>
      <text x="90" y="104" textAnchor="middle" fontSize="9" fontWeight="600" fill="currentColor">
        OFFICIAL SEAL
      </text>
      <text x="90" y="156" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="currentColor">
        {schoolNameEn.slice(0, 26)}
      </text>
    </svg>
  );
}

export function ProtectedImage({
  src,
  alt,
  className = '',
  fallback,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const [blobSrc, setBlobSrc] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
    if (!src) {
      setBlobSrc(null);
      return;
    }
    if (!src.startsWith('/api/files/')) {
      setBlobSrc(src);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    import('../../lib/api').then(({ fetchProtectedBlobUrl }) =>
      fetchProtectedBlobUrl(src)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          createdUrl = url;
          setBlobSrc(url);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        })
    );

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src]);

  if (!src || failed || !blobSrc) {
    return <>{fallback ?? null}</>;
  }

  return <img src={blobSrc} alt={alt} referrerPolicy="no-referrer" className={className} />;
}
