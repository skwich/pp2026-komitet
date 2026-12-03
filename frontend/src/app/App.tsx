import { Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "../pages/LoginPage";
import RegistrationPage from "../pages/RegistrationPage";
import MyChildrenPage from "../pages/MyChildren";
import SectionSelectionPage from "../pages/SectionSelectionPage";
import GroupEditPage from "../pages/GroupEditPage";
import GroupSelectionPage from "../pages/GroupSelectionPage";
import FundraisingsPage from "../pages/FundraisingsPage";
import NewFundraiserPage from "../pages/NewFundraiserPage";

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
    </Routes>
  );
}

export default App;
