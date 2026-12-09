import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom';

import Layout from '../components/layout/Layout';
import Inicio from '../pages/Inicio';
import Dashboard from '../pages/Dashboard';
import Login from '../pages/Login';
import ModuloInterno from '../pages/ModuloInterno';
import { AuthProvider } from '../auth/AuthContext';
import { useAuth } from '../auth/useAuth';
import { WorkspaceProvider } from '../workflow/WorkspaceProvider';

function LandingRoute() {
  const navigate = useNavigate();

  return (
    <Inicio onEntrar={() => navigate('/login')} />
  );
}

function RotaProtegida({ children }) {
  const { estaAutenticado } = useAuth();
  return estaAutenticado ? children : <Navigate to="/login" replace />;
}

function ModuloRota() {
  const { modulo } = useParams();
  const { perfil } = useAuth();
  const permitidos = {
    administrador: ['desafios', 'propostas', 'avaliacoes', 'projetos', 'equipes', 'etapas', 'entregas', 'pessoas', 'consultas'],
    representante: ['desafios', 'propostas', 'projetos', 'consultas'],
    professor: ['equipes', 'projetos', 'etapas', 'entregas', 'consultas'],
    estudante: ['desafios', 'propostas', 'equipes', 'projetos', 'etapas', 'entregas'],
  };
  const modulosPermitidos = permitidos[perfil?.id] || [];
  if (!modulosPermitidos.includes(modulo)) {
    return <Navigate to="/app/dashboard" replace />;
  }
  return <ModuloInterno key={modulo} modulo={modulo} />;
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingRoute />} />
          <Route path="/login" element={<Login />} />

          <Route
            path="/app"
            element={
              <RotaProtegida>
                <WorkspaceProvider>
                  <Layout />
                </WorkspaceProvider>
              </RotaProtegida>
            }
          >
            <Route index element={<Navigate to="/app/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path=":modulo" element={<ModuloRota />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default AppRoutes;
