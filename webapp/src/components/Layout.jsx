import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, FileText, Target, LayoutDashboard, Sparkles, Kanban, Globe } from 'lucide-react';
import { clearAuthSession, getUserEmail } from '../services/apiClient';

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const email = getUserEmail();

  const handleLogout = () => {
    clearAuthSession();
    navigate('/login');
  };

  const isActive = (path) => {
    return location.pathname === path ? 'active' : '';
  };

  return (
    <div className="app-layout">
      <a href="#app-main" className="skip-link">Pular para o conteúdo</a>
      {/* Sidebar (Desktop) / Bottom Dock (Mobile) */}
      <nav aria-label="Menu principal" className="bottom-dock glass-panel" style={{ borderRadius: 0 }}>
        <div className="sidebar-brand">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff'
            }}>
              <Sparkles size={16} aria-hidden="true" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.08rem', lineHeight: 1.1, color: '#fafafa' }}>Carreira IA</h2>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Studio de Empregabilidade
              </span>
            </div>
          </div>
          {email && (
            <div style={{
              marginTop: '0.5rem',
              padding: '5px 8px',
              background: '#141418',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              fontSize: '0.73rem',
              color: 'var(--text-secondary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {email}
            </div>
          )}
        </div>

        <button
          className={`dock-item ${isActive('/app')}`}
          onClick={() => navigate('/app')}
        >
          <LayoutDashboard size={20} aria-hidden="true" />
          <span>Visão Geral</span>
        </button>

        <button
          className={`dock-item ${isActive('/app/curriculos')}`}
          onClick={() => navigate('/app/curriculos')}
        >
          <FileText size={20} aria-hidden="true" />
          <span>Meu Currículo</span>
        </button>

        <button
          className={`dock-item ${isActive('/app/robo')}`}
          onClick={() => navigate('/app/robo')}
        >
          <Target size={20} aria-hidden="true" />
          <span>Vagas &amp; Estúdio IA</span>
        </button>

        <button
          className={`dock-item ${isActive('/app/candidaturas')}`}
          onClick={() => navigate('/app/candidaturas')}
        >
          <Kanban size={20} aria-hidden="true" />
          <span>Candidaturas</span>
        </button>

        <div style={{ flex: 1 }} className="spacer-desktop"></div>

        <button
          className="dock-item"
          onClick={() => navigate('/')}
          style={{ color: 'var(--text-secondary)' }}
        >
          <Globe size={19} aria-hidden="true" />
          <span>Página Pública</span>
        </button>

        <button
          className="dock-item"
          onClick={handleLogout}
          style={{ color: '#fb7185' }}
        >
          <LogOut size={20} aria-hidden="true" />
          <span>Sair</span>
        </button>
      </nav>

      {/* Main Content Area */}
      <main id="app-main" tabIndex={-1} className="app-content animate-fade-in">
        <Outlet />
      </main>
    </div>
  );
}
