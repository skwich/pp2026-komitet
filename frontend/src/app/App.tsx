import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import LoginPage from "../pages/LoginPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import RegistrationPage from "../pages/RegistrationPage";
import MyChildrenPage from "../pages/MyChildren";
import SectionSelectionPage from "../pages/SectionSelectionPage";
import GroupEditPage from "../pages/GroupEditPage";
import GroupSelectionPage from "../pages/GroupSelectionPage";
import FundraisingsPage from "../pages/FundraisingsPage";
import NewFundraiserPage from "../pages/NewFundraiserPage";
import ParticipantList from "../pages/ParticipantList";
import ParticipantCardPage from "../pages/ParticipantCardPage";
import FundraisingCardPage from "../pages/FundraisingCard";
import PersonalFamilyAccountPage from "../pages/PersonalFamilyAccountPage";
import ParentFundraisingReportPage from "../pages/ParentFundraisingReportPage";
import ExpenseJournalPage from "../pages/ExpenseJournal";
import FundraisingEstimatePage from "../pages/FundraisingEstimatePage";
import FundraisingReportPage from "../pages/FundraisingReportPage";
import NotificationsPage from "../pages/NotificationsPage";
import AccountMenu from "../shared/components/AccountMenu";

function MainLayout() {
  return (
    <>
      <AccountMenu />
      <Outlet />
    </>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/registration" element={<RegistrationPage />} />
      <Route element={<MainLayout />}>
        <Route path="/my-children" element={<MyChildrenPage />} />
        <Route path="/section-selection" element={<SectionSelectionPage />} />
        <Route path="/groups" element={<GroupSelectionPage />} />
        <Route path="/groups/:groupId" element={<GroupEditPage />} />
        <Route path="/fundraisings" element={<FundraisingsPage />} />
        <Route path="/fundraisings/new" element={<NewFundraiserPage />} />
        <Route path="/fundraisings/:fundraiserId/participants" element={<ParticipantList />} />
        <Route
          path="/fundraisings/:fundraiserId/participants/:participantId"
          element={<ParticipantCardPage />}
        />
        <Route path="/fundraisings/:id/estimate" element={<FundraisingEstimatePage />} />
        <Route path="/fundraisings/:id/expenses" element={<ExpenseJournalPage />} />
        <Route path="/fundraisings/:id/report" element={<FundraisingReportPage />} />
        <Route path="/fundraisings/:id" element={<FundraisingCardPage />} />
        <Route path="/personal-family-account" element={<PersonalFamilyAccountPage />} />
        <Route path="/personal-family-account/report" element={<ParentFundraisingReportPage />} />
        <Route path="/personal-family-account/report/:id" element={<ParentFundraisingReportPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
      </Route>
    </Routes>
  );
}

export default App;
