import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Kanban, Plus, Trash2, ExternalLink, Loader2, Briefcase,
  CheckCircle2, Clock, Award, Bookmark, Sparkles, FileText, FileDown
} from 'lucide-react';
import { authFetch } from '../services/apiClient';
import { exportToPDF, exportToWord } from '../services/exportService';

const COLUNAS = [
  { id: 'salva', titulo: 'Salvas p/ Analisar', cor: '#60a5fa', icon: Bookmark },
  { id: 'aplicada', titulo: 'Currículo Enviado', cor: '#c084fc', icon: Clock },
  { id: 'entrevista', titulo: 'Em Entrevista', cor: '#fbbf24', icon: Sparkles },
  { id: 'oferta', titulo: 'Proposta / Aprovado', cor: '#34d399', icon: Award },
];

export default function Candidaturas() {
  const [abaAtiva, setAbaAtiva] = useState('kanban'); // 'kanban' | 'historico'
  const [lista, setLista] = useState([]);
  const [adaptados, setAdaptados] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [nova, setNova] = useState({
    titulo: '',
    empresa: '',
    cidade: '',
    plataforma: 'Gupy',
    link: '',
    match_score: 80,
    status: 'salva',
    notas: ''
  });

  const carregar = async () => {
    setLoading(true);
    try {
      const [resKanban, resAdapt] = await Promise.all([
        authFetch('/candidaturas'),
        authFetch('/curriculos-adaptados').catch(() => null)
      ]);
      if (resKanban.ok) {
        const data = await resKanban.json();
        setLista(data.candidaturas || []);
      }
      if (resAdapt && resAdapt.ok) {
        const dataAdapt = await resAdapt.json();
        setAdaptados(dataAdapt.itens || []);
      }
    } catch (e) {
      console.error('Erro ao carregar candidaturas:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregar();
  }, []);

  const adicionar = async (e) => {
    e.preventDefault();
    if (!nova.titulo.trim()) return;
    try {
      const res = await authFetch('/candidaturas', {
        method: 'POST',
        body: JSON.stringify(nova)
      });
      if (res.ok) {
        setNova({ titulo: '', empresa: '', cidade: '', plataforma: 'Gupy', link: '', match_score: 80, status: 'salva', notas: '' });
        setMostrarForm(false);
        await carregar();
      }
    } catch (err) {
      console.error('Erro ao adicionar:', err);
    }
  };

  const moverStatus = async (id, novoStatus) => {
    setLista((prev) => prev.map((c) => (c.id === id ? { ...c, status: novoStatus } : c)));
    try {
      await authFetch(`/candidaturas/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: novoStatus })
      });
    } catch (err) {
      console.error('Erro ao mover status:', err);
    }
  };

  const atualizarNotas = async (id, notas) => {
    try {
      await authFetch(`/candidaturas/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notas })
      });
    } catch (err) {
      console.error('Erro ao salvar notas:', err);
    }
  };

  const remover = async (id) => {
    setLista((prev) => prev.filter((c) => c.id !== id));
    try {
      await authFetch(`/candidaturas/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Erro ao remover:', err);
    }
  };

  const removerAdaptado = async (id) => {
    setAdaptados((prev) => prev.filter((a) => a.id !== id));
    try {
      await authFetch(`/curriculos-adaptados/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Erro ao remover versão:', err);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <Loader2 size={36} className="animate-spin" style={{ color: 'var(--primary-color)', marginBottom: '1rem' }} />
        <p style={{ color: 'var(--text-secondary)' }}>Carregando seu painel de candidaturas...</p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1220px', margin: '0 auto', paddingBottom: '3rem' }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.25rem'
      }}>
        <div>
          <span className="badge badge-purple" style={{ marginBottom: '0.45rem' }}>
            <Kanban size={14} aria-hidden="true" /> RASTREADOR &amp; HISTÓRICO DE VERSÕES
          </span>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800 }}>Candidaturas &amp; Currículos Salvos</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Gerencie seu funil na Gupy/LinkedIn e reexporte qualquer currículo personalizado gerado pela IA.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/app/robo" className="btn-secondary" style={{ textDecoration: 'none' }}>
            <Briefcase size={16} aria-hidden="true" /> Buscar Mais Vagas
          </Link>
          {abaAtiva === 'kanban' && (
            <button type="button" onClick={() => setMostrarForm(!mostrarForm)} className="btn-emerald">
              <Plus size={16} aria-hidden="true" /> Adicionar Vaga Manual
            </button>
          )}
        </div>
      </div>

      <div className="tab-bar" role="tablist">
        <button type="button" role="tab" aria-selected={abaAtiva === 'kanban'} className={`tab-btn ${abaAtiva === 'kanban' ? 'active' : ''}`} onClick={() => setAbaAtiva('kanban')}>
          <Kanban size={16} aria-hidden="true" /> 1. Quadro Kanban ({lista.length})
        </button>
        <button type="button" role="tab" aria-selected={abaAtiva === 'historico'} className={`tab-btn ${abaAtiva === 'historico' ? 'active' : ''}`} onClick={() => setAbaAtiva('historico')}>
          <FileText size={16} aria-hidden="true" /> 2. Currículos Sob Medida Salvos ({adaptados.length})
        </button>
      </div>

      {abaAtiva === 'kanban' ? (
        <>
          {mostrarForm && (
            <form onSubmit={adicionar} className="glass-panel animate-slide-up" style={{ padding: '1.5rem', marginBottom: '1.75rem' }}>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '1rem', color: '#fff' }}>Registrar Nova Candidatura</h2>
              <div className="grid-3">
                <div className="input-group">
                  <label>Cargo da Vaga</label>
                  <input type="text" required value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} placeholder="Ex: Analista Financeiro" />
                </div>
                <div className="input-group">
                  <label>Empresa</label>
                  <input type="text" value={nova.empresa} onChange={(e) => setNova({ ...nova, empresa: e.target.value })} placeholder="Ex: Magazine Luiza" />
                </div>
                <div className="input-group">
                  <label>Plataforma</label>
                  <select value={nova.plataforma} onChange={(e) => setNova({ ...nova, plataforma: e.target.value })}>
                    <option>Gupy</option>
                    <option>LinkedIn</option>
                    <option>Vagas.com.br</option>
                    <option>Sólides</option>
                    <option>InfoJobs</option>
                    <option>Outra</option>
                  </select>
                </div>
              </div>
              <div className="grid-3">
                <div className="input-group">
                  <label>Cidade / Modalidade</label>
                  <input type="text" value={nova.cidade} onChange={(e) => setNova({ ...nova, cidade: e.target.value })} placeholder="Ex: Remoto / São Paulo" />
                </div>
                <div className="input-group">
                  <label>Link da Vaga</label>
                  <input type="url" value={nova.link} onChange={(e) => setNova({ ...nova, link: e.target.value })} placeholder="https://..." />
                </div>
                <div className="input-group">
                  <label>Etapa Inicial</label>
                  <select value={nova.status} onChange={(e) => setNova({ ...nova, status: e.target.value })}>
                    <option value="salva">Salva p/ Analisar</option>
                    <option value="aplicada">Currículo Enviado</option>
                    <option value="entrevista">Em Entrevista</option>
                    <option value="oferta">Proposta / Aprovado</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button type="button" className="secondary" onClick={() => setMostrarForm(false)}>Cancelar</button>
                <button type="submit" className="btn-emerald"><CheckCircle2 size={16} aria-hidden="true" /> Salvar no Kanban</button>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(265px, 1fr))', gap: '1rem', alignItems: 'start' }}>
            {COLUNAS.map((col) => {
              const Icon = col.icon;
              const itens = lista.filter((c) => c.status === col.id);
              return (
                <div key={col.id} className="glass-panel" style={{ padding: '1rem', borderTop: `3px solid ${col.cor}`, minHeight: '320px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.95rem', color: col.cor }}>
                      <Icon size={16} aria-hidden="true" /> {col.titulo}
                    </div>
                    <span className="badge badge-blue" style={{ fontSize: '0.74rem' }}>{itens.length}</span>
                  </div>

                  {itens.length === 0 ? (
                    <div style={{ padding: '2rem 0.75rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)', border: '1px dashed var(--border-color)', borderRadius: '10px' }}>
                      Nenhuma vaga nesta etapa ainda.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {itens.map((item) => (
                        <div key={item.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '0.95rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', marginBottom: '0.35rem' }}>
                            <h3 style={{ fontSize: '0.95rem', color: '#fff', lineHeight: 1.3 }}>{item.titulo}</h3>
                            <button type="button" onClick={() => remover(item.id)} aria-label="Remover candidatura" style={{ background: 'transparent', boxShadow: 'none', padding: '2px', color: '#fb7185' }}>
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </div>

                          <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>
                            {item.empresa || 'Empresa'} {item.cidade ? `• ${item.cidade}` : ''}
                          </div>

                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
                            {item.match_score > 0 && <span className="badge badge-green" style={{ fontSize: '0.72rem' }}>Match {item.match_score}%</span>}
                            {item.plataforma && <span className="badge badge-blue" style={{ fontSize: '0.72rem' }}>{item.plataforma}</span>}
                          </div>

                          <textarea
                            rows={2}
                            defaultValue={item.notas || ''}
                            onBlur={(e) => atualizarNotas(item.id, e.target.value)}
                            placeholder="Anotações (data da entrevista, nome do RH)..."
                            style={{ fontSize: '0.78rem', padding: '7px 9px', marginBottom: '0.65rem' }}
                          />

                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                            <select value={item.status} onChange={(e) => moverStatus(item.id, e.target.value)} style={{ fontSize: '0.78rem', padding: '6px 8px', flex: 1 }}>
                              {COLUNAS.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
                            </select>
                            {item.link && (
                              <a href={item.link} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ padding: '6px 9px', fontSize: '0.76rem', textDecoration: 'none' }} aria-label="Abrir vaga original">
                                <ExternalLink size={13} aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          {adaptados.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
              <p style={{ marginBottom: '1rem' }}>Você ainda não salvou nenhuma versão personalizada de currículo.</p>
              <Link to="/app/robo" className="btn-secondary" style={{ textDecoration: 'none' }}>
                Gerar Meu Primeiro Currículo Sob Medida →
              </Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
              {adaptados.map((item) => (
                <div key={item.id} className="card-interactive" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', color: '#fff' }}>{item.titulo_vaga}</h3>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {item.empresa || 'Empresa'} • {item.data_criacao?.slice(0, 10)}
                      </span>
                    </div>
                    <button type="button" onClick={() => removerAdaptado(item.id)} aria-label="Remover versão salva" style={{ background: 'transparent', boxShadow: 'none', padding: '4px', color: '#fb7185' }}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>

                  <span className="badge badge-green" style={{ alignSelf: 'flex-start', fontSize: '0.74rem' }}>
                    Match Otimizado: {item.match_score}%
                  </span>

                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5, flex: 1 }}>
                    {item.dados?.resumo || item.dados?.objetivo || 'Versão adaptada para esta vaga.'}
                  </p>

                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem' }}>
                    <button type="button" onClick={() => exportToPDF(item.dados, '1')} style={{ flex: 1, background: '#DC2626', padding: '8px 0', fontSize: '0.8rem' }}>
                      <FileDown size={15} aria-hidden="true" /> PDF
                    </button>
                    <button type="button" onClick={() => exportToWord(item.dados, '1')} style={{ flex: 1, background: '#2563EB', padding: '8px 0', fontSize: '0.8rem' }}>
                      <FileText size={15} aria-hidden="true" /> Word
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
