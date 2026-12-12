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
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{title}</h1>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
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
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'neutral' | 'teal' | 'green' | 'amber' | 'red';
}) {
  const valueTone =
    tone === 'teal'
      ? 'text-teal-800 dark:text-teal-400'
      : tone === 'green'
        ? 'text-emerald-700 dark:text-emerald-400'
        : tone === 'amber'
          ? 'text-amber-700 dark:text-amber-400'
          : tone === 'red'
            ? 'text-rose-700 dark:text-rose-400'
            : 'text-slate-900 dark:text-slate-100';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-2 text-2xl font-bold tabular-nums ${valueTone}`}>{value}</div>
      {subtext && <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{subtext}</div>}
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
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
      <div className="text-base font-semibold text-slate-800 dark:text-slate-200">{title}</div>
      {description && (
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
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
    return <div className="text-sm text-slate-500 py-8 text-center">لا توجد بيانات للعرض</div>;
  }
  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <div key={idx} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[60%]">
              {item.label}
            </span>
            <span className="tabular-nums text-slate-600 dark:text-slate-400">
              {item.value.toLocaleString()} {unit}
              {item.secondaryValue !== undefined ? ` / ${item.secondaryValue.toLocaleString()}` : ''}
            </span>
          </div>
          <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex gap-0.5">
            <div
              className="h-full bg-teal-700 dark:bg-teal-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, (item.value / maxVal) * 100)}%` }}
            />
            {item.secondaryValue !== undefined && item.secondaryValue > 0 && (
              <div
                className="h-full bg-amber-500 rounded-full transition-all"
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
