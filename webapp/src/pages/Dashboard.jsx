import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Save, Target, FileText, Sparkles, CheckCircle2, AlertCircle,
  ArrowRight, Loader2, Briefcase
} from 'lucide-react';
import { authFetch, getUserEmail } from '../services/apiClient';
import { gerarPresencaOuPropostaIA } from '../services/aiService';

const INICIAL_DATA = {
  nome: '', idade: '', nacionalidade: 'Brasileiro(a)', estado_civil: 'Solteiro(a)',
  rua: '', numero: '', complemento: '', bairro: '', cidade: '', estado: '',
  tel1: '', tel2: '', email: '', linkedin: '', cnh: '',
  situacao: '', busca: '', nivel_estudo: '', exp_area: '',
  objetivo: '', resumo: '', habilidades: '', formacao: '', idiomas: '',
  empresa1: '', periodo1: '', cargo1: '', funcoes1: '',
  empresa2: '', periodo2: '', cargo2: '', funcoes2: '',
  empresa3: '', periodo3: '', cargo3: '', funcoes3: '',
  cursos: '', adicionais: ''
};

export function calcularForcaCurriculo(dados) {
  let pontos = 0;
  const dicas = [];

  if (dados.nome && dados.tel1 && dados.cidade && dados.estado) pontos += 20;
  else dicas.push('Complete seu nome, telefone, cidade e estado.');

  if (dados.objetivo && dados.objetivo.trim().length >= 5) pontos += 20;
  else dicas.push('Defina seu Objetivo Profissional (cargo-alvo).');

  if ((dados.resumo && dados.resumo.trim().length >= 20) || (dados.habilidades && dados.habilidades.trim().length >= 8)) pontos += 20;
  else dicas.push('Adicione seu Resumo Profissional ATS e suas Habilidades Técnicas.');

  if (dados.cargo1 && dados.funcoes1 && dados.funcoes1.trim().length >= 15) pontos += 25;
  else dicas.push('Descreva pelo menos 1 experiência ou vivência prática detalhada.');

  if ((dados.formacao && dados.formacao.trim().length >= 8) || (dados.cursos && dados.cursos.trim().length >= 5)) pontos += 15;
  else dicas.push('Inclua sua Formação Acadêmica e cursos ou certificações.');

  const textoExp = `${dados.funcoes1 || ''} ${dados.funcoes2 || ''}`.trim();
  if (textoExp.length > 20) {
    const letrasMaiusculas = (textoExp.match(/[A-Z]/g) || []).length;
    if (letrasMaiusculas / Math.max(textoExp.length, 1) > 0.55) {
      dicas.push('Formatação: evite escrever toda a experiência em CAIXA ALTA.');
    }
    if (!/\d+/.test(textoExp)) {
      dicas.push('Impacto RH: inclua ao menos 1 número ou métrica nas experiências (ex: 30 clientes/dia).');
    }
  }

  return { score: Math.min(100, pontos), dicas };
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [abaAtiva, setAbaAtiva] = useState('perfil'); // 'perfil' | 'marca'
  const [formData, setFormData] = useState(() => ({
    ...INICIAL_DATA,
    email: getUserEmail()
  }));
  const [salvando, setSalvando] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const [summary, setSummary] = useState({
    kanban: { total: 0, entrevista: 0 },
    total_curriculos_adaptados: 0,
    portfolio_slug: null
  });

  const [modoPresenca, setModoPresenca] = useState('linkedin');
  const [contextoPresenca, setContextoPresenca] = useState('');
  const [resultadoPresenca, setResultadoPresenca] = useState(null);
  const [gerandoPresenca, setGerandoPresenca] = useState(false);
  const [erroPresenca, setErroPresenca] = useState('');

  useEffect(() => {
    const carregarDados = async () => {
      const email = getUserEmail();
      if (!email) {
        setIsLoaded(true);
        return;
      }
      try {
        const [resCv, resSum] = await Promise.all([
          authFetch(`/curriculo/${encodeURIComponent(email)}`),
          authFetch('/dashboard-summary').catch(() => null)
        ]);
        if (resCv.ok) {
          const data = await resCv.json();
          if (Object.keys(data).length > 0) setFormData((prev) => ({ ...prev, ...data }));
        }
        if (resSum && resSum.ok) setSummary(await resSum.json());
      } catch (e) {
        console.error('Erro ao carregar painel:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    carregarDados();
  }, []);

  const salvarDados = async () => {
    try {
      if (!formData.email) return;
      setSalvando(true);
      await authFetch('/curriculo', {
        method: 'POST',
        body: JSON.stringify(formData)
      });
      setTimeout(() => setSalvando(false), 700);
    } catch (e) {
      console.error('Erro ao salvar:', e);
      setSalvando(false);
    }
  };

  useEffect(() => {
    if (!isLoaded) return;
    const timer = setTimeout(() => { salvarDados(); }, 1000);
    return () => clearTimeout(timer);
  }, [formData, isLoaded]);

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleTelefone = (e, campo) => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 11);
    if (v.length > 7) v = `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
    else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
    else if (v.length > 0) v = `(${v}`;
    setFormData({ ...formData, [campo]: v });
  };

  const { score, dicas } = calcularForcaCurriculo(formData);

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1040px', margin: '0 auto', paddingBottom: '3rem' }}>
      {/* Header Limpo */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <span className="badge badge-blue" style={{ marginBottom: '0.4rem' }}>VISÃO GERAL</span>
          <h1 style={{ fontSize: '1.85rem', color: '#fafafa' }}>
            Olá, {formData.nome ? formData.nome.split(' ')[0] : 'Candidato(a)'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Gerencie seu currículo base, acompanhe suas candidaturas e gere materiais para vagas.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => navigate('/app/robo')} className="btn-emerald">
            <Target size={16} aria-hidden="true" /> Buscar Vagas &amp; Match <ArrowRight size={15} aria-hidden="true" />
          </button>
          <button type="button" className="secondary" onClick={() => navigate('/app/curriculos')}>
            <FileText size={16} aria-hidden="true" /> Construtor A4
          </button>
        </div>
      </div>

      {/* 4 KPIs Reais */}
      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Força ATS Base</span>
          <span className="stat-value" style={{ color: score >= 80 ? '#34d399' : '#60a5fa' }}>{score}%</span>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {score >= 80 ? 'Pronto para triagem ATS' : 'Complete os itens abaixo'}
          </span>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/app/candidaturas')}>
          <span className="stat-label">Vagas no Kanban</span>
          <span className="stat-value">{summary.kanban?.total || 0}</span>
          <span style={{ fontSize: '0.76rem', color: '#fcd34d' }}>
            {summary.kanban?.entrevista || 0} em entrevista
          </span>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/app/candidaturas')}>
          <span className="stat-label">Currículos Sob Medida</span>
          <span className="stat-value">{summary.total_curriculos_adaptados || 0}</span>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Versões salvas por vaga
          </span>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/app/curriculos')}>
          <span className="stat-label">Portfólio Web</span>
          <span className="stat-value" style={{ fontSize: '1.15rem', paddingTop: '6px', color: summary.portfolio_slug ? '#34d399' : 'var(--text-muted)' }}>
            {summary.portfolio_slug ? 'Publicado' : 'Não publicado'}
          </span>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {summary.portfolio_slug ? `/p/${summary.portfolio_slug}` : 'Publicar em Meu Currículo'}
          </span>
        </div>
      </div>

      {/* Abas Limpas */}
      <div className="tab-bar" role="tablist" aria-label="Seções do painel">
        <button type="button" role="tab" aria-selected={abaAtiva === 'perfil'} className={`tab-btn ${abaAtiva === 'perfil' ? 'active' : ''}`} onClick={() => setAbaAtiva('perfil')}>
          <User size={15} aria-hidden="true" /> Perfil Base &amp; Qualidade ATS
        </button>
        <button type="button" role="tab" aria-selected={abaAtiva === 'marca'} className={`tab-btn ${abaAtiva === 'marca' ? 'active' : ''}`} onClick={() => setAbaAtiva('marca')}>
          <Briefcase size={15} aria-hidden="true" /> LinkedIn &amp; Propostas PJ
        </button>
      </div>

      {abaAtiva === 'perfil' && (
        <div className="animate-fade-in">
          <div className="glass-panel" style={{ padding: '1.35rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.65rem' }}>
              <h2 style={{ fontSize: '1.08rem', color: '#fafafa' }}>Termômetro de Qualidade ATS</h2>
              <span className={`badge ${score >= 80 ? 'badge-green' : score >= 50 ? 'badge-amber' : 'badge-rose'}`}>
                {score}% Completo
              </span>
            </div>

            <div className="progress-track" style={{ marginBottom: '0.85rem' }}>
              <div className="progress-fill" style={{ width: `${score}%`, background: score >= 80 ? '#059669' : '#2563eb' }} />
            </div>

            {dicas.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: '#09090b', border: '1px solid var(--border-color)', padding: '0.85rem 1rem', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#fcd34d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertCircle size={14} aria-hidden="true" /> Próximos ajustes recomendados:
                </div>
                {dicas.map((d, i) => (
                  <div key={i} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', paddingLeft: '1rem' }}>• {d}</div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6ee7b7', fontSize: '0.86rem', fontWeight: 600 }}>
                <CheckCircle2 size={16} aria-hidden="true" /> Currículo base completo e pronto para gerar versões sob medida.
              </div>
            )}
          </div>

          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.8rem' }}>
              <h2 style={{ fontSize: '1.08rem', color: '#fafafa' }}>Dados Pessoais &amp; Cargo-Alvo</h2>
              {salvando && <span className="badge badge-green">Salvando...</span>}
            </div>

            <div className="grid-2">
              <div className="input-group">
                <label htmlFor="dash-nome">Nome Completo</label>
                <input id="dash-nome" type="text" name="nome" value={formData.nome} onChange={handleChange} placeholder="Seu nome completo" />
              </div>
              <div className="input-group">
                <label htmlFor="dash-obj">Cargo / Objetivo Principal</label>
                <input id="dash-obj" type="text" name="objetivo" value={formData.objetivo} onChange={handleChange} placeholder="Ex: Assistente Administrativo, Analista Financeiro" />
              </div>
            </div>

            <div className="grid-3">
              <div className="input-group">
                <label htmlFor="dash-cid">Cidade</label>
                <input id="dash-cid" type="text" name="cidade" value={formData.cidade} onChange={handleChange} placeholder="Ex: São Paulo" />
              </div>
              <div className="input-group">
                <label htmlFor="dash-uf">Estado (UF)</label>
                <input id="dash-uf" type="text" name="estado" value={formData.estado} onChange={handleChange} placeholder="SP" maxLength={2} />
              </div>
              <div className="input-group">
                <label htmlFor="dash-tel">Celular / WhatsApp</label>
                <input id="dash-tel" type="text" value={formData.tel1} onChange={(e) => handleTelefone(e, 'tel1')} placeholder="(00) 00000-0000" />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="dash-resumo">Resumo Profissional ATS</label>
              <textarea id="dash-resumo" name="resumo" value={formData.resumo || ''} onChange={handleChange} rows={2} placeholder="Resumo direto das suas entregas, sistemas e anos de atuação..." />
            </div>

            <div className="input-group">
              <label htmlFor="dash-hab">Habilidades Técnicas (separadas por vírgula)</label>
              <input id="dash-hab" type="text" name="habilidades" value={formData.habilidades || ''} onChange={handleChange} placeholder="Ex: Excel, Power BI, SAP, Atendimento ao Cliente" />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button type="button" className="secondary" onClick={() => navigate('/app/curriculos')}>
                <FileText size={15} aria-hidden="true" /> Editar Experiências &amp; Exportar PDF
              </button>
              <button type="button" onClick={salvarDados} className="btn-emerald">
                <Save size={15} aria-hidden="true" /> Salvar Perfil Base
              </button>
            </div>
          </div>
        </div>
      )}

      {abaAtiva === 'marca' && (
        <div className="glass-panel animate-fade-in" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.12rem', color: '#fafafa' }}>Estúdio LinkedIn &amp; Propostas PJ</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Gere títulos e textos para o LinkedIn ou propostas comerciais para projetos PJ/Freela.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className={modoPresenca === 'linkedin' ? '' : 'secondary'} onClick={() => { setModoPresenca('linkedin'); setResultadoPresenca(null); }} style={{ padding: '7px 14px', fontSize: '0.82rem' }}>
                LinkedIn
              </button>
              <button type="button" className={modoPresenca === 'proposta_pj' ? '' : 'secondary'} onClick={() => { setModoPresenca('proposta_pj'); setResultadoPresenca(null); }} style={{ padding: '7px 14px', fontSize: '0.82rem' }}>
                Proposta PJ / Freela
              </button>
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="ctx-presenca">
              {modoPresenca === 'linkedin' ? 'Tema do Post ou Foco do Perfil (Opcional)' : 'Descreva o Projeto ou Demanda do Cliente'}
            </label>
            <textarea
              id="ctx-presenca"
              rows={2}
              value={contextoPresenca}
              onChange={(e) => setContextoPresenca(e.target.value)}
              placeholder={modoPresenca === 'linkedin' ? 'Ex: Como padronizei controles e reduzi retrabalho...' : 'Ex: Cliente precisa de consultoria para DRE e fluxo de caixa...'}
            />
          </div>

          {erroPresenca && <p role="alert" style={{ color: '#fda4af', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{erroPresenca}</p>}

          <button
            type="button"
            className="btn-emerald"
            disabled={gerandoPresenca}
            onClick={async () => {
              setGerandoPresenca(true);
              setErroPresenca('');
              try {
                const res = await gerarPresencaOuPropostaIA(modoPresenca, formData, contextoPresenca);
                setResultadoPresenca(res);
              } catch (err) {
                setErroPresenca(err.message);
              } finally {
                setGerandoPresenca(false);
              }
            }}
          >
            {gerandoPresenca ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
            {gerandoPresenca ? 'Gerando...' : modoPresenca === 'linkedin' ? 'Gerar Headlines, Sobre e Post' : 'Gerar Proposta e Red Flags'}
          </button>

          {resultadoPresenca && (
            <div style={{ marginTop: '1.25rem', display: 'grid', gap: '0.85rem', fontSize: '0.86rem' }}>
              {modoPresenca === 'linkedin' ? (
                <>
                  <div style={{ background: '#09090b', border: '1px solid var(--border-color)', padding: '1rem', borderRadius: '8px' }}>
                    <strong style={{ color: '#93c5fd' }}>3 Opções de Headline LinkedIn:</strong>
                    <ul style={{ margin: '6px 0 0 18px', color: 'var(--text-primary)' }}>
                      {(resultadoPresenca.headlines || []).map((h, i) => <li key={i}>{h}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: '#09090b', border: '1px solid var(--border-color)', padding: '1rem', borderRadius: '8px' }}>
                    <strong style={{ color: '#6ee7b7' }}>Seção &ldquo;Sobre&rdquo; Otimizada:</strong>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.sobre_otimizado}</p>
                  </div>
                  <div style={{ background: '#09090b', border: '1px solid var(--border-color)', padding: '1rem', borderRadius: '8px' }}>
                    <strong style={{ color: '#a5b4fc' }}>Post de Autoridade Pronto:</strong>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.post_autoridade}</p>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ background: 'rgba(217, 119, 6, 0.08)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '1rem', borderRadius: '8px' }}>
                    <strong style={{ color: '#fcd34d' }}>Pontos de Atenção (Red Flags):</strong>
                    <ul style={{ margin: '6px 0 0 18px', color: 'var(--text-secondary)' }}>
                      {(resultadoPresenca.analise_red_flags || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: '#09090b', border: '1px solid var(--border-color)', padding: '1rem', borderRadius: '8px' }}>
                    <strong style={{ color: '#6ee7b7' }}>Proposta Comercial Pronta:</strong>
                    <p style={{ color: 'var(--text-primary)', marginTop: '6px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.proposta_comercial}</p>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
