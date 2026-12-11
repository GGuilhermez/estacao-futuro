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
import GestaoUsuarios from '../pages/GestaoUsuarios';
import ModuloInterno from '../pages/ModuloInterno';
import Secretarias from '../pages/Secretarias';
import Desafios from '../pages/Desafios';
import Equipes from '../pages/Equipes';
import Propostas from '../pages/Propostas';
import Projetos from '../pages/Projetos';
import Avaliacoes from '../pages/Avaliacoes';
import ProjectWorkflow from '../pages/ProjectWorkflow';
import Consultas from '../pages/Consultas';
import { AuthProvider } from '../auth/AuthContext';
import { useAuth } from '../auth/useAuth';
import { MODULOS_POR_PERFIL } from '../auth/perfis';
import { WorkspaceProvider } from '../workflow/WorkspaceProvider';

function LandingRoute() {
  const navigate = useNavigate();

  return (
    <Inicio onEntrar={() => navigate('/login')} />
  );
}

function RotaProtegida({ children }) {
  const { estaAutenticado, carregando } = useAuth();
  if (carregando) {
    return <p role="status">Verificando sessão...</p>;
  }
  return estaAutenticado ? children : <Navigate to="/login" replace />;
}

function ModuloRota() {
  const { modulo } = useParams();
  const { perfil } = useAuth();
  const modulosPermitidos = MODULOS_POR_PERFIL[perfil?.id] || [];
  if (!modulosPermitidos.includes(modulo)) {
    return <Navigate to="/app/dashboard" replace />;
  }
  if (modulo === 'pessoas') {
    return <GestaoUsuarios key={modulo} />;
  }
  if (modulo === 'secretarias') {
    return <Secretarias key={modulo} />;
  }
  if (modulo === 'desafios') {
    return <Desafios key={modulo} />;
  }
  if (modulo === 'equipes') {
    return <Equipes key={modulo} />;
  }
  if (modulo === 'propostas') {
    return <Propostas key={modulo} />;
  }
  if (modulo === 'projetos') {
    return <Projetos key={modulo} />;
  }
  if (modulo === 'avaliacoes') {
    return <Avaliacoes key={modulo} />;
  }
  if (['etapas', 'entregas'].includes(modulo)) {
    return <ProjectWorkflow key={modulo} modulo={modulo} />;
  }
  if (modulo === 'consultas') {
    return <Consultas key={modulo} />;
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
