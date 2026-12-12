import React from 'react';
import { PlusSquare, Share, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function IOSInstallGuideModal() {
  const { locale, pwa } = useApp();

  if (!pwa.showIOSGuide) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white dark:bg-[#1A1C22] rounded-t-[28px] sm:rounded-[28px] border border-slate-200/70 dark:border-slate-800 p-5 space-y-4 shadow-2xl pb-safe">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="font-bold text-sm text-[#1A1C22] dark:text-slate-100">
            {locale === 'ar' ? 'تثبيت التطبيق على iPhone / iPad' : 'Install on iPhone / iPad'}
          </div>
          <button
            type="button"
            onClick={() => pwa.setShowIOSGuide(false)}
            className="w-9 h-9 rounded-full bg-[#F7F7F5] dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-[#1A1C22] dark:hover:text-white"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800">
            <div className="w-9 h-9 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Share className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-[#1A1C22] dark:text-slate-100">
                {locale === 'ar' ? '1. اضغط على زر المشاركة (Share)' : '1. Tap the Share icon'}
              </div>
              <p className="mt-0.5">
                {locale === 'ar'
                  ? 'افتح شريط الأدوات في متصفح Safari واضغط على أيقونة المشاركة في الأسفل.'
                  : 'In Safari toolbar, tap the Share icon at the bottom of the screen.'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F7F7F5] dark:bg-[#111216] border border-slate-200/70 dark:border-slate-800">
            <div className="w-9 h-9 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 flex items-center justify-center shrink-0">
              <PlusSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-[#1A1C22] dark:text-slate-100">
                {locale === 'ar' ? '2. اختر «إضافة إلى الشاشة الرئيسية»' : '2. Choose "Add to Home Screen"'}
              </div>
              <p className="mt-0.5">
                {locale === 'ar'
                  ? 'مرر القائمة واختر «إضافة إلى الشاشة الرئيسية» ثم اضغط «إضافة».'
                  : 'Scroll down, tap "Add to Home Screen", and confirm with "Add".'}
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => pwa.setShowIOSGuide(false)}
          className="w-full h-11 rounded-full bg-[#161618] hover:bg-black dark:bg-white dark:text-[#161618] text-white text-xs font-bold transition-colors"
        >
          {locale === 'ar' ? 'إغلاق' : 'Close'}
        </button>
      </div>
    </div>
  );
}
