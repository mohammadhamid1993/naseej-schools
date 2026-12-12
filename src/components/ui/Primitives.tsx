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
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1C22] dark:text-slate-100 text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{subtitle}</p>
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
  const bubbleStyles: Record<string, string> = {
    neutral: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
    teal: 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300',
    green: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    amber: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
    red: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
  };

  const valueStyles: Record<string, string> = {
    neutral: 'text-[#1A1C22] dark:text-white',
    teal: 'text-teal-900 dark:text-teal-300',
    green: 'text-emerald-700 dark:text-emerald-300',
    amber: 'text-amber-700 dark:text-amber-300',
    red: 'text-rose-700 dark:text-rose-300',
  };

  return (
    <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">{label}</div>
        <div className={`mt-1.5 text-xl sm:text-2xl font-bold tabular-nums tracking-tight ${valueStyles[tone]}`}>
          {value}
        </div>
        {subtext && (
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-relaxed tabular-nums">
            {subtext}
          </div>
        )}
      </div>
      {icon && (
        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${bubbleStyles[tone]}`}>
          {icon}
        </div>
      )}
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
    <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-8 sm:p-10 text-center shadow-xs">
      <div className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-slate-100">{title}</div>
      {description && (
        <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-4 sm:p-5 space-y-3 shadow-xs">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
      <div
        className={`w-full ${maxWidth} max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-2xl`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70 dark:border-slate-800">
          <h2 className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-slate-100 truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:text-[#1A1C22] dark:hover:text-white bg-[#F7F7F5] dark:bg-slate-800 transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto pb-safe">{children}</div>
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
    return <div className="text-xs sm:text-sm text-slate-500 py-8 text-center">لا توجد بيانات للعرض</div>;
  }
  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <div key={idx} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-semibold text-[#1A1C22] dark:text-slate-200 truncate max-w-[60%]">
              {item.label}
            </span>
            <span className="tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {item.value.toLocaleString()} {unit}
              {item.secondaryValue !== undefined ? ` / ${item.secondaryValue.toLocaleString()}` : ''}
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#F7F7F5] dark:bg-slate-800 rounded-full overflow-hidden flex gap-0.5 p-0.5">
            <div
              className="h-full rounded-full bg-[#161618] dark:bg-teal-400 transition-all duration-300"
              style={{ width: `${Math.min(100, (item.value / maxVal) * 100)}%` }}
            />
            {item.secondaryValue !== undefined && item.secondaryValue > 0 && (
              <div
                className="h-full rounded-full bg-teal-600/70 dark:bg-slate-500 transition-all duration-300"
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
