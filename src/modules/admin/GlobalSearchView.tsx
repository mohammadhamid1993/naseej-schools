import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { GradeLevel, Section, Stage } from '../../../shared/types';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { EmptyState, SectionHeader } from '../../components/ui/Primitives';

interface SearchResults {
  students: Array<{
    id: number;
    schoolCode: string;
    fullName: string;
    phone: string;
    gradeNameAr: string;
    sectionName: string;
  }>;
  parents: Array<{ id: number; fullName: string; phone: string }>;
  staff: Array<{ id: number; fullName: string; phone: string; jobTitle: string }>;
  ledger: Array<{
    id: number;
    receiptNumber: string | null;
    entryType: string;
    amount: number;
    beneficiary: string;
    entryDate: string;
  }>;
  announcements: Array<{ id: number; title: string; createdAt: string }>;
}

export function GlobalSearchView() {
  const { activeYearId } = useApp();
  const [q, setQ] = useState('');
  const [stageId, setStageId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [stages, setStages] = useState<Stage[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [results, setResults] = useState<SearchResults | null>(null);

  useEffect(() => {
    apiFetch<{ stages: Stage[]; grades: GradeLevel[]; sections: Section[] }>(
      `/api/structure?academicYearId=${activeYearId}`
    ).then((res) => {
      setStages(res.stages);
      setGrades(res.grades);
      setSections(res.sections);
    });
  }, [activeYearId]);

  async function runSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const params = new URLSearchParams({
      academicYearId: String(activeYearId),
      q,
      stageId,
      gradeId,
      sectionId,
    });
    const res = await apiFetch<SearchResults>(`/api/search?${params.toString()}`);
    setResults(res);
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <SectionHeader
        title="محرك البحث الشامل"
        subtitle="البحث السريع في الطلاب، أولياء الأمور، الكادر، الوصولات والعمليات المالية، والإعلانات وفق صلاحياتك"
      />

      <form
        onSubmit={runSearch}
        className="shrink-0 bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[24px] p-3.5 space-y-2.5 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute top-3 start-4" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث بالاسم، رقم الهاتف، الرقم المدرسي، رقم الوصل..."
              className="w-full ps-10 pe-4 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-[#F7F7F5] dark:bg-slate-950 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-sm font-bold shrink-0"
          >
            بحث الآن
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
            className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="">كل المراحل</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nameAr}
              </option>
            ))}
          </select>
          <select
            value={gradeId}
            onChange={(e) => setGradeId(e.target.value)}
            className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="">كل الصفوف</option>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nameAr}
              </option>
            ))}
          </select>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="">كل الشعب</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.gradeNameAr} - {s.name}
              </option>
            ))}
          </select>
        </div>
      </form>

      {!results ? (
        <EmptyState title="أدخل كلمة البحث أو اختر فلتراً للعرض" />
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex flex-col min-h-[160px] lg:min-h-0">
            <h3 className="shrink-0 text-sm font-bold mb-2.5 tabular-nums">الطلاب ({results.students.length})</h3>
            {results.students.length === 0 ? (
              <p className="text-xs text-slate-400">لا توجد نتائج</p>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 text-xs pe-1">
                {results.students.map((s) => (
                  <div key={s.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-semibold">{s.fullName}</span>
                    <span className="text-slate-500 tabular-nums">
                      {s.schoolCode} · {s.gradeNameAr} - {s.sectionName}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex flex-col min-h-[160px] lg:min-h-0">
            <h3 className="shrink-0 text-sm font-bold mb-2.5 tabular-nums">الكادر ({results.staff.length})</h3>
            {results.staff.length === 0 ? (
              <p className="text-xs text-slate-400">لا توجد نتائج</p>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 text-xs pe-1">
                {results.staff.map((st) => (
                  <div key={st.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-semibold">{st.fullName}</span>
                    <span className="text-slate-500 tabular-nums">
                      {st.jobTitle} · {st.phone}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex flex-col min-h-[160px] lg:min-h-0">
            <h3 className="shrink-0 text-sm font-bold mb-2.5 tabular-nums">أولياء الأمور ({results.parents.length})</h3>
            {results.parents.length === 0 ? (
              <p className="text-xs text-slate-400">لا توجد نتائج</p>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 text-xs pe-1">
                {results.parents.map((p) => (
                  <div key={p.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-semibold">{p.fullName}</span>
                    <span className="text-slate-500 tabular-nums">{p.phone}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#1A1C22] border border-slate-200/70 dark:border-slate-800 rounded-[22px] p-4 shadow-xs flex flex-col min-h-[160px] lg:min-h-0">
            <h3 className="shrink-0 text-sm font-bold mb-2.5 tabular-nums">الوصولات والعمليات المالية ({results.ledger.length})</h3>
            {results.ledger.length === 0 ? (
              <p className="text-xs text-slate-400">لا توجد نتائج</p>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 text-xs pe-1">
                {results.ledger.map((l) => (
                  <div key={l.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-semibold">
                      {l.receiptNumber || `#${l.id}`} · {l.beneficiary}
                    </span>
                    <span className="tabular-nums font-bold">{l.amount.toLocaleString()} د.ع</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
