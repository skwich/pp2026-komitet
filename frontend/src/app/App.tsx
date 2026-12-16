import { Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "../pages/LoginPage";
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
import FundraisingEstimatePage from "../pages/FundraisingEstimatePage";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/registration" element={<RegistrationPage/>} />
      <Route path="/my-children" element={<MyChildrenPage/>} />
      <Route path="/section-selection" element={<SectionSelectionPage/>} />
      <Route path="/groups" element={<GroupSelectionPage />} />
      <Route path="/groups/:groupId" element={<GroupEditPage />} />
      <Route path="/fundraisings" element={<FundraisingsPage/>} />
      <Route path="/fundraisings/new" element={<NewFundraiserPage />} />
      <Route path="/fundraisings/:fundraiserId/participants" element={<ParticipantList />} />
      <Route
        path="/fundraisings/:fundraiserId/participants/:participantId"
        element={<ParticipantCardPage />}
      />
      <Route path="/fundraisings/:id" element={<FundraisingCardPage />} />
      <Route path="/fundraisings/:id/estimate" element={<FundraisingEstimatePage />} />
    </Routes>
  );
}

export default App;
