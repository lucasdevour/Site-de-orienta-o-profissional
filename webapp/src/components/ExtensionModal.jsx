import { useState, useEffect } from 'react';
import { X, Download, Puzzle, Smartphone, Copy, CheckCircle2, Monitor } from 'lucide-react';
import { BACKEND_URL, authFetch, getUserEmail } from '../services/apiClient';

export default function ExtensionModal({ open, onClose }) {
  const [aba, setAba] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'pc'));
  const [curriculo, setCurriculo] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [copiadoCampo, setCopiadoCampo] = useState('');

  useEffect(() => {
    if (!open) return;
    const email = getUserEmail();
    if (!email) {
      setCurriculo(null);
      return;
    }
    let ativo = true;
    setCarregando(true);
    authFetch(`/curriculo/${encodeURIComponent(email)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (ativo && data) setCurriculo(data);
      })
      .catch(() => {})
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [open]);

  if (!open) return null;

  const copiar = async (chave, valor) => {
    if (!valor) return;
    try {
      await navigator.clipboard.writeText(valor);
      setCopiadoCampo(chave);
      setTimeout(() => setCopiadoCampo(''), 2000);
    } catch {
      // Fallback para navegadores mobile mais restritos
      const ta = document.createElement('textarea');
      ta.value = valor;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiadoCampo(chave);
      setTimeout(() => setCopiadoCampo(''), 2000);
    }
  };

  const exp1Texto = curriculo && (curriculo.cargo1 || curriculo.empresa1 || curriculo.funcoes1)
    ? `${curriculo.cargo1 || ''} - ${curriculo.empresa1 || ''} (${curriculo.periodo1 || ''})\n${curriculo.funcoes1 || ''}`.trim()
    : '';

  const blocosCopia = curriculo ? [
    { id: 'nome', label: 'Nome Completo', valor: curriculo.nome || '' },
    { id: 'email', label: 'E-mail', valor: curriculo.email || getUserEmail() || '' },
    { id: 'tel1', label: 'Telefone / WhatsApp', valor: curriculo.tel1 || '' },
    { id: 'local', label: 'Cidade / UF', valor: [curriculo.cidade, curriculo.estado].filter(Boolean).join(' - ') },
    { id: 'linkedin', label: 'LinkedIn / Portfólio', valor: curriculo.linkedin || '' },
    { id: 'objetivo', label: 'Objetivo / Cargo', valor: curriculo.objetivo || '' },
    { id: 'resumo', label: 'Resumo Profissional (ATS)', valor: curriculo.resumo || '' },
    { id: 'exp1', label: 'Experiência 1 Completa', valor: exp1Texto },
    { id: 'habilidades', label: 'Competências / Adicionais', valor: curriculo.habilidades || curriculo.adicionais || '' }
  ].filter((b) => b.valor.trim().length > 0) : [];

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
          maxWidth: '560px',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '1.5rem',
          border: '1px solid var(--border-color)',
          background: 'var(--bg-card)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Puzzle size={20} color="#60a5fa" aria-hidden="true" />
            <h2 id="ext-modal-title" style={{ fontSize: '1.12rem', margin: 0 }}>
              Auto-Preenchimento (PC e Celular)
            </h2>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '5px 8px' }} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        {/* Seletor Computador vs Celular */}
        <div className="tab-bar" style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            className={`tab-btn ${aba === 'pc' ? 'active' : ''}`}
            onClick={() => setAba('pc')}
          >
            <Monitor size={14} /> Computador (Extensão Chrome)
          </button>
          <button
            type="button"
            className={`tab-btn ${aba === 'mobile' ? 'active' : ''}`}
            onClick={() => setAba('mobile')}
          >
            <Smartphone size={14} /> Celular (Cópia Rápida 1 Toque)
          </button>
        </div>

        {aba === 'pc' ? (
          <>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: '1rem' }}>
              No computador, a extensão preenche automaticamente os campos da Gupy, LinkedIn, Sólides e Vagas.com com os dados do seu currículo salvo, para você revisar antes de enviar.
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
              fontSize: '0.83rem',
              color: 'var(--text-primary)'
            }}>
              <div>
                <strong>1. Baixe e extraia o pacote:</strong> baixe <code>carreira-ia-extensao-chrome.zip</code> e descompacte em uma pasta no computador.
              </div>
              <div>
                <strong>2. Abra as extensões do Chrome:</strong> acesse <code>chrome://extensions</code> e ative o <strong>Modo do desenvolvedor</strong> (canto superior direito).
              </div>
              <div>
                <strong>3. Carregue a extensão:</strong> clique em <strong>Carregar sem compactação</strong>, selecione a pasta <code>carreira-ia-extensao</code> e entre com o mesmo e-mail e senha do site.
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
          </>
        ) : (
          <div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '0.9rem' }}>
              No celular (Android/iPhone), o Chrome não suporta extensões. Use os botões abaixo para copiar cada bloco com 1 toque e colar direto na vaga da Gupy ou LinkedIn:
            </p>

            {carregando ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Carregando seus dados salvos...</p>
            ) : blocosCopia.length === 0 ? (
              <div style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px',
                padding: '1rem',
                fontSize: '0.84rem',
                color: 'var(--text-secondary)'
              }}>
                Entre na sua conta e salve seu currículo na aba <strong>Meu Currículo</strong> para liberar seus botões de cópia rápida aqui.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {blocosCopia.map((item) => {
                  const copiado = copiadoCampo === item.id;
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '8px',
                        padding: '0.6rem 0.85rem'
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                          {item.label}
                        </div>
                        <div style={{
                          fontSize: '0.83rem',
                          color: 'var(--text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {item.valor}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copiar(item.id, item.valor)}
                        className={copiado ? 'btn-emerald' : 'btn-secondary'}
                        style={{ padding: '6px 10px', fontSize: '0.78rem', flexShrink: 0 }}
                      >
                        {copiado ? <><CheckCircle2 size={14} /> Copiado</> : <><Copy size={14} /> Copiar</>}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
