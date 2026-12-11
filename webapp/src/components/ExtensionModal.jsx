import { X, Download, Puzzle } from 'lucide-react';
import { BACKEND_URL } from '../services/apiClient';

export default function ExtensionModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ext-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
    >
      <div
        className="glass-panel animate-slide-up"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          padding: '1.5rem',
          border: '1px solid var(--border-color)',
          background: 'var(--bg-card)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Puzzle size={20} color="#60a5fa" aria-hidden="true" />
            <h2 id="ext-modal-title" style={{ fontSize: '1.15rem', margin: 0 }}>
              Extensão Chrome — Auto-Preenchimento
            </h2>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '5px 8px' }} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: '1rem' }}>
          Preencha formulários da Gupy, LinkedIn, Sólides e Vagas.com usando os dados do seu currículo salvo no Carreira IA, sempre com revisão humana antes do envio.
        </p>

        <div style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '10px',
          padding: '1rem',
          marginBottom: '1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem',
          fontSize: '0.84rem',
          color: 'var(--text-primary)'
        }}>
          <div>
            <strong>1. Baixe e extraia o pacote:</strong> clique no botão abaixo para baixar o arquivo <code>carreira-ia-extensao-chrome.zip</code> e descompacte-o em uma pasta no seu computador.
          </div>
          <div>
            <strong>2. Abra as extensões do Chrome:</strong> acesse <code>chrome://extensions</code> na barra de endereços e ative o <strong>Modo do desenvolvedor</strong> (canto superior direito).
          </div>
          <div>
            <strong>3. Carregue a extensão:</strong> clique em <strong>Carregar sem compactação</strong> e selecione a pasta extraída <code>carreira-ia-extensao</code>. Depois, faça login na extensão com o mesmo e-mail e senha da sua conta aqui do site.
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Fechar
          </button>
          <a
            href={`${BACKEND_URL}/extensao-chrome.zip`}
            download="carreira-ia-extensao-chrome.zip"
            className="btn-emerald"
            style={{ textDecoration: 'none' }}
          >
            <Download size={16} aria-hidden="true" /> Baixar Extensão (.ZIP)
          </a>
        </div>
      </div>
    </div>
  );
}
