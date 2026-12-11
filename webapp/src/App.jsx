import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import Dashboard from './pages/Dashboard';
import Curriculos from './pages/Curriculos';
import Robo from './pages/Robo';
import Candidaturas from './pages/Candidaturas';
import PortfolioPublico from './pages/PortfolioPublico';
import Login from './pages/Login';
import Layout from './components/Layout';
import { getAuthToken, getUserEmail } from './services/apiClient';

function PrivateRoute({ children }) {
  const user = getUserEmail();
  const token = getAuthToken();
  return user && token ? children : <Navigate to="/login" />;
}

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/p/:slug" element={<PortfolioPublico />} />
        <Route path="/app" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Dashboard />} />
          <Route path="curriculos" element={<Curriculos />} />
          <Route path="robo" element={<Robo />} />
          <Route path="candidaturas" element={<Candidaturas />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
