import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpLeft, ArrowUpRight, Search, User, Wallet, X } from 'lucide-react';
import { hasPermission } from '../../../shared/permissions';
import { type NavSection, useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';

export interface PaletteNavOption {
  id: NavSection;
  labelAr: string;
  labelEn: string;
  groupAr: string;
  groupEn: string;
}

interface QuickSearchResults {
  students: Array<{ id: number; schoolCode: string; fullName: string; gradeNameAr: string; sectionName: string }>;
  parents: Array<{ id: number; fullName: string; phone: string }>;
  staff: Array<{ id: number; fullName: string; jobTitle: string }>;
  ledger: Array<{ id: number; receiptNumber?: string; amount: number; beneficiary: string }>;
  announcements: Array<{ id: number; title: string }>;
}

export function CommandPaletteModal({
  navOptions,
}: {
  navOptions: PaletteNavOption[];
}) {
  const {
    user,
    locale,
    activeYearId,
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveNav,
    openStudentOverview,
    linkedChildren,
    setSelectedChildId,
  } = useApp();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QuickSearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isAr = locale === 'ar';
  const canGlobalSearch = user ? hasPermission(user.role, 'search.global') : false;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setResults(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [commandPaletteOpen]);

  useEffect(() => {
    if (!commandPaletteOpen || !canGlobalSearch) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiFetch<QuickSearchResults>(
          `/api/search?q=${encodeURIComponent(trimmed)}&academicYearId=${activeYearId}`
        );
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setSearching(false);
      }
    }, 240);
    return () => window.clearTimeout(timer);
  }, [query, commandPaletteOpen, canGlobalSearch, activeYearId]);

  const filteredNavs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navOptions.slice(0, 8);
    return navOptions.filter(
      (n) => n.labelAr.toLowerCase().includes(q) || n.labelEn.toLowerCase().includes(q)
    );
  }, [navOptions, query]);

  const matchingChildren = useMemo(() => {
    if (user?.role !== 'parent' || linkedChildren.length === 0) return [];
    const q = query.trim().toLowerCase();
    return linkedChildren.filter(
      (c) => !q || c.fullName.toLowerCase().includes(q) || c.schoolCode.toLowerCase().includes(q)
    );
  }, [user?.role, linkedChildren, query]);

  if (!commandPaletteOpen) return null;

  const JumpArrow = isAr ? ArrowUpLeft : ArrowUpRight;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 p-3 sm:p-4 bg-black/50 backdrop-blur-xs"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#1A1C22] border border-slate-200/80 dark:border-slate-800 rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              canGlobalSearch
                ? isAr
                  ? 'ابحث عن قسم، طالب، رقم مدرسي، ولي أمر، أو رقم وصل...'
                  : 'Search sections, students, code, parents, or receipt...'
                : isAr
                  ? 'ابحث للانتقال السريع بين الأقسام...'
                  : 'Quick jump to sections...'
            }
            className="flex-1 bg-transparent text-sm text-[#1A1C22] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(false)}
            className="w-8 h-8 rounded-full bg-[#F7F7F5] dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {matchingChildren.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400">
                {isAr ? 'الأبناء المرتبطون' : 'Linked Children'}
              </div>
              {matchingChildren.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedChildId(c.id);
                    openStudentOverview(c.id);
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-slate-800/80 text-start transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <User className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{c.fullName}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.gradeNameAr} · {c.schoolCode}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] text-teal-800 dark:text-teal-400 font-semibold shrink-0">
                    {isAr ? 'عرض الملف 360°' : '360° Profile'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searching && (
            <div className="px-2 py-2 text-xs text-slate-400">
              {isAr ? 'جاري البحث في السجلات...' : 'Searching records...'}
            </div>
          )}

          {results && results.students.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400">
                {isAr ? 'الطلاب (فتح ملف 360°)' : 'Students (360° Profile)'}
              </div>
              {results.students.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    openStudentOverview(s.id);
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-slate-800/80 text-start transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{s.fullName}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {s.schoolCode} · {s.gradeNameAr} - {s.sectionName}
                    </div>
                  </div>
                  <JumpArrow className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results && results.ledger.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400">
                {isAr ? 'الوصولات والقيود المالية' : 'Receipts & Financial Entries'}
              </div>
              {results.ledger.slice(0, 4).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setActiveNav('finance');
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-slate-800/80 text-start transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{l.beneficiary}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {l.receiptNumber || `#${l.id}`} · {l.amount.toLocaleString()} د.ع
                      </div>
                    </div>
                  </div>
                  <JumpArrow className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results && (results.parents.length > 0 || results.staff.length > 0) && (
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400">
                {isAr ? 'أولياء الأمور والكادر' : 'Parents & Staff'}
              </div>
              {results.parents.slice(0, 3).map((p) => (
                <button
                  key={`p-${p.id}`}
                  type="button"
                  onClick={() => {
                    setActiveNav('parents');
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-slate-800/80 text-start transition-colors"
                >
                  <span className="text-xs font-semibold truncate">
                    {p.fullName} · <span className="tabular-nums text-slate-500">{p.phone}</span>
                  </span>
                  <span className="text-[11px] text-slate-400">{isAr ? 'ولي أمر' : 'Parent'}</span>
                </button>
              ))}
              {results.staff.slice(0, 3).map((st) => (
                <button
                  key={`st-${st.id}`}
                  type="button"
                  onClick={() => {
                    setActiveNav('staff');
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-slate-800/80 text-start transition-colors"
                >
                  <span className="text-xs font-semibold truncate">{st.fullName}</span>
                  <span className="text-[11px] text-slate-400">{st.jobTitle}</span>
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-slate-400">
              {isAr ? 'الانتقال السريع للأقسام' : 'Quick Navigation'}
            </div>
            {filteredNavs.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-400 text-center">
                {isAr ? 'لا توجد نتائج مطابقة' : 'No matching sections'}
              </div>
            ) : (
              filteredNavs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(item.id);
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-slate-800/80 text-start transition-colors"
                >
                  <span className="text-xs font-semibold">{isAr ? item.labelAr : item.labelEn}</span>
                  <span className="text-[11px] text-slate-400">{isAr ? item.groupAr : item.groupEn}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
