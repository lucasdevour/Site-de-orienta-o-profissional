import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Save, Target, FileText, Sparkles, CheckCircle2, AlertCircle,
  ArrowRight, Bell, ExternalLink, Loader2, Compass, Briefcase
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
  else dicas.push('Defina seu Objetivo Profissional (cargo alvo).');

  if ((dados.resumo && dados.resumo.trim().length >= 20) || (dados.habilidades && dados.habilidades.trim().length >= 8)) pontos += 20;
  else dicas.push('Adicione seu Resumo Profissional ATS e suas Habilidades Técnicas.');

  if (dados.cargo1 && dados.funcoes1 && dados.funcoes1.trim().length >= 15) pontos += 25;
  else dicas.push('Descreva pelo menos 1 experiência ou vivência prática detalhada.');

  if ((dados.formacao && dados.formacao.trim().length >= 8) || (dados.cursos && dados.cursos.trim().length >= 5)) pontos += 15;
  else dicas.push('Inclua sua Formação Acadêmica e cursos/certificações.');

  const textoExp = `${dados.funcoes1 || ''} ${dados.funcoes2 || ''}`.trim();
  if (textoExp.length > 20) {
    const letrasMaiusculas = (textoExp.match(/[A-Z]/g) || []).length;
    if (letrasMaiusculas / Math.max(textoExp.length, 1) > 0.55) {
      dicas.push('Formatação: evite escrever toda a experiência em CAIXA ALTA.');
    }
    if (!/\d+/.test(textoExp)) {
      dicas.push('Impacto RH: inclua ao menos 1 número/métrica nas experiências (ex: 30 clientes/dia).');
    }
  }

  return { score: Math.min(100, pontos), dicas };
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [abaAtiva, setAbaAtiva] = useState('perfil'); // 'perfil' | 'alertas' | 'marca'
  const [formData, setFormData] = useState(() => ({
    ...INICIAL_DATA,
    email: getUserEmail()
  }));
  const [salvando, setSalvando] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const [summary, setSummary] = useState({
    kanban: { total: 0, entrevista: 0 },
    total_curriculos_adaptados: 0,
    portfolio_slug: null,
    alerta_freq: 'diario'
  });

  const [alertas, setAlertas] = useState({ alerta_freq: 'diario', total_alto_match: 0, destaques: [], termo_monitorado: '' });
  const [onboarding, setOnboarding] = useState({
    momento: 'Buscando recolocação rápida',
    meta90: '',
    desafio: 'Não recebo retorno na Gupy',
    disponibilidade: 'Imediata'
  });
  const [briefingGerado, setBriefingGerado] = useState('');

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
        const [resCv, resSum, resAl] = await Promise.all([
          authFetch(`/curriculo/${encodeURIComponent(email)}`),
          authFetch('/dashboard-summary').catch(() => null),
          authFetch('/alertas-vagas').catch(() => null)
        ]);
        if (resCv.ok) {
          const data = await resCv.json();
          if (Object.keys(data).length > 0) setFormData((prev) => ({ ...prev, ...data }));
        }
        if (resSum && resSum.ok) setSummary(await resSum.json());
        if (resAl && resAl.ok) setAlertas(await resAl.json());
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

  const atualizarFrequenciaAlerta = async (novaFreq) => {
    setAlertas((prev) => ({ ...prev, alerta_freq: novaFreq }));
    try {
      await authFetch('/preferencias', {
        method: 'POST',
        body: JSON.stringify({
          estado: formData.estado || '',
          cidade: formData.cidade || '',
          termos: formData.objetivo || '',
          alerta_freq: novaFreq
        })
      });
    } catch (e) {
      console.error('Erro ao salvar frequência:', e);
    }
  };

  const { score, dicas } = calcularForcaCurriculo(formData);

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1080px', margin: '0 auto', paddingBottom: '3rem' }}>
      {/* Header Executivo */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <span className="badge badge-blue" style={{ marginBottom: '0.45rem' }}>CARREIRA OS • VISÃO GERAL</span>
          <h1 style={{ fontSize: '1.9rem', color: '#fff' }}>
            Olá, {formData.nome ? formData.nome.split(' ')[0] : 'Candidato(a)'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Central unificada para gerenciar seu currículo ATS, acompanhar candidaturas e gerar materiais com IA.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => navigate('/app/robo')} className="btn-emerald">
            <Target size={17} aria-hidden="true" /> Vagas &amp; Match <ArrowRight size={15} aria-hidden="true" />
          </button>
          <button type="button" className="secondary" onClick={() => navigate('/app/curriculos')}>
            <FileText size={17} aria-hidden="true" /> Construtor A4
          </button>
        </div>
      </div>

      {/* 4 KPIs Executivos Reais */}
      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Força ATS Base</span>
          <span className="stat-value" style={{ color: score >= 80 ? '#34d399' : '#60a5fa' }}>{score}%</span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {score >= 80 ? 'Pronto para triagem Gupy' : 'Complete os itens abaixo'}
          </span>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/app/candidaturas')}>
          <span className="stat-label">Vagas no Kanban</span>
          <span className="stat-value">{summary.kanban?.total || 0}</span>
          <span style={{ fontSize: '0.78rem', color: '#fbbf24' }}>
            {summary.kanban?.entrevista || 0} em fase de entrevista
          </span>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/app/candidaturas')}>
          <span className="stat-label">Currículos Sob Medida</span>
          <span className="stat-value">{summary.total_curriculos_adaptados || 0}</span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Versões salvas por vaga
          </span>
        </div>

        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/app/curriculos')}>
          <span className="stat-label">Portfólio Público</span>
          <span className="stat-value" style={{ fontSize: '1.25rem', paddingTop: '6px', color: summary.portfolio_slug ? '#34d399' : '#94a3b8' }}>
            {summary.portfolio_slug ? 'Publicado' : 'Não publicado'}
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {summary.portfolio_slug ? `/p/${summary.portfolio_slug}` : 'Publique em Meu Currículo'}
          </span>
        </div>
      </div>

      {/* Navegação por Abas */}
      <div className="tab-bar" role="tablist" aria-label="Seções do painel">
        <button type="button" role="tab" aria-selected={abaAtiva === 'perfil'} className={`tab-btn ${abaAtiva === 'perfil' ? 'active' : ''}`} onClick={() => setAbaAtiva('perfil')}>
          <User size={16} aria-hidden="true" /> 1. Perfil Base &amp; Força ATS
        </button>
        <button type="button" role="tab" aria-selected={abaAtiva === 'alertas'} className={`tab-btn ${abaAtiva === 'alertas' ? 'active' : ''}`} onClick={() => setAbaAtiva('alertas')}>
          <Bell size={16} aria-hidden="true" /> 2. Alertas &amp; Plano 90 Dias
        </button>
        <button type="button" role="tab" aria-selected={abaAtiva === 'marca'} className={`tab-btn ${abaAtiva === 'marca' ? 'active' : ''}`} onClick={() => setAbaAtiva('marca')}>
          <Briefcase size={16} aria-hidden="true" /> 3. LinkedIn &amp; Propostas PJ
        </button>
      </div>

      {/* ABA 1: PERFIL BASE & TERMÔMETRO ATS */}
      {abaAtiva === 'perfil' && (
        <div className="animate-fade-in">
          <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <h2 style={{ fontSize: '1.15rem', color: '#fff' }}>Termômetro de Qualidade ATS Brasil</h2>
              <span className={`badge ${score >= 80 ? 'badge-green' : score >= 50 ? 'badge-amber' : 'badge-rose'}`}>
                {score}% Completo
              </span>
            </div>

            <div className="progress-track" style={{ marginBottom: '1rem' }}>
              <div className="progress-fill" style={{ width: `${score}%`, background: score >= 80 ? 'var(--gradient-emerald)' : 'var(--gradient-brand)' }} />
            </div>

            {dicas.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', background: 'rgba(9, 13, 22, 0.65)', padding: '0.9rem 1rem', borderRadius: '10px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertCircle size={15} aria-hidden="true" /> Recomendações para atingir 100%:
                </div>
                {dicas.map((d, i) => (
                  <div key={i} style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', paddingLeft: '1rem' }}>• {d}</div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#34d399', fontSize: '0.88rem', fontWeight: 600 }}>
                <CheckCircle2 size={17} aria-hidden="true" /> Currículo base excelente! Pronto para gerar versões sob medida em Vagas &amp; Estúdio IA.
              </div>
            )}
          </div>

          <div className="glass-panel" style={{ padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.85rem' }}>
              <h2 style={{ fontSize: '1.15rem', color: '#fff' }}>Dados Pessoais &amp; Cargo-Alvo</h2>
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
              <label htmlFor="dash-hab">Habilidades Técnicas e Ferramentas (separadas por vírgula)</label>
              <input id="dash-hab" type="text" name="habilidades" value={formData.habilidades || ''} onChange={handleChange} placeholder="Ex: Excel, Power BI, SAP, Atendimento ao Cliente" />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.75rem' }}>
              <button type="button" className="secondary" onClick={() => navigate('/app/curriculos')}>
                <FileText size={16} aria-hidden="true" /> Editar Experiências &amp; Exportar PDF/Word
              </button>
              <button type="button" onClick={salvarDados} className="btn-emerald">
                <Save size={16} aria-hidden="true" /> Salvar Perfil Base
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: ALERTAS DE VAGAS & PLANO 90 DIAS */}
      {abaAtiva === 'alertas' && (
        <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.15rem', color: '#fff' }}>Radar de Alertas — Vagas com Alto Match ({alertas.total_alto_match || 0})</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  Monitorando oportunidades para <strong>{alertas.termo_monitorado || formData.objetivo || 'seu perfil'}</strong>.
                </p>
              </div>
              <select aria-label="Frequência dos alertas" value={alertas.alerta_freq || 'diario'} onChange={(e) => atualizarFrequenciaAlerta(e.target.value)} style={{ width: 'auto', padding: '7px 12px', fontSize: '0.84rem' }}>
                <option value="diario">Alertas: Diário</option>
                <option value="semanal">Alertas: Semanal</option>
                <option value="desativado">Alertas: Pausado</option>
              </select>
            </div>

            {alertas.destaques && alertas.destaques.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.75rem' }}>
                {alertas.destaques.map((v, i) => (
                  <div key={i} style={{ background: 'rgba(9, 13, 22, 0.7)', padding: '0.9rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span className="badge badge-green" style={{ fontSize: '0.72rem' }}>Match {v.match_score}%</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{v.plataforma}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#fff', marginBottom: '3px' }}>{v.titulo}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>{v.empresa} • {v.cidade}</div>
                    {v.link && (
                      <a href={v.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.78rem', color: '#60a5fa', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                        Ver vaga <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Use <strong>Vagas &amp; Estúdio IA</strong> para rodar uma busca personalizada agora.
              </p>
            )}
          </div>

          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 style={{ fontSize: '1.15rem', color: '#fff', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Compass size={18} color="#60a5fa" aria-hidden="true" /> Diagnóstico &amp; Plano de Carreira (90 Dias)
            </h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Defina seu objetivo para gerar um roteiro prático de execução semanal.
            </p>
            <div className="grid-2" style={{ marginBottom: '0.85rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label htmlFor="onb-mom">Momento Atual</label>
                <select id="onb-mom" value={onboarding.momento} onChange={(e) => setOnboarding({ ...onboarding, momento: e.target.value })}>
                  <option>Buscando recolocação rápida</option>
                  <option>Empregado buscando salário/cargo melhor</option>
                  <option>Transição para outra área</option>
                  <option>Primeiro emprego / Estágio</option>
                </select>
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label htmlFor="onb-des">Maior Dificuldade</label>
                <select id="onb-des" value={onboarding.desafio} onChange={(e) => setOnboarding({ ...onboarding, desafio: e.target.value })}>
                  <option>Não recebo retorno na Gupy</option>
                  <option>Fico nervoso(a) ou travo na entrevista</option>
                  <option>Não sei adaptar o currículo para cada vaga</option>
                  <option>Quero mudar de área sem perder salário</option>
                </select>
              </div>
            </div>
            <div className="grid-2" style={{ marginBottom: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label htmlFor="onb-meta">Meta em 90 Dias</label>
                <input id="onb-meta" type="text" value={onboarding.meta90} onChange={(e) => setOnboarding({ ...onboarding, meta90: e.target.value })} placeholder="Ex: Vaga Pleno CLT R$ 4.500" />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label htmlFor="onb-disp">Disponibilidade / Regime</label>
                <input id="onb-disp" type="text" value={onboarding.disponibilidade} onChange={(e) => setOnboarding({ ...onboarding, disponibilidade: e.target.value })} />
              </div>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                const cargo = formData.objetivo || 'seu cargo-alvo';
                setBriefingGerado(
                  `PLANO DE AÇÃO 90 DIAS — ${formData.nome || 'Candidato'}\n` +
                  `• Alvo: ${cargo} (${onboarding.disponibilidade})\n` +
                  `• Momento: ${onboarding.momento} | Meta: ${onboarding.meta90 || 'Aprovação com alto Match'}\n` +
                  `• Foco (${onboarding.desafio}):\n` +
                  `  1. Manter Força ATS acima de 85% (atual: ${score}%).\n` +
                  `  2. Gerar currículos sob medida com Fórmula Google XYZ para 3 a 5 vagas/semana e salvar no Kanban.\n` +
                  `  3. Estudar os Gaps faltantes com Quiz e treinar 2 perguntas STAR por voz antes da entrevista.`
                );
              }}
            >
              <Sparkles size={15} aria-hidden="true" /> Gerar Plano de 90 Dias
            </button>
            {briefingGerado && (
              <pre style={{ marginTop: '1rem', background: 'rgba(9,13,22,0.75)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.85rem', lineHeight: 1.55, color: 'var(--text-primary)' }}>
                {briefingGerado}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* ABA 3: ESTÚDIO LINKEDIN & PROPOSTAS PJ/FREELA */}
      {abaAtiva === 'marca' && (
        <div className="glass-panel animate-fade-in" style={{ padding: '1.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', color: '#fff' }}>Estúdio LinkedIn &amp; Propostas Comerciais (PJ / Freela)</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Atraia recrutadores no LinkedIn ou envie propostas comerciais estruturadas para clientes PJ.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className={modoPresenca === 'linkedin' ? '' : 'secondary'} onClick={() => { setModoPresenca('linkedin'); setResultadoPresenca(null); }} style={{ padding: '7px 14px', fontSize: '0.83rem' }}>
                LinkedIn (Headline + Post)
              </button>
              <button type="button" className={modoPresenca === 'proposta_pj' ? '' : 'secondary'} onClick={() => { setModoPresenca('proposta_pj'); setResultadoPresenca(null); }} style={{ padding: '7px 14px', fontSize: '0.83rem' }}>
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

          {erroPresenca && <p role="alert" style={{ color: '#fb7185', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{erroPresenca}</p>}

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
            {gerandoPresenca ? 'Gerando...' : modoPresenca === 'linkedin' ? 'Gerar Headlines, Sobre & Post' : 'Gerar Proposta & Red Flags'}
          </button>

          {resultadoPresenca && (
            <div style={{ marginTop: '1.25rem', display: 'grid', gap: '0.85rem', fontSize: '0.86rem' }}>
              {modoPresenca === 'linkedin' ? (
                <>
                  <div style={{ background: 'rgba(9,13,22,0.7)', padding: '1rem', borderRadius: '10px' }}>
                    <strong style={{ color: '#60a5fa' }}>3 Opções de Headline LinkedIn:</strong>
                    <ul style={{ margin: '6px 0 0 18px', color: 'var(--text-primary)' }}>
                      {(resultadoPresenca.headlines || []).map((h, i) => <li key={i}>{h}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: 'rgba(9,13,22,0.7)', padding: '1rem', borderRadius: '10px' }}>
                    <strong style={{ color: '#34d399' }}>Seção &ldquo;Sobre&rdquo; Otimizada:</strong>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.sobre_otimizado}</p>
                  </div>
                  <div style={{ background: 'rgba(9,13,22,0.7)', padding: '1rem', borderRadius: '10px' }}>
                    <strong style={{ color: '#c084fc' }}>Post de Autoridade Pronto:</strong>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.post_autoridade}</p>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '1rem', borderRadius: '10px' }}>
                    <strong style={{ color: '#fbbf24' }}>Análise de Red Flags (Escopo &amp; Cliente):</strong>
                    <ul style={{ margin: '6px 0 0 18px', color: 'var(--text-secondary)' }}>
                      {(resultadoPresenca.analise_red_flags || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: 'rgba(9,13,22,0.7)', padding: '1rem', borderRadius: '10px' }}>
                    <strong style={{ color: '#34d399' }}>Proposta Comercial Pronta:</strong>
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
