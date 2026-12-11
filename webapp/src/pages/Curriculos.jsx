import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Download, Globe, ExternalLink, Copy, CheckCircle2, Loader2 } from 'lucide-react';
import Stepper from '../components/Stepper';
import ExtensionModal from '../components/ExtensionModal';
import { authFetch, getUserEmail } from '../services/apiClient';
import { publicarPortfolioAPI } from '../services/aiService';

export default function Curriculos() {
  const [publicando, setPublicando] = useState(false);
  const [linkPortfolio, setLinkPortfolio] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [extOpen, setExtOpen] = useState(false);

  const handlePublicarPortfolio = async () => {
    setPublicando(true);
    try {
      const email = getUserEmail();
      let curriculo = {};
      if (email) {
        const res = await authFetch(`/curriculo/${encodeURIComponent(email)}`);
        if (res.ok) curriculo = await res.json();
      }
      const pub = await publicarPortfolioAPI(curriculo);
      const urlCompleta = `${window.location.origin}${pub.url_relativa}`;
      setLinkPortfolio(urlCompleta);
    } catch (err) {
      alert(err.message);
    } finally {
      setPublicando(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1320px', margin: '0 auto', paddingBottom: '2.5rem' }}>
      {/* Barra Única Compacta de Ações */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.25rem',
        paddingBottom: '1rem',
        borderBottom: '1px solid var(--border-color)'
      }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 700, color: '#fafafa', marginBottom: '0.2rem' }}>
            Meu Currículo &amp; Prévia A4
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Edite seu currículo base vendo a folha A4 ao vivo e exporte em PDF, Word ou Link Público.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" onClick={handlePublicarPortfolio} disabled={publicando} className="btn-emerald">
            {publicando ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Globe size={15} aria-hidden="true" />}
            {publicando ? 'Publicando...' : 'Publicar Portfólio'}
          </button>
          <button
            type="button"
            onClick={() => setExtOpen(true)}
            className="btn-secondary"
          >
            <Download size={15} aria-hidden="true" /> Auto-Preencher (PC / Celular)
          </button>
          <Link to="/app/robo" className="btn-secondary" style={{ textDecoration: 'none' }}>
            <Briefcase size={15} aria-hidden="true" /> Vagas &amp; Match
          </Link>
        </div>
      </div>

      {linkPortfolio && (
        <div className="glass-panel animate-slide-up" style={{
          padding: '0.85rem 1.15rem',
          marginBottom: '1.25rem',
          border: '1px solid rgba(16, 185, 129, 0.4)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ fontSize: '0.86rem' }}>
            <strong style={{ color: '#6ee7b7' }}>Portfólio publicado (LGPD-safe):</strong>{' '}
            <a href={linkPortfolio} target="_blank" rel="noopener noreferrer" style={{ color: '#93c5fd', wordBreak: 'break-all' }}>
              {linkPortfolio}
            </a>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                navigator.clipboard.writeText(linkPortfolio);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2000);
              }}
              style={{ padding: '6px 12px', minHeight: '34px', fontSize: '0.8rem' }}
            >
              {copiado ? <><CheckCircle2 size={14} /> Copiado</> : <><Copy size={14} /> Copiar</>}
            </button>
            <a href={linkPortfolio} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ textDecoration: 'none', padding: '6px 12px', minHeight: '34px', fontSize: '0.8rem' }}>
              Abrir <ExternalLink size={14} />
            </a>
          </div>
        </div>
      )}

      <Stepper />
      <ExtensionModal open={extOpen} onClose={() => setExtOpen(false)} />
    </div>
  );
}
