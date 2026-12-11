import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MapPin, Briefcase, GraduationCap, Award, Languages, ExternalLink, Printer, Sparkles, Loader2 } from 'lucide-react';
import { BACKEND_URL } from '../services/apiClient';

export default function PortfolioPublico() {
  const { slug } = useParams();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const carregar = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/portfolio/${encodeURIComponent(slug)}`);
        if (!res.ok) {
          setErro(true);
        } else {
          const json = await res.json();
          setDados(json.dados || {});
        }
      } catch {
        setErro(true);
      } finally {
        setLoading(false);
      }
    };
    carregar();
  }, [slug]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '12px' }}>
        <Loader2 size={36} className="animate-spin" style={{ color: 'var(--primary-color)' }} />
        <p style={{ color: 'var(--text-secondary)' }}>Carregando portfólio profissional...</p>
      </div>
    );
  }

  if (erro || !dados) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '14px', padding: '2rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.8rem' }}>Portfólio não encontrado</h1>
        <p style={{ color: 'var(--text-secondary)' }}>Este link pode ter sido removido ou ainda não foi publicado.</p>
        <Link to="/" className="btn-secondary" style={{ textDecoration: 'none' }}>Conhecer o Carreira IA</Link>
      </div>
    );
  }

  const skills = (dados.habilidades || '').split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '2.5rem 1.25rem 4rem' }}>
      <div className="glass-panel animate-fade-in" style={{ padding: '2.25rem', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
        {/* Topo */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1.5rem', marginBottom: '1.5rem' }}>
          <div>
            <span className="badge badge-blue" style={{ marginBottom: '0.5rem' }}>
              <Sparkles size={12} /> PORTFÓLIO & CURRÍCULO ONLINE
            </span>
            <h1 style={{ fontSize: '2.1rem', color: '#fff', marginBottom: '0.35rem' }}>{dados.nome || 'Profissional'}</h1>
            {dados.objetivo && (
              <p style={{ fontSize: '1.1rem', color: '#60a5fa', fontWeight: 600, marginBottom: '0.5rem' }}>{dados.objetivo}</p>
            )}
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {(dados.cidade || dados.estado) && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <MapPin size={14} /> {[dados.cidade, dados.estado].filter(Boolean).join(' - ')}
                </span>
              )}
              {dados.linkedin && (
                <a
                  href={dados.linkedin.startsWith('http') ? dados.linkedin : `https://${dados.linkedin}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#34d399', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
                >
                  LinkedIn / Portfólio <ExternalLink size={13} />
                </a>
              )}
            </div>
          </div>

          <button type="button" className="secondary" onClick={() => window.print()} style={{ padding: '8px 14px', fontSize: '0.84rem' }}>
            <Printer size={15} /> Imprimir / Salvar PDF
          </button>
        </div>

        {/* Resumo */}
        {dados.resumo && (
          <div style={{ marginBottom: '1.75rem' }}>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.6rem', color: '#fff' }}>Sobre Mim</h2>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.95rem', whiteSpace: 'pre-wrap' }}>{dados.resumo}</p>
          </div>
        )}

        {/* Competências */}
        {skills.length > 0 && (
          <div style={{ marginBottom: '1.75rem' }}>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.7rem', color: '#fff' }}>Competências & Ferramentas</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {skills.map((sk, idx) => (
                <span key={idx} className="badge badge-purple" style={{ padding: '6px 12px', fontSize: '0.82rem' }}>{sk}</span>
              ))}
            </div>
          </div>
        )}

        {/* Experiências */}
        {(dados.empresa1 || dados.cargo1 || dados.empresa2 || dados.cargo2 || dados.empresa3 || dados.cargo3) && (
          <div style={{ marginBottom: '1.75rem' }}>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.9rem', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Briefcase size={18} color="#60a5fa" /> Experiência Profissional
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {[1, 2, 3].map((idx) => {
                const emp = dados[`empresa${idx}`];
                const car = dados[`cargo${idx}`];
                const per = dados[`periodo${idx}`];
                const func = dados[`funcoes${idx}`];
                if (!emp && !car && !func) return null;
                return (
                  <div key={idx} style={{ background: 'rgba(7, 11, 20, 0.55)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.15rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '4px' }}>
                      <strong style={{ color: '#fff', fontSize: '1rem' }}>{car || emp}</strong>
                      {per && <span className="badge badge-blue" style={{ fontSize: '0.74rem' }}>{per}</span>}
                    </div>
                    {emp && car && <div style={{ color: '#34d399', fontSize: '0.86rem', fontWeight: 600, marginBottom: '6px' }}>{emp}</div>}
                    {func && <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{func}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Formação, Cursos e Idiomas */}
        <div className="grid-2" style={{ gap: '1rem' }}>
          {dados.formacao && (
            <div style={{ background: 'rgba(7, 11, 20, 0.5)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '0.98rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '6px', color: '#fff' }}>
                <GraduationCap size={16} color="#60a5fa" /> Formação Acadêmica
              </h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{dados.formacao}</p>
            </div>
          )}
          {dados.cursos && (
            <div style={{ background: 'rgba(7, 11, 20, 0.5)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '0.98rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '6px', color: '#fff' }}>
                <Award size={16} color="#34d399" /> Cursos & Certificações
              </h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{dados.cursos}</p>
            </div>
          )}
          {dados.idiomas && (
            <div style={{ background: 'rgba(7, 11, 20, 0.5)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '0.98rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '6px', color: '#fff' }}>
                <Languages size={16} color="#c084fc" /> Idiomas
              </h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{dados.idiomas}</p>
            </div>
          )}
        </div>

        <div style={{ marginTop: '2rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Portfólio gerado com privacidade LGPD via <Link to="/" style={{ color: '#60a5fa', textDecoration: 'none', fontWeight: 600 }}>Carreira IA</Link>
        </div>
      </div>
    </div>
  );
}
