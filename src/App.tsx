import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { AuthView } from './modules/auth/AuthView';
import { DashboardView } from './modules/dashboard/DashboardView';
import { SchoolStructureView } from './modules/school/SchoolStructureView';
import { SchoolSettingsView } from './modules/school/SchoolSettingsView';
import { StudentsView } from './modules/students/StudentsView';
import { ParentsView } from './modules/students/ParentsView';
import { StaffView } from './modules/staff/StaffView';
import { AttendanceView } from './modules/academics/AttendanceView';
import { ExamsGradesView } from './modules/academics/ExamsGradesView';
import { HomeworkView } from './modules/academics/HomeworkView';
import { SchedulesView } from './modules/academics/SchedulesView';
import { BehaviorView } from './modules/academics/BehaviorView';
import { FinanceView } from './modules/finance/FinanceView';
import { CommunicationsView } from './modules/communications/CommunicationsView';
import { DocumentsView } from './modules/documents/DocumentsView';
import { ReportsExcelView } from './modules/reports/ReportsExcelView';
import { GlobalSearchView } from './modules/admin/GlobalSearchView';
import { SecurityAdminView } from './modules/admin/SecurityAdminView';
import { PwaSettingsView } from './modules/app/PwaSettingsView';
import { IOSInstallGuideModal } from './components/layout/IOSInstallGuideModal';
import { Student360Modal } from './components/students/Student360Modal';

function MainRouter() {
  const { user, activeNav, toast } = useApp();

  const renderSection = () => {
    switch (activeNav) {
      case 'dashboard':
        return <DashboardView />;
      case 'school_structure':
        return <SchoolStructureView />;
      case 'students':
        return <StudentsView />;
      case 'parents':
        return <ParentsView />;
      case 'staff':
        return <StaffView />;
      case 'attendance':
        return <AttendanceView />;
      case 'exams':
        return <ExamsGradesView />;
      case 'homework':
        return <HomeworkView />;
      case 'schedules':
        return <SchedulesView />;
      case 'behavior':
        return <BehaviorView />;
      case 'finance':
        return <FinanceView />;
      case 'communications':
        return <CommunicationsView />;
      case 'documents':
        return <DocumentsView />;
      case 'reports_excel':
        return <ReportsExcelView />;
      case 'search':
        return <GlobalSearchView />;
      case 'security_admin':
        return <SecurityAdminView />;
      case 'settings':
        return <SchoolSettingsView />;
      case 'app_pwa':
        return <PwaSettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      {toast && (
        <div
          className={`no-print fixed bottom-5 end-5 z-50 px-4 py-3 rounded-2xl text-xs font-semibold border shadow-xl ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}
        >
          {toast.message}
        </div>
      )}

      {!user || user.mustChangePassword === 1 ? (
        <AuthView />
      ) : (
        <>
          <AppShell>{renderSection()}</AppShell>
          <Student360Modal />
        </>
      )}
      <IOSInstallGuideModal />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}
