import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Save, Target, FileText, Sparkles, CheckCircle2, AlertCircle, ArrowRight, Bell, ExternalLink, Loader2 } from 'lucide-react';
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

  if (dados.nome && dados.tel1 && dados.cidade && dados.estado) {
    pontos += 20;
  } else {
    dicas.push('Complete seu nome, telefone, cidade e estado.');
  }

  if (dados.objetivo && dados.objetivo.trim().length >= 5) {
    pontos += 20;
  } else {
    dicas.push('Defina seu Objetivo Profissional (cargo alvo).');
  }

  if ((dados.resumo && dados.resumo.trim().length >= 20) || (dados.habilidades && dados.habilidades.trim().length >= 8)) {
    pontos += 20;
  } else {
    dicas.push('Adicione seu Resumo Profissional ATS e suas Habilidades Técnicas.');
  }

  if (dados.cargo1 && dados.funcoes1 && dados.funcoes1.trim().length >= 15) {
    pontos += 25;
  } else {
    dicas.push('Descreva pelo menos 1 experiência ou vivência prática detalhada.');
  }

  if ((dados.formacao && dados.formacao.trim().length >= 8) || (dados.cursos && dados.cursos.trim().length >= 5)) {
    pontos += 15;
  } else {
    dicas.push('Inclua sua Formação Acadêmica e cursos/certificações.');
  }

  // Checagem automática de qualidade e formatação ATS (CVHelperBot)
  const textoExp = `${dados.funcoes1 || ''} ${dados.funcoes2 || ''}`.trim();
  if (textoExp.length > 20) {
    const letrasMaiusculas = (textoExp.match(/[A-Z]/g) || []).length;
    if (letrasMaiusculas / Math.max(textoExp.length, 1) > 0.55) {
      dicas.push('Formatação: evite escrever toda a experiência em CAIXA ALTA (prejudica leitura humana e ATS).');
    }
    if (!/\d+/.test(textoExp)) {
      dicas.push('Impacto RH: inclua ao menos 1 número/métrica nas experiências (ex: 30 clientes/dia, -15% tempo).');
    }
  }

  return { score: Math.min(100, pontos), dicas };
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(() => ({
    ...INICIAL_DATA,
    email: getUserEmail()
  }));
  const [salvando, setSalvando] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [alertas, setAlertas] = useState({ alerta_freq: 'diario', total_alto_match: 0, destaques: [], termo_monitorado: '' });
  const [onboarding, setOnboarding] = useState({
    momento: 'Buscando recolocação rápida',
    meta90: '',
    desafio: 'Não recebo retorno na Gupy',
    disponibilidade: 'Imediata'
  });
  const [briefingGerado, setBriefingGerado] = useState('');
  const [modoPresenca, setModoPresenca] = useState('linkedin'); // 'linkedin' | 'proposta_pj'
  const [contextoPresenca, setContextoPresenca] = useState('');
  const [resultadoPresenca, setResultadoPresenca] = useState(null);
  const [gerandoPresenca, setGerandoPresenca] = useState(false);

  useEffect(() => {
    const carregarDados = async () => {
      const email = getUserEmail();
      if (!email) {
        setIsLoaded(true);
        return;
      }
      try {
        const [response, resAlertas] = await Promise.all([
          authFetch(`/curriculo/${encodeURIComponent(email)}`),
          authFetch('/alertas-vagas').catch(() => null)
        ]);
        if (response.ok) {
          const data = await response.json();
          if (Object.keys(data).length > 0) {
            setFormData(prev => ({ ...prev, ...data }));
          }
        }
        if (resAlertas && resAlertas.ok) {
          const al = await resAlertas.json();
          setAlertas(al);
        }
      } catch (e) {
        console.error('Erro ao carregar dados:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    carregarDados();
  }, []);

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
    <div style={{ maxWidth: '960px', margin: '0 auto', paddingBottom: '2rem' }}>
      {/* Header Boas-Vindas */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.75rem' }}>
        <div>
          <span className="badge badge-blue" style={{ marginBottom: '0.5rem' }}>PAINEL DO CANDIDATO</span>
          <h1 style={{ fontSize: '2rem', color: 'var(--text-primary)' }}>
            Olá, {formData.nome ? formData.nome.split(' ')[0] : 'Candidato(a)'}! 👋
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Acompanhe a força do seu currículo base e descubra vagas com Match para o seu perfil.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => navigate('/app/robo')}
            className="btn-emerald"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 18px', fontSize: '0.9rem' }}
          >
            <Target size={18} /> Ver Vagas com Match p/ Meu Currículo <ArrowRight size={16} />
          </button>
          <button
            onClick={() => navigate('/app/curriculos')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 18px', fontSize: '0.9rem' }}
          >
            <Sparkles size={18} /> Construtor & IA de Currículos
          </button>
        </div>
      </div>

      {/* Termômetro de Força do Currículo + Atalhos */}
      <div className="glass-panel animate-slide-up" style={{ padding: '1.75rem', marginBottom: '2rem', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.75rem' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', color: 'var(--text-primary)' }}>
              📊 Índice de Força do Seu Currículo Base (ATS Brasil)
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Quanto mais completo seu currículo base, mais preciso será o cálculo de Match e a geração de novos currículos por IA.
            </p>
          </div>
          <span className={`badge ${score >= 80 ? 'badge-green' : score >= 50 ? 'badge-amber' : 'badge-rose'}`} style={{ fontSize: '1rem', padding: '6px 14px' }}>
            {score}% Completo
          </span>
        </div>

        <div className="progress-track" style={{ marginBottom: '1rem' }}>
          <div
            className="progress-fill"
            style={{
              width: `${score}%`,
              background: score >= 80 ? 'var(--gradient-emerald)' : 'var(--gradient-brand)'
            }}
          />
        </div>

        {dicas.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(15, 23, 42, 0.6)', padding: '1rem', borderRadius: '10px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertCircle size={15} /> O que falta para deixar seu perfil 100% pronto:
            </div>
            {dicas.map((d, i) => (
              <div key={i} style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem' }}>
                • {d}
              </div>
            ))}
            <div style={{ marginTop: '0.5rem' }}>
              <button
                type="button"
                className="secondary"
                onClick={() => navigate('/app/curriculos')}
                style={{ padding: '6px 14px', fontSize: '0.8rem' }}
              >
                Preencher Experiências e Formação no Construtor →
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#34d399', fontSize: '0.9rem', fontWeight: 600 }}>
            <CheckCircle2 size={18} /> Seu currículo base está completo! Vá para &ldquo;Vagas & Match&rdquo; para cruzar seu perfil com vagas reais.
          </div>
        )}
      </div>

      {/* Radar de Alertas de Alto Match (JobMonitor) */}
      <div className="glass-panel animate-slide-up" style={{ padding: '1.5rem', marginBottom: '2rem', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.2rem' }}>
              <Bell size={18} color="#34d399" />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                Radar de Alertas — Vagas com Alto Match ({alertas.total_alto_match || 0})
              </h3>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Monitorando automaticamente oportunidades para <strong>{alertas.termo_monitorado || formData.objetivo || 'seu perfil'}</strong>.
            </p>
          </div>
          <select
            value={alertas.alerta_freq || 'diario'}
            onChange={(e) => atualizarFrequenciaAlerta(e.target.value)}
            style={{ width: 'auto', padding: '7px 12px', fontSize: '0.82rem' }}
          >
            <option value="diario">Alertas: Diário</option>
            <option value="semanal">Alertas: Semanal</option>
            <option value="desativado">Alertas: Pausado</option>
          </select>
        </div>

        {alertas.destaques && alertas.destaques.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.75rem' }}>
            {alertas.destaques.map((v, i) => (
              <div key={i} style={{ background: 'rgba(7, 11, 20, 0.65)', padding: '0.9rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span className="badge badge-green" style={{ fontSize: '0.72rem' }}>Match {v.match_score}%</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{v.plataforma}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#fff', marginBottom: '3px' }}>{v.titulo}</div>
                <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>{v.empresa} • {v.cidade}</div>
                {v.link && (
                  <a href={v.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.78rem', color: '#60a5fa', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                    Ver vaga <ExternalLink size={12} />
                  </a>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {alertas.alerta_freq === 'desativado'
              ? 'Alertas pausados. Reative acima para receber destaques automáticos.'
              : 'Clique em "Ver Vagas com Match" para rodar uma varredura completa agora.'}
          </div>
        )}
      </div>

      {/* Diagnóstico & Onboarding de Carreira (ai-consulting-onboarding) */}
      <div className="glass-panel animate-slide-up" style={{ padding: '1.5rem', marginBottom: '2rem', border: '1px solid rgba(139, 92, 246, 0.3)' }}>
        <div style={{ marginBottom: '1rem' }}>
          <span className="badge badge-purple" style={{ marginBottom: '0.4rem' }}>ONBOARDING & MENTORIA DE CARREIRA</span>
          <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>
            🧭 Diagnóstico Rápido & Plano de 90 Dias
          </h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Responda 4 pontos rápidos para gerar seu briefing estratégico de busca de emprego ou sessão de orientação profissional.
          </p>
        </div>

        <div className="grid-2" style={{ marginBottom: '0.85rem' }}>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label>Momento Profissional</label>
            <select value={onboarding.momento} onChange={(e) => setOnboarding({ ...onboarding, momento: e.target.value })}>
              <option>Buscando recolocação rápida</option>
              <option>Empregado buscando salário/cargo melhor</option>
              <option>Transição para outra área</option>
              <option>Primeiro emprego / Estágio</option>
            </select>
          </div>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label>Maior Dificuldade Hoje</label>
            <select value={onboarding.desafio} onChange={(e) => setOnboarding({ ...onboarding, desafio: e.target.value })}>
              <option>Não recebo retorno na Gupy</option>
              <option>Fico nervoso(a) ou travo na entrevista</option>
              <option>Não sei adaptar o currículo para cada vaga</option>
              <option>Quero mudar de área sem perder salário</option>
            </select>
          </div>
        </div>

        <div className="grid-2" style={{ marginBottom: '1rem' }}>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label>Meta Principal (90 dias)</label>
            <input
              type="text"
              value={onboarding.meta90}
              onChange={(e) => setOnboarding({ ...onboarding, meta90: e.target.value })}
              placeholder="Ex: Conseguir vaga Pleno CLT com salário de R$ 4.500"
            />
          </div>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label>Disponibilidade / Regime</label>
            <input
              type="text"
              value={onboarding.disponibilidade}
              onChange={(e) => setOnboarding({ ...onboarding, disponibilidade: e.target.value })}
              placeholder="Ex: Imediata, Remoto ou Híbrido"
            />
          </div>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            const cargo = formData.objetivo || 'seu cargo-alvo';
            setBriefingGerado(
              `📋 BRIEFING DE CARREIRA (${formData.nome || 'Candidato'})\n` +
              `• Alvo: ${cargo} (${onboarding.disponibilidade})\n` +
              `• Momento: ${onboarding.momento} | Meta 90 dias: ${onboarding.meta90 || 'Conquistar aprovação com alto Match'}\n` +
              `• Foco Prioritário (${onboarding.desafio}):\n` +
              `  1. Elevar Força do Currículo Base acima de 85% (atual: ${score}%).\n` +
              `  2. Usar "Vagas & Match" -> gerar currículo sob medida com palavras-chave exatas para 3 a 5 vagas/semana.\n` +
              `  3. Estudar os Gaps faltantes com Mini-Aulas + Quiz e treinar 2 perguntas STAR por voz antes de cada entrevista.`
            );
          }}
        >
          <Sparkles size={15} /> Gerar Meu Plano de Ação de 90 Dias
        </button>

        {briefingGerado && (
          <pre style={{
            marginTop: '1rem',
            background: 'rgba(7, 11, 20, 0.72)',
            border: '1px solid rgba(139, 92, 246, 0.35)',
            borderRadius: '10px',
            padding: '1rem',
            whiteSpace: 'pre-wrap',
            fontFamily: 'inherit',
            fontSize: '0.84rem',
            lineHeight: 1.55,
            color: 'var(--text-primary)'
          }}>
            {briefingGerado}
          </pre>
        )}
      </div>

      {/* Estúdio LinkedIn & Propostas PJ/Freela (linkedin-content-creator + upwork-skills) */}
      <div className="glass-panel animate-slide-up" style={{ padding: '1.5rem', marginBottom: '2rem', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <span className="badge badge-blue" style={{ marginBottom: '0.35rem' }}>MARCA PESSOAL & FREELA / PJ</span>
            <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>
              🚀 Estúdio LinkedIn & Propostas Comerciais (PJ / Freelancer)
            </h3>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className={modoPresenca === 'linkedin' ? '' : 'secondary'}
              onClick={() => { setModoPresenca('linkedin'); setResultadoPresenca(null); }}
              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
            >
              LinkedIn (Headline + Post)
            </button>
            <button
              type="button"
              className={modoPresenca === 'proposta_pj' ? '' : 'secondary'}
              onClick={() => { setModoPresenca('proposta_pj'); setResultadoPresenca(null); }}
              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
            >
              Proposta PJ / Freela
            </button>
          </div>
        </div>

        <div className="input-group" style={{ marginBottom: '0.85rem' }}>
          <label>
            {modoPresenca === 'linkedin'
              ? 'Tema do Post ou Foco do Perfil (Opcional)'
              : 'Descreva o Projeto ou Demanda do Cliente PJ/Freela'}
          </label>
          <textarea
            rows="2"
            value={contextoPresenca}
            onChange={(e) => setContextoPresenca(e.target.value)}
            placeholder={
              modoPresenca === 'linkedin'
                ? 'Ex: Como organizei o fluxo de atendimento e reduzi retrabalho na minha área...'
                : 'Ex: Cliente precisa de consultoria para estruturar planilhas financeiras e DRE mensal...'
            }
          />
        </div>

        <button
          type="button"
          className="btn-emerald"
          disabled={gerandoPresenca}
          onClick={async () => {
            setGerandoPresenca(true);
            try {
              const res = await gerarPresencaOuPropostaIA(modoPresenca, formData, contextoPresenca);
              setResultadoPresenca(res);
            } catch (err) {
              alert(err.message);
            } finally {
              setGerandoPresenca(false);
            }
          }}
        >
          {gerandoPresenca ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {gerandoPresenca
            ? 'Gerando com IA...'
            : modoPresenca === 'linkedin'
            ? 'Gerar Headlines, Sobre & Post LinkedIn'
            : 'Gerar Proposta Comercial & Análise de Riscos'}
        </button>

        {resultadoPresenca && (
          <div style={{ marginTop: '1rem', display: 'grid', gap: '0.85rem', fontSize: '0.85rem' }}>
            {modoPresenca === 'linkedin' ? (
              <>
                <div style={{ background: 'rgba(7,11,20,0.65)', padding: '0.9rem', borderRadius: '8px' }}>
                  <strong style={{ color: '#60a5fa' }}>3 Opções de Título (Headline) para o LinkedIn:</strong>
                  <ul style={{ margin: '6px 0 0 18px', color: 'var(--text-primary)' }}>
                    {(resultadoPresenca.headlines || []).map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                </div>
                <div style={{ background: 'rgba(7,11,20,0.65)', padding: '0.9rem', borderRadius: '8px' }}>
                  <strong style={{ color: '#34d399' }}>Seção &ldquo;Sobre&rdquo; Otimizada:</strong>
                  <p style={{ color: 'var(--text-secondary)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.sobre_otimizado}</p>
                </div>
                <div style={{ background: 'rgba(7,11,20,0.65)', padding: '0.9rem', borderRadius: '8px' }}>
                  <strong style={{ color: '#c084fc' }}>Post de Autoridade Pronto:</strong>
                  <p style={{ color: 'var(--text-secondary)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.post_autoridade}</p>
                </div>
              </>
            ) : (
              <>
                <div style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '0.9rem', borderRadius: '8px' }}>
                  <strong style={{ color: '#fbbf24' }}>⚠️ Análise de Red Flags (Escopo & Cliente):</strong>
                  <ul style={{ margin: '6px 0 0 18px', color: 'var(--text-secondary)' }}>
                    {(resultadoPresenca.analise_red_flags || []).map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
                <div style={{ background: 'rgba(7,11,20,0.65)', padding: '0.9rem', borderRadius: '8px' }}>
                  <strong style={{ color: '#34d399' }}>Proposta Comercial Pronta (Top Rated Playbook):</strong>
                  <p style={{ color: 'var(--text-primary)', marginTop: '6px', whiteSpace: 'pre-wrap' }}>{resultadoPresenca.proposta_comercial}</p>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Formulário Rápido de Dados Pessoais e Objetivo Alvo */}
      <div className="glass-panel animate-slide-up" style={{ padding: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <User size={22} color="var(--primary-color)" />
            <h2 style={{ color: 'var(--text-primary)', fontSize: '1.2rem' }}>Dados Pessoais & Cargo Alvo</h2>
          </div>
          {salvando && <span className="badge badge-green">Salvando automaticamente...</span>}
        </div>

        <div className="grid-2">
          <div className="input-group">
            <label>Nome Completo</label>
            <input type="text" name="nome" value={formData.nome} onChange={handleChange} placeholder="Seu nome completo" required />
          </div>
          <div className="input-group">
            <label>Cargo / Objetivo Principal (Usado para o Match Automático)</label>
            <input
              type="text"
              name="objetivo"
              value={formData.objetivo}
              onChange={handleChange}
              placeholder="Ex: Assistente Administrativo, Recursos Humanos, Eletricista"
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="input-group">
            <label>Cidade Alvo</label>
            <input type="text" name="cidade" value={formData.cidade} onChange={handleChange} placeholder="Ex: Itajaí" />
          </div>
          <div className="input-group">
            <label>Estado (UF)</label>
            <input type="text" name="estado" value={formData.estado} onChange={handleChange} placeholder="Ex: SC" maxLength={2} />
          </div>
          <div className="input-group">
            <label>Celular / WhatsApp</label>
            <input type="text" value={formData.tel1} onChange={(e) => handleTelefone(e, 'tel1')} placeholder="(00) 00000-0000" />
          </div>
        </div>

        <div className="grid-3">
          <div className="input-group">
            <label>Idade</label>
            <input type="text" name="idade" value={formData.idade} onChange={handleChange} placeholder="Ex: 25" />
          </div>
          <div className="input-group">
            <label>Estado Civil</label>
            <select name="estado_civil" value={formData.estado_civil} onChange={handleChange}>
              <option>Solteiro(a)</option>
              <option>Casado(a)</option>
              <option>Divorciado(a)</option>
              <option>União Estável</option>
            </select>
          </div>
          <div className="input-group">
            <label>CNH (Opcional)</label>
            <input type="text" name="cnh" value={formData.cnh} onChange={handleChange} placeholder="Ex: AB" />
          </div>
        </div>

        <div className="grid-2">
          <div className="input-group">
            <label>Rua / Avenida e Número</label>
            <input type="text" name="rua" value={formData.rua} onChange={handleChange} placeholder="Ex: Rua das Flores, 120" />
          </div>
          <div className="input-group">
            <label>Bairro</label>
            <input type="text" name="bairro" value={formData.bairro} onChange={handleChange} placeholder="Ex: Centro" />
          </div>
        </div>

        <div className="input-group">
          <label>Resumo Profissional ATS (Usado pela IA no Cálculo de Match)</label>
          <textarea
            name="resumo"
            value={formData.resumo || ''}
            onChange={handleChange}
            rows="2"
            placeholder="Ex: Profissional com experiência na área administrativa, atendimento ao cliente, controle de planilhas e foco em resultados..."
          />
        </div>

        <div className="input-group">
          <label>Principais Habilidades e Ferramentas (Separadas por vírgula)</label>
          <input
            type="text"
            name="habilidades"
            value={formData.habilidades || ''}
            onChange={handleChange}
            placeholder="Ex: Excel, Atendimento ao Cliente, Gestão de Rotinas, Pacote Office, Negociação"
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '1rem' }}>
          <button
            type="button"
            className="secondary"
            onClick={() => navigate('/app/curriculos')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <FileText size={18} /> Editar Experiências, Cursos & Exportar PDF/Word
          </button>

          <button onClick={salvarDados} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Save size={18} /> Salvar Dados Base
          </button>
        </div>
      </div>
    </div>
  );
}
