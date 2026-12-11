import { Link } from 'react-router-dom';
import { Sparkles, Briefcase, Chrome, Download } from 'lucide-react';
import Stepper from '../components/Stepper';
import { BACKEND_URL } from '../services/apiClient';

export default function Curriculos() {
  return (
    <div className="animate-fade-in" style={{ maxWidth: '1320px', margin: '0 auto', paddingBottom: '2.5rem' }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.25rem',
        padding: '1.35rem 1.5rem',
        borderRadius: 'var(--radius-lg)',
        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.14), rgba(17, 24, 39, 0.85))',
        border: '1px solid rgba(99, 102, 241, 0.3)',
      }}>
        <div>
          <span className="badge badge-primary" style={{ marginBottom: '0.45rem' }}>
            <Sparkles size={13} /> Passo a Passo + Otimização IA + Live Preview A4
          </span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 800, marginBottom: '0.25rem' }}>
            Construtor de Currículo Base (ATS Brasil)
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Monte seu currículo principal com pré-visualização A4 ao vivo e exporte em PDF ou Word. Para versões sob medida por vaga, acesse Vagas & Match.
          </p>
        </div>
        <Link to="/app/robo" className="btn-secondary" style={{ textDecoration: 'none' }}>
          <Briefcase size={16} /> Ir para Vagas & Match
        </Link>
      </div>

      {/* Extensão Chrome Assistiva (Auto-Preencher Gupy / LinkedIn com Revisão Humana) */}
      <div className="glass-panel" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        padding: '1rem 1.35rem',
        marginBottom: '1.5rem',
        border: '1px solid rgba(59, 130, 246, 0.25)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(59,130,246,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa', flexShrink: 0 }}>
            <Chrome size={22} />
          </div>
          <div>
            <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
              Extensão Chrome Assistiva — Auto-Preenchimento Seguro (Gupy, Sólides & LinkedIn)
            </strong>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Baixe o pacote, extraia e carregue em <code>chrome://extensions</code> (Modo Desenvolvedor → Carregar sem compactação) para preencher formulários com 1 clique e revisar antes de enviar.
            </p>
          </div>
        </div>
        <a
          href={`${BACKEND_URL}/extensao-chrome.zip`}
          download="carreira-ia-extensao-chrome.zip"
          className="btn-secondary"
          style={{ textDecoration: 'none', fontSize: '0.84rem' }}
        >
          <Download size={16} /> Baixar Extensão (.ZIP)
        </a>
      </div>

      <Stepper />
    </div>
  );
}
