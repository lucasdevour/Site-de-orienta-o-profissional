import { useState, useEffect } from 'react';
import {
  Loader2, Search, Sparkles, ExternalLink, Copy, CheckCircle2,
  Target, Compass, FileDown, FileText, ShieldCheck, AlertTriangle, Check, Mic, BookmarkPlus, BookOpen, X, Building2, MapPin
} from 'lucide-react';
import { gerarCurriculoSobMedidaIA, avaliarEntrevistaSTAR, estudarGapIA } from '../services/aiService';
import { exportToPDF, exportToWord } from '../services/exportService';
import { authFetch, getUserEmail } from '../services/apiClient';

const AREAS_BRASIL = [
  'Assistente Administrativo', 'Recursos Humanos', 'Recepcionista',
  'Atendimento ao Cliente', 'Vendas / Comercial', 'Logística / Estoque',
  'Financeiro / Faturamento', 'Eletricista / Manutenção', 'TI / Suporte',
  'Produção / Operacional', 'Jovem Aprendiz'
];

const MODELOS_EXPORT = [
  { id: '1', nome: '1. Clássico Corporativo (Padrão Gupy/ATS)' },
  { id: '2', nome: '2. Moderno Minimalista' },
  { id: '3', nome: '3. Executivo Enxuto (1 Página)' },
  { id: '4', nome: '4. Criativo Azul' },
  { id: '5', nome: '5. Elegante Verde' },
  { id: '8', nome: '8. Tradicional Forte (Leitura Rápida RH)' },
  { id: '10', nome: '10. Profissional Tech & Dados' }
];

export default function Robo() {
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [modoBusca, setModoBusca] = useState('curriculo'); // 'curriculo' | 'livre' | 'colar'
  const [curriculoBase, setCurriculoBase] = useState({});
  const [vagas, setVagas] = useState([]);

  // Filtros de busca (inclui Funnel Screening de Modalidade e Nível)
  const [buscaConfig, setBuscaConfig] = useState({
    estado: 'SC',
    cidade: 'Itajaí',
    termos: '',
    modalidade: 'todos',
    nivel_filtro: 'todos'
  });

  // Simulador Interativo de Entrevista por Voz (IntervueAI + Banco STAR)
  const [respostasEntrevista, setRespostasEntrevista] = useState({});
  const [avaliacoesEntrevista, setAvaliacoesEntrevista] = useState({});
  const [avaliandoIdx, setAvaliandoIdx] = useState(null);
  const [gravandoIdx, setGravandoIdx] = useState(null);
  const [historiasStar, setHistoriasStar] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('bancoHistoriasStar') || '[]');
    } catch {
      return [];
    }
  });

  // Mini-Aula + Quiz por Gap (ai-lms + education-agent-skills)
  const [gapEstudoAtivo, setGapEstudoAtivo] = useState(null);
  const [carregandoGap, setCarregandoGap] = useState(false);
  const [respostasQuiz, setRespostasQuiz] = useState({});

  // Modo colar vaga avulsa (Gupy, LinkedIn, WhatsApp)
  const [vagaManual, setVagaManual] = useState({
    titulo: '',
    empresa: '',
    descricao: ''
  });

  // Estúdio IA (Injobman + HireMe + Job Matcher para a vaga selecionada)
  const [vagaSelecionada, setVagaSelecionada] = useState(null);
  const [resultadoIA, setResultadoIA] = useState(null);
  const [gerandoIA, setGerandoIA] = useState(false);
  const [curriculoAdaptado, setCurriculoAdaptado] = useState(null);
  const [modeloPdfId, setModeloPdfId] = useState('1');
  const [abaEstudio, setAbaEstudio] = useState('curriculo'); // 'curriculo' | 'gaps' | 'entrevista'
  const [copiadoMsg, setCopiadoMsg] = useState('');
  const [erroMsg, setErroMsg] = useState('');
  const [salvandoBase, setSalvandoBase] = useState(false);
  const [salvasMap, setSalvasMap] = useState({});

  const email = getUserEmail();

  // Carrega o currículo do candidato e inicia busca baseada no perfil
  useEffect(() => {
    const carregarPerfilEVagas = async () => {
      if (!email) {
        setLoading(false);
        return;
      }
      try {
        const [resCurr, resPref] = await Promise.all([
          authFetch(`/curriculo/${encodeURIComponent(email)}`),
          authFetch(`/preferencias/${encodeURIComponent(email)}`)
        ]);

        let currData = {};
        if (resCurr.ok) {
          currData = await resCurr.json();
          setCurriculoBase(currData || {});
        }

        let prefData = {};
        if (resPref.ok) {
          prefData = await resPref.json();
        }

        // Extrai cargos automaticamente do currículo do candidato
        const termosDoCurriculo = [
          currData?.objetivo,
          currData?.cargo1,
          currData?.cargo2
        ].filter(Boolean).join(', ');

        const estadoInicial = currData?.estado || prefData?.estado || 'SC';
        const cidadeInicial = currData?.cidade || prefData?.cidade || 'Itajaí';
        const termosIniciais = termosDoCurriculo || prefData?.termos || 'Assistente Administrativo, Recursos Humanos';

        const configInicial = {
          estado: estadoInicial,
          cidade: cidadeInicial,
          termos: termosIniciais
        };
        setBuscaConfig(configInicial);

        // Dispara busca inicial automática baseada no currículo
        await executarBusca(configInicial, currData);
      } catch (err) {
        console.error('Erro ao inicializar radar de vagas:', err);
      } finally {
        setLoading(false);
      }
    };
    carregarPerfilEVagas();
  }, [email]);

  const executarBusca = async (config, curr = curriculoBase) => {
    setSearching(true);
    try {
      const res = await authFetch('/buscar-vagas', {
        method: 'POST',
        body: JSON.stringify({
          email,
          estado: config.estado,
          cidade: config.cidade,
          termos: config.termos,
          modalidade: config.modalidade || 'todos',
          nivel_filtro: config.nivel_filtro || 'todos',
          curriculo: curr
        })
      });
      if (res.ok) {
        const data = await res.json();
        setVagas(data.vagas || []);
      }
    } catch (e) {
      console.error('Erro na busca de vagas:', e);
    } finally {
      setSearching(false);
    }
  };

  const salvarNoKanban = async (vaga, idx) => {
    try {
      const res = await authFetch('/candidaturas', {
        method: 'POST',
        body: JSON.stringify({
          titulo: vaga.titulo || 'Vaga',
          empresa: vaga.empresa || 'Empresa',
          cidade: vaga.cidade || '',
          plataforma: vaga.plataforma || '',
          link: vaga.link || '',
          match_score: vaga.match?.match_score || 0,
          status: 'salva',
          notas: ''
        })
      });
      if (res.ok) {
        setSalvasMap((prev) => ({ ...prev, [idx]: true }));
      }
    } catch (e) {
      console.error('Erro ao salvar no Kanban:', e);
    }
  };

  const buscarPorMeuCurriculo = () => {
    setModoBusca('curriculo');
    const termosAuto = [
      curriculoBase?.objetivo,
      curriculoBase?.cargo1,
      curriculoBase?.cargo2
    ].filter(Boolean).join(', ') || buscaConfig.termos || 'Assistente Administrativo';

    const novaConfig = {
      estado: curriculoBase?.estado || buscaConfig.estado || 'SC',
      cidade: curriculoBase?.cidade || buscaConfig.cidade || 'Itajaí',
      termos: termosAuto
    };
    setBuscaConfig(novaConfig);
    executarBusca(novaConfig, curriculoBase);
  };

  const abrirEstudioIAParaVaga = async (vaga) => {
    setVagaSelecionada(vaga);
    setGerandoIA(true);
    setResultadoIA(null);
    setAbaEstudio('curriculo');

    // Rola suavemente até o Estúdio IA
    setTimeout(() => {
      const el = document.getElementById('estudio-ia-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 150);

    try {
      const resIA = await gerarCurriculoSobMedidaIA(
        { ...curriculoBase, email: email || curriculoBase.email },
        vaga
      );
      setResultadoIA(resIA);

      // Cria uma cópia do currículo do candidato com os campos otimizados pela IA para aquela vaga
      setCurriculoAdaptado({
        ...curriculoBase,
        nome: curriculoBase.nome || 'Candidato(a)',
        email: curriculoBase.email || email || '',
        objetivo: resIA.curriculo_otimizado?.objetivo || vaga.titulo || curriculoBase.objetivo,
        resumo: resIA.curriculo_otimizado?.resumo || curriculoBase.resumo || '',
        habilidades: resIA.curriculo_otimizado?.habilidades || curriculoBase.habilidades || '',
        empresa1: curriculoBase.empresa1 || 'Experiência Profissional',
        cargo1: curriculoBase.cargo1 || vaga.titulo,
        periodo1: curriculoBase.periodo1 || 'Recente',
        funcoes1: resIA.curriculo_otimizado?.funcoes1 || curriculoBase.funcoes1 || '',
        funcoes2: resIA.curriculo_otimizado?.funcoes2 || curriculoBase.funcoes2 || '',
        adicionais: resIA.curriculo_otimizado?.adicionais || curriculoBase.adicionais || ''
      });
    } catch (err) {
      console.error('Erro ao gerar adaptação IA:', err);
    } finally {
      setGerandoIA(false);
    }
  };

  const salvarCurriculoAdaptadoComoPrincipal = async () => {
    if (!curriculoAdaptado || !email) return;
    setSalvandoBase(true);
    try {
      await authFetch('/curriculo', {
        method: 'POST',
        body: JSON.stringify({ ...curriculoAdaptado, email })
      });
      setCurriculoBase(curriculoAdaptado);
      copiarFeedback('Currículo salvo como principal!');
    } catch (e) {
      alert('Erro ao salvar no banco.');
    } finally {
      setSalvandoBase(false);
    }
  };

  const copiarFeedback = (msg) => {
    setCopiadoMsg(msg);
    setTimeout(() => setCopiadoMsg(''), 2800);
  };

  const copiarTexto = (texto, label) => {
    if (!texto) return;
    navigator.clipboard.writeText(texto);
    copiarFeedback(`${label} copiado!`);
  };

  const iniciarReconhecimentoVoz = (idx) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Seu navegador não suporta reconhecimento de voz nativo. Use o Google Chrome/Edge ou digite sua resposta abaixo.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setGravandoIdx(idx);

    recognition.onresult = (event) => {
      const transcricao = event.results[0][0].transcript;
      setRespostasEntrevista((prev) => ({
        ...prev,
        [idx]: `${prev[idx] ? prev[idx] + ' ' : ''}${transcricao}`
      }));
    };
    recognition.onerror = () => setGravandoIdx(null);
    recognition.onend = () => setGravandoIdx(null);
    recognition.start();
  };

  const avaliarResposta = async (idx, pergunta) => {
    const resp = respostasEntrevista[idx] || '';
    if (resp.trim().length < 10) {
      setErroMsg('Fale no microfone ou digite sua resposta antes de avaliar.');
      return;
    }
    setErroMsg('');
    setAvaliandoIdx(idx);
    try {
      const res = await avaliarEntrevistaSTAR(pergunta, resp, vagaSelecionada?.titulo || 'Vaga');
      setAvaliacoesEntrevista((prev) => ({ ...prev, [idx]: res }));
    } catch (err) {
      setErroMsg(err.message);
    } finally {
      setAvaliandoIdx(null);
    }
  };

  const salvarHistoriaNoBanco = (pergunta, texto) => {
    if (!texto) return;
    const novaLista = [{ pergunta, historia: texto, data: new Date().toLocaleDateString('pt-BR') }, ...historiasStar].slice(0, 12);
    setHistoriasStar(novaLista);
    localStorage.setItem('bancoHistoriasStar', JSON.stringify(novaLista));
    copiarFeedback('História STAR salva no seu Banco Pessoal!');
  };

  const abrirMiniAulaGap = async (gap) => {
    setCarregandoGap(true);
    setGapEstudoAtivo(null);
    setRespostasQuiz({});
    setErroMsg('');
    try {
      const res = await estudarGapIA(gap, vagaSelecionada?.titulo || 'Vaga');
      setGapEstudoAtivo(res);
    } catch (err) {
      setErroMsg(err.message);
    } finally {
      setCarregandoGap(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <Loader2 size={38} className="animate-spin mx-auto" style={{ color: 'var(--primary-color)', marginBottom: '1rem' }} />
        <p style={{ color: 'var(--text-secondary)' }}>Analisando seu currículo e buscando vagas com Match...</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1040px', margin: '0 auto', paddingBottom: '4rem' }}>
      {/* Header Principal */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '0.25rem' }}>
            Vagas &amp; Estúdio IA
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Encontre vagas alinhadas ao seu currículo ou cole qualquer vaga externa para adaptar seu CV e treinar para a entrevista.
          </p>
        </div>
      </div>

      {erroMsg && (
        <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.3)', color: 'var(--accent-rose)', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{erroMsg}</span>
          <button type="button" className="secondary" onClick={() => setErroMsg('')} style={{ padding: '4px 8px', fontSize: '0.75rem' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Seletor de Modo Compacto */}
      <div className="tab-bar" style={{ marginBottom: '1.25rem' }}>
        <button
          type="button"
          onClick={buscarPorMeuCurriculo}
          className={`tab-btn ${modoBusca === 'curriculo' ? 'active' : ''}`}
        >
          <Target size={15} /> Match com Meu Currículo
        </button>
        <button
          type="button"
          onClick={() => setModoBusca('livre')}
          className={`tab-btn ${modoBusca === 'livre' ? 'active' : ''}`}
        >
          <Compass size={15} /> Explorar Vagas
        </button>
        <button
          type="button"
          onClick={() => setModoBusca('colar')}
          className={`tab-btn ${modoBusca === 'colar' ? 'active' : ''}`}
        >
          <Sparkles size={15} /> Colar Vaga Externa
        </button>
      </div>

      {/* Painel de Busca ou Colagem */}
      {modoBusca !== 'colar' ? (
        <div className="glass-panel animate-fade-in" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.05rem' }}>
              {modoBusca === 'curriculo'
                ? 'Vagas alinhadas ao seu Currículo Base'
                : 'Pesquisa livre de vagas'}
            </h3>
            {curriculoBase?.objetivo && modoBusca === 'curriculo' && (
              <span className="badge badge-green">
                Objetivo: {curriculoBase.objetivo}
              </span>
            )}
          </div>

          <div className="grid-3" style={{ marginBottom: '1rem' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label>Estado (UF)</label>
              <input
                type="text"
                value={buscaConfig.estado}
                onChange={e => setBuscaConfig({ ...buscaConfig, estado: e.target.value.toUpperCase() })}
                placeholder="SC"
                maxLength={2}
              />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label>Cidade</label>
              <input
                type="text"
                value={buscaConfig.cidade}
                onChange={e => setBuscaConfig({ ...buscaConfig, cidade: e.target.value })}
                placeholder="Ex: Itajaí, São Paulo, Curitiba"
              />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label>Cargos ou Áreas Desejadas</label>
              <input
                type="text"
                value={buscaConfig.termos}
                onChange={e => setBuscaConfig({ ...buscaConfig, termos: e.target.value })}
                placeholder="Ex: Analista Financeiro, Logística, Vendas"
              />
            </div>
          </div>

          {/* Filtros Duros de Modalidade e Nível (Funnel Screening) */}
          <div className="grid-2" style={{ marginBottom: '1rem' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label>Modalidade de Trabalho</label>
              <select
                value={buscaConfig.modalidade}
                onChange={(e) => setBuscaConfig({ ...buscaConfig, modalidade: e.target.value })}
              >
                <option value="todos">Todas (Remoto, Híbrido ou Presencial)</option>
                <option value="remoto">Somente Remoto / Home Office</option>
                <option value="hibrido">Híbrido</option>
                <option value="presencial">Presencial</option>
              </select>
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label>Nível / Senioridade</label>
              <select
                value={buscaConfig.nivel_filtro}
                onChange={(e) => setBuscaConfig({ ...buscaConfig, nivel_filtro: e.target.value })}
              >
                <option value="todos">Todos os Níveis</option>
                <option value="estagio">Estágio / Jovem Aprendiz</option>
                <option value="junior">Júnior / Auxiliar / Assistente</option>
                <option value="pleno">Pleno / Analista</option>
                <option value="senior">Sênior / Coordenação / Gestão</option>
              </select>
            </div>
          </div>

          {/* Atalhos Rápidos de Áreas Brasileiras */}
          <div style={{ marginBottom: '1.25rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              Sugestões rápidas de áreas (clique para adicionar/remover da pesquisa):
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {AREAS_BRASIL.map(area => {
                const selecionado = buscaConfig.termos.toLowerCase().includes(area.toLowerCase());
                return (
                  <button
                    key={area}
                    type="button"
                    className={`tag-button ${selecionado ? 'selected' : ''}`}
                    onClick={() => {
                      let lista = buscaConfig.termos.split(',').map(t => t.trim()).filter(Boolean);
                      if (selecionado) {
                        lista = lista.filter(t => t.toLowerCase() !== area.toLowerCase());
                      } else {
                        lista.push(area);
                      }
                      setBuscaConfig({ ...buscaConfig, termos: lista.join(', ') });
                    }}
                  >
                    {selecionado ? '✓ ' : '+ '}{area}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => executarBusca(buscaConfig, curriculoBase)}
            disabled={searching}
            className="btn-emerald"
            style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
          >
            {searching ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
            {searching ? 'Buscando vagas reais e calculando seu Match ATS...' : 'Buscar Vagas e Calcular Meu Match Agora'}
          </button>

          {/* Radar Multi-Plataforma Brasil (Live Job Hunter) */}
          <div style={{
            marginTop: '1.15rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.6rem'
          }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <strong>Abrir busca nos portais:</strong> filtrar por <em>&ldquo;{(buscaConfig.termos || 'Vagas').split(',')[0].trim()}&rdquo;</em> e colar na aba Colar Vaga Externa
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {[
                {
                  nome: 'Gupy Portal',
                  url: `https://portal.gupy.io/job-search/term=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}`
                },
                {
                  nome: 'LinkedIn Brasil',
                  url: `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}&location=${encodeURIComponent(`${buscaConfig.cidade || ''} ${buscaConfig.estado || 'Brasil'}`.trim())}`
                },
                {
                  nome: 'Indeed BR',
                  url: `https://br.indeed.com/jobs?q=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}&l=${encodeURIComponent(`${buscaConfig.cidade || ''} ${buscaConfig.estado || ''}`.trim())}`
                },
                {
                  nome: 'Catho',
                  url: `https://www.catho.com.br/vagas/?q=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}`
                },
                {
                  nome: 'InfoJobs',
                  url: `https://www.infojobs.com.br/empregos.aspx?Palabra=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}`
                },
                {
                  nome: 'Jobbol',
                  url: `https://www.jobbol.com.br/vagas/?q=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}`
                },
                {
                  nome: 'Glassdoor BR',
                  url: `https://www.glassdoor.com.br/Vaga/brasil-vagas-SRCH_IL.0,6_IN36.htm?sc.keyword=${encodeURIComponent((buscaConfig.termos || '').split(',')[0].trim())}`
                }
              ].map((portal) => (
                <a
                  key={portal.nome}
                  href={portal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="badge badge-blue"
                  style={{ textDecoration: 'none', padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
                >
                  {portal.nome} <ExternalLink size={11} />
                </a>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel animate-fade-in" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: '1.08rem', marginBottom: '0.35rem' }}>
            Analisar vaga externa e gerar currículo sob medida
          </h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
            Cole os dados de qualquer vaga que você viu na internet. Nossa IA vai mostrar o que falta para você ser um Match e gerar um currículo adaptado para ela.
          </p>

          <div className="grid-2">
            <div className="input-group">
              <label>Nome do Cargo da Vaga</label>
              <input
                type="text"
                value={vagaManual.titulo}
                onChange={e => setVagaManual({ ...vagaManual, titulo: e.target.value })}
                placeholder="Ex: Assistente de Logística / Analista de RH"
              />
            </div>
            <div className="input-group">
              <label>Nome da Empresa (Opcional)</label>
              <input
                type="text"
                value={vagaManual.empresa}
                onChange={e => setVagaManual({ ...vagaManual, empresa: e.target.value })}
                placeholder="Ex: WEG, Mercado Livre, Empresa Local"
              />
            </div>
          </div>

          <div className="input-group">
            <label>Descrição / Requisitos da Vaga</label>
            <textarea
              rows={4}
              value={vagaManual.descricao}
              onChange={e => setVagaManual({ ...vagaManual, descricao: e.target.value })}
              placeholder="Cole aqui as atividades e requisitos pedidos na vaga..."
            />
          </div>

          <button
            type="button"
            className="btn-emerald"
            onClick={() => {
              if (!vagaManual.titulo && !vagaManual.descricao) {
                alert('Preencha pelo menos o cargo ou a descrição da vaga!');
                return;
              }
              abrirEstudioIAParaVaga({
                titulo: vagaManual.titulo || 'Vaga Selecionada',
                empresa: vagaManual.empresa || 'Empresa Contratante',
                cidade: buscaConfig.cidade || 'Brasil',
                descricao: vagaManual.descricao,
                plataforma: 'Vaga Externa'
              });
            }}
            style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
          >
            <Sparkles size={18} /> Diagnosticar Match e Gerar Novo Currículo para Esta Vaga
          </button>
        </div>
      )}

      {/* Lista de Vagas com Termômetro de Match e Diagnóstico de Gaps */}
      {modoBusca !== 'colar' && vagas.length > 0 && (
        <div style={{ marginBottom: '2.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem' }}>
                📋 Oportunidades Encontradas ({vagas.length})
              </h3>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Ordenadas da maior para a menor compatibilidade com seu currículo
              </span>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
                const header = 'Titulo;Empresa;Cidade;Plataforma;Match_ATS_%;Nota_RH_%;Risco;Link\n';
                const rows = vagas.map((v) => [
                  esc(v.titulo),
                  esc(v.empresa),
                  esc(v.cidade),
                  esc(v.plataforma),
                  v.match?.match_score || 0,
                  v.match?.hr_score || 0,
                  esc(v.recruitxray?.risk_category || 'LOW'),
                  esc(v.link)
                ].join(';')).join('\n');
                const blob = new Blob(['\ufeff' + header + rows], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'vagas_match_carreira_ia.csv';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }}
              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
            >
              <FileDown size={15} /> Exportar Vagas (.CSV)
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {vagas.map((vaga, idx) => {
              const match = vaga.match || { match_score: 0, match_tier: 'Sem currículo', matched_keywords: [], missing_keywords: [], tailoring_action: 'Cadastre seu currículo para calcular o Match.', tem_curriculo_completo: false };
              const xray = vaga.recruitxray || { badge_label: 'Baixo Risco', risk_score: 10, brutal_truth: '' };
              const score = typeof match.match_score === 'number' ? match.match_score : 0;

              return (
                <div key={idx} className="card-interactive">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <h4 style={{ fontSize: '1.2rem', color: '#fff', marginBottom: '0.25rem' }}>
                        {vaga.titulo}
                      </h4>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Building2 size={13} /> <strong>{vaga.empresa || 'Empresa Confidencial'}</strong></span>
                        <span>•</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><MapPin size={13} /> {vaga.cidade}</span>
                        <span>•</span>
                        <span>{vaga.plataforma}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className={`badge ${score >= 78 ? 'badge-green' : score >= 55 ? 'badge-blue' : 'badge-amber'}`} style={{ fontSize: '0.82rem', padding: '5px 11px' }}>
                        Match ATS: {score}% ({match.match_tier})
                      </span>
                      {typeof match.hr_score === 'number' && (
                        <span className="badge badge-purple" style={{ fontSize: '0.8rem', padding: '5px 10px' }}>
                          Nota RH: {match.hr_score}%
                        </span>
                      )}
                      <span className={`badge ${xray.risk_score > 60 ? 'badge-rose' : 'badge-green'}`}>
                        <ShieldCheck size={14} /> {xray.badge_label}
                      </span>
                    </div>
                  </div>

                  {/* Barra de Progresso do Match */}
                  <div className="progress-track" style={{ height: '7px', marginBottom: '0.9rem' }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${score}%`,
                        background: score >= 78 ? 'var(--gradient-emerald)' : 'var(--gradient-brand)'
                      }}
                    />
                  </div>

                  {vaga.descricao && (
                    <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '0.9rem', lineHeight: 1.55 }}>
                      {vaga.descricao}
                    </p>
                  )}

                  {/* Raio-X Rápido: O que você tem vs O que falta para ser um Match */}
                  <div className="grid-2" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '0.85rem', gap: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-emerald)', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Pontos em comum com seu currículo
                      </div>
                      <div style={{ fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                        {match.matched_keywords && match.matched_keywords.length > 0
                          ? match.matched_keywords.join(', ')
                          : vaga.termo || 'Alinhado à sua busca'}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-amber)', textTransform: 'uppercase', marginBottom: '4px' }}>
                        O que fazer para subir seu Match
                      </div>
                      <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                        {match.tailoring_action || 'Clique abaixo para a IA adaptar seu currículo com as palavras-chave desta vaga.'}
                      </div>
                    </div>
                  </div>

                  {/* Citações Verificáveis do Currículo */}
                  {match.evidencias && match.evidencias.length > 0 && (
                    <div style={{ background: 'rgba(59, 130, 246, 0.06)', border: '1px solid rgba(59, 130, 246, 0.18)', borderRadius: '8px', padding: '0.7rem 0.9rem', marginBottom: '1rem' }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#93c5fd', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Evidências citadas do seu currículo
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
                        {match.evidencias.slice(0, 3).map((ev, eIdx) => (
                          <div key={eIdx}>
                            <strong style={{ color: '#e2e8f0' }}>{ev.keyword}</strong> → <em>{ev.secao}</em>: &ldquo;{ev.trecho}&rdquo;
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => abrirEstudioIAParaVaga(vaga)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '0.88rem' }}
                    >
                      <Sparkles size={16} /> Adaptar Meu Currículo & Ver Como Dar 100% Match (IA)
                    </button>

                    <button
                      type="button"
                      className="secondary"
                      onClick={() => salvarNoKanban(vaga, idx)}
                      style={{ padding: '10px 14px', fontSize: '0.85rem', color: salvasMap[idx] ? '#34d399' : undefined, borderColor: salvasMap[idx] ? '#10b981' : undefined }}
                    >
                      {salvasMap[idx] ? <><Check size={15} /> Salva no Kanban</> : <><BookmarkPlus size={15} /> Salvar no Kanban</>}
                    </button>

                    {vaga.link && (
                      <a
                        href={vaga.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '10px 16px',
                          fontSize: '0.86rem',
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-primary)',
                          borderRadius: '10px',
                          textDecoration: 'none',
                          fontWeight: 600
                        }}
                      >
                        Abrir Vaga Original <ExternalLink size={15} />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== ESTÚDIO IA: INJOBMAN + HIREME + JOB MATCHER ==================== */}
      <div id="estudio-ia-section">
        {gerandoIA && (
          <div className="glass-panel animate-fade-in" style={{ padding: '3rem 2rem', textAlign: 'center', border: '1px solid var(--primary-color)' }}>
            <Loader2 size={42} className="animate-spin mx-auto" style={{ color: 'var(--primary-color)', marginBottom: '1rem' }} />
            <h3 style={{ fontSize: '1.3rem', marginBottom: '0.5rem' }}>
              A IA está construindo seu Currículo Sob Medida para &ldquo;{vagaSelecionada?.titulo}&rdquo;...
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Módulos <strong>Job Matcher</strong>, <strong>Injobman</strong> e <strong>HireMe</strong> reescrevendo seu objetivo, experiências, plano de ação e perguntas da entrevista.
            </p>
          </div>
        )}

        {!gerandoIA && resultadoIA && curriculoAdaptado && (
          <div className="glass-panel animate-slide-up" style={{ padding: '2rem', border: '2px solid var(--primary-color)' }}>
            {/* Cabeçalho do Estúdio IA */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <div>
                <span className="badge badge-purple" style={{ marginBottom: '0.4rem' }}>
                  ESTÚDIO IA • CURRÍCULO & PREPARAÇÃO PERSONALIZADA
                </span>
                <h2 style={{ fontSize: '1.5rem', color: '#fff' }}>
                  {vagaSelecionada?.titulo} — {vagaSelecionada?.empresa}
                </h2>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div className="badge badge-amber" style={{ fontSize: '0.84rem', padding: '5px 11px' }}>
                  Antes: {resultadoIA.match_atual}%
                </div>
                <span style={{ fontWeight: 700, color: 'var(--accent-emerald)' }}>→</span>
                <div className="badge badge-green" style={{ fontSize: '0.88rem', padding: '5px 12px' }}>
                  Novo Match IA: {resultadoIA.match_pos_otimizacao}%
                </div>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => { setResultadoIA(null); setVagaSelecionada(null); }}
                  title="Fechar Estúdio IA"
                  style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                >
                  <X size={15} /> Fechar
                </button>
              </div>
            </div>

            {copiadoMsg && (
              <div style={{ marginBottom: '1rem', padding: '10px 14px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', borderRadius: '8px', color: 'var(--accent-emerald)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={17} /> {copiadoMsg}
              </div>
            )}

            {/* Abas do Estúdio IA */}
            <div className="tab-bar" style={{ marginBottom: '1.25rem' }}>
              <button
                type="button"
                onClick={() => setAbaEstudio('curriculo')}
                className={`tab-btn ${abaEstudio === 'curriculo' ? 'active' : ''}`}
              >
                <FileText size={15} /> 1. Novo Currículo Gerado
              </button>
              <button
                type="button"
                onClick={() => setAbaEstudio('gaps')}
                className={`tab-btn ${abaEstudio === 'gaps' ? 'active' : ''}`}
              >
                <Target size={15} /> 2. Gaps, Mini-Aulas &amp; Carta
              </button>
              <button
                type="button"
                onClick={() => setAbaEstudio('entrevista')}
                className={`tab-btn ${abaEstudio === 'entrevista' ? 'active' : ''}`}
              >
                <Mic size={15} /> 3. Entrevista STAR &amp; Salário
              </button>
            </div>

            {/* ABA 1: NOVO CURRÍCULO GERADO PELA IA + EXPORTAÇÃO IMEDIATA */}
            {abaEstudio === 'curriculo' && (
              <div className="animate-fade-in">
                <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', padding: '0.9rem 1rem', marginBottom: '1rem', fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                  <strong>Currículo Sob Medida:</strong> versão reescrita para a vaga de <strong>{vagaSelecionada?.titulo}</strong>. Revise os campos abaixo e baixe em PDF ou Word.
                </div>

                {resultadoIA.verificacao_fatos && (
                  <div style={{
                    background: resultadoIA.verificacao_fatos.aprovado ? 'rgba(59, 130, 246, 0.08)' : 'rgba(245, 158, 11, 0.12)',
                    border: resultadoIA.verificacao_fatos.aprovado ? '1px solid rgba(59, 130, 246, 0.25)' : '1px solid rgba(245, 158, 11, 0.4)',
                    borderRadius: '8px',
                    padding: '0.8rem 1rem',
                    marginBottom: '1.1rem',
                    fontSize: '0.83rem'
                  }}>
                    <strong>Verificador Anti-Alucinação:</strong>{' '}
                    {resultadoIA.verificacao_fatos.aprovado
                      ? 'Nenhuma empresa ou métrica inventada detectada. Clichês genéricos filtrados.'
                      : resultadoIA.verificacao_fatos.alertas.join(' ')}
                  </div>
                )}

                <div className="input-group">
                  <label>Objetivo Profissional Otimizado para a Vaga</label>
                  <input
                    type="text"
                    value={curriculoAdaptado.objetivo}
                    onChange={e => setCurriculoAdaptado({ ...curriculoAdaptado, objetivo: e.target.value })}
                  />
                </div>

                <div className="grid-2">
                  <div className="input-group">
                    <label>Empresa 1</label>
                    <input
                      type="text"
                      value={curriculoAdaptado.empresa1}
                      onChange={e => setCurriculoAdaptado({ ...curriculoAdaptado, empresa1: e.target.value })}
                    />
                  </div>
                  <div className="input-group">
                    <label>Cargo 1</label>
                    <input
                      type="text"
                      value={curriculoAdaptado.cargo1}
                      onChange={e => setCurriculoAdaptado({ ...curriculoAdaptado, cargo1: e.target.value })}
                    />
                  </div>
                </div>

                <div className="input-group">
                  <label>Funções / Resultados da Experiência 1 (Reescritos com Palavras-Chave ATS)</label>
                  <textarea
                    rows={4}
                    value={curriculoAdaptado.funcoes1}
                    onChange={e => setCurriculoAdaptado({ ...curriculoAdaptado, funcoes1: e.target.value })}
                  />
                </div>

                <div className="input-group">
                  <label>Competências-Chave e Informações Adicionais Destacadas</label>
                  <textarea
                    rows={3}
                    value={curriculoAdaptado.adicionais}
                    onChange={e => setCurriculoAdaptado({ ...curriculoAdaptado, adicionais: e.target.value })}
                  />
                </div>

                {/* Barra de Exportação Direta em PDF / Word */}
                <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '1.15rem', marginTop: '1.25rem' }}>
                  <h4 style={{ marginBottom: '0.75rem', fontSize: '0.95rem' }}>
                    Exportar Currículo Otimizado
                  </h4>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                      value={modeloPdfId}
                      onChange={e => setModeloPdfId(e.target.value)}
                      style={{ flex: 2, minWidth: '220px' }}
                    >
                      {MODELOS_EXPORT.map(m => (
                        <option key={m.id} value={m.id}>{m.nome}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => exportToPDF(curriculoAdaptado, modeloPdfId)}
                      style={{ background: '#DC2626', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <FileDown size={18} /> Baixar em PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => exportToWord(curriculoAdaptado, modeloPdfId)}
                      style={{ background: '#2563EB', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <FileText size={18} /> Baixar em Word (.DOC)
                    </button>

                    <button
                      type="button"
                      className="secondary"
                      disabled={salvandoBase}
                      onClick={salvarCurriculoAdaptadoComoPrincipal}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Check size={16} /> {salvandoBase ? 'Salvando...' : 'Definir como Principal'}
                    </button>

                    <button
                      type="button"
                      className="btn-emerald"
                      onClick={async () => {
                        try {
                          const r = await authFetch('/curriculos-adaptados', {
                            method: 'POST',
                            body: JSON.stringify({
                              titulo_vaga: vagaSelecionada?.titulo || curriculoAdaptado.objetivo || 'Vaga',
                              empresa: vagaSelecionada?.empresa || '',
                              match_score: resultadoIA?.match_pos_otimizacao || 85,
                              dados: curriculoAdaptado
                            })
                          });
                          if (r.ok) copiarFeedback('Versão salva no Histórico (aba Candidaturas)!');
                        } catch (err) {
                          console.error(err);
                        }
                      }}
                    >
                      <BookmarkPlus size={16} /> Salvar Versão p/ Esta Vaga
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ABA 2: O QUE FAZER PARA SER UM MATCH + CARTA DE APRESENTAÇÃO */}
            {abaEstudio === 'gaps' && (
              <div className="animate-fade-in">
                <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
                  <div style={{ background: 'rgba(16, 185, 129, 0.06)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '10px', padding: '1.1rem' }}>
                    <h4 style={{ color: 'var(--accent-emerald)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>
                      Pontos Fortes que Você Já Tem
                    </h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {(resultadoIA.pontos_fortes || []).map((pf, i) => (
                        <span key={i} className="badge badge-green">{pf}</span>
                      ))}
                    </div>
                  </div>

                  <div style={{ background: 'rgba(245, 158, 11, 0.06)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '10px', padding: '1.1rem' }}>
                    <h4 style={{ color: 'var(--accent-amber)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>
                      Palavras-Chave que Faltavam (Clique para Estudar + Quiz)
                    </h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {(resultadoIA.gaps_faltantes || []).length > 0 ? (
                        resultadoIA.gaps_faltantes.map((gap, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => abrirMiniAulaGap(gap)}
                            className="badge badge-amber"
                            style={{ cursor: 'pointer', padding: '5px 11px', boxShadow: 'none' }}
                          >
                            <BookOpen size={12} /> Estudar: {gap}
                          </button>
                        ))
                      ) : (
                        <span className="badge badge-green">Todas as palavras-chave cobertas!</span>
                      )}
                    </div>
                  </div>
                </div>

                {(carregandoGap || gapEstudoAtivo) && (
                  <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.35)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem' }}>
                    {carregandoGap ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#93c5fd', fontSize: '0.9rem' }}>
                        <Loader2 size={18} className="animate-spin" /> Gerando mini-aula prática e quiz sobre o requisito...
                      </div>
                    ) : (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '8px' }}>
                          <h4 style={{ color: '#60a5fa', fontSize: '1.02rem' }}>
                            Mini-Aula Express: {gapEstudoAtivo.gap}
                          </h4>
                          <button type="button" className="secondary" onClick={() => setGapEstudoAtivo(null)} style={{ padding: '4px 10px', fontSize: '0.75rem' }}>
                            Fechar
                          </button>
                        </div>
                        <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.55, marginBottom: '0.85rem' }}>
                          {gapEstudoAtivo.resumo_rapido}
                        </p>
                        <div style={{ marginBottom: '1rem' }}>
                          <strong style={{ fontSize: '0.82rem', color: '#34d399' }}>Plano de Estudo em 3 Passos:</strong>
                          <ul style={{ margin: '4px 0 0 18px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                            {(gapEstudoAtivo.plano_estudo_passos || []).map((p, idxP) => (
                              <li key={idxP}>{p}</li>
                            ))}
                          </ul>
                        </div>

                        {gapEstudoAtivo.quiz && gapEstudoAtivo.quiz.length > 0 && (
                          <div style={{ borderTop: '1px solid rgba(148,163,184,0.2)', paddingTop: '0.85rem' }}>
                            <strong style={{ fontSize: '0.84rem', color: '#c084fc', display: 'block', marginBottom: '0.6rem' }}>
                              Teste Rápido (Quiz):
                            </strong>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                              {gapEstudoAtivo.quiz.map((q, qIdx) => {
                                const escolhida = respostasQuiz[qIdx];
                                const respondeu = typeof escolhida === 'number';
                                return (
                                  <div key={qIdx} style={{ background: 'rgba(7, 11, 20, 0.65)', padding: '0.85rem', borderRadius: '8px' }}>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff', marginBottom: '0.5rem' }}>
                                      {qIdx + 1}. {q.pergunta}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      {(q.opcoes || []).map((op, opIdx) => {
                                        const ehCorreta = opIdx === q.correta_idx;
                                        const selecionada = escolhida === opIdx;
                                        let bg = 'rgba(255,255,255,0.04)';
                                        let border = '1px solid var(--border-color)';
                                        if (respondeu) {
                                          if (ehCorreta) {
                                            bg = 'rgba(16,185,129,0.2)';
                                            border = '1px solid #10b981';
                                          } else if (selecionada) {
                                            bg = 'rgba(244,63,94,0.2)';
                                            border = '1px solid #f43f5e';
                                          }
                                        }
                                        return (
                                          <button
                                            key={opIdx}
                                            type="button"
                                            onClick={() => setRespostasQuiz((prev) => ({ ...prev, [qIdx]: opIdx }))}
                                            style={{
                                              textAlign: 'left',
                                              justifyContent: 'flex-start',
                                              padding: '7px 11px',
                                              fontSize: '0.8rem',
                                              background: bg,
                                              border,
                                              boxShadow: 'none',
                                              color: 'var(--text-primary)'
                                            }}
                                          >
                                            {op}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    {respondeu && q.explicacao && (
                                      <div style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', marginTop: '6px' }}>
                                        Dica: {q.explicacao}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '1.15rem', marginBottom: '1.25rem' }}>
                  <h4 style={{ color: '#60a5fa', marginBottom: '0.75rem' }}>
                    Plano de Ação: O que fazer para conquistar esta vaga
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(resultadoIA.o_que_fazer_para_match || []).map((acao, i) => (
                      <div key={i} style={{ fontSize: '0.9rem', color: 'var(--text-primary)', display: 'flex', gap: '8px' }}>
                        <span style={{ color: '#34d399', fontWeight: 700 }}>{i + 1}.</span>
                        <span>{acao}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <h4 style={{ color: 'var(--accent-emerald)' }}>Carta de Apresentação / Mensagem para o Recrutador</h4>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => copiarTexto(resultadoIA.carta_apresentacao, 'Carta de Apresentação')}
                      style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Copy size={14} /> Copiar Mensagem
                    </button>
                  </div>
                  <pre style={{
                    background: 'rgba(7, 11, 20, 0.75)',
                    border: '1px solid var(--border-color)',
                    padding: '1rem',
                    borderRadius: '10px',
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: '0.88rem',
                    lineHeight: 1.6,
                    color: 'var(--text-primary)'
                  }}>
                    {resultadoIA.carta_apresentacao}
                  </pre>
                </div>
              </div>
            )}

            {/* ABA 3: SIMULADOR INTERATIVO DE ENTREVISTA (VOZ/TEXTO STAR) & BANCO STAR & SALÁRIO */}
            {abaEstudio === 'entrevista' && (
              <div className="animate-fade-in">
                <h4 style={{ color: '#c084fc', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Mic size={18} /> Simulador Interativo de Entrevista por Voz ou Texto (Método STAR)
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
                  {(resultadoIA.perguntas_entrevista || []).map((item, i) => {
                    const avaliacao = avaliacoesEntrevista[i];
                    return (
                      <div key={i} style={{ background: 'rgba(7, 11, 20, 0.7)', border: '1px solid var(--border-color)', padding: '1.2rem', borderRadius: '10px' }}>
                        <div style={{ fontWeight: 700, color: '#fff', marginBottom: '0.45rem', fontSize: '0.96rem' }}>
                          Pergunta {i + 1}: &ldquo;{item.pergunta}&rdquo;
                        </div>
                        <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: '0.85rem' }}>
                          <strong style={{ color: 'var(--accent-emerald)' }}>Roteiro de Resposta STAR:</strong> {item.resposta_star}
                        </div>

                        {/* Área de Prática com Microfone */}
                        <div style={{ background: 'rgba(17, 26, 46, 0.65)', padding: '0.85rem', borderRadius: '8px', border: '1px solid rgba(139, 92, 246, 0.25)' }}>
                          <textarea
                            rows="2"
                            value={respostasEntrevista[i] || ''}
                            onChange={(e) => setRespostasEntrevista((prev) => ({ ...prev, [i]: e.target.value }))}
                            placeholder="Clique em 'Responder Falando' ou digite aqui como você responderia usando Situação, Tarefa, Ação e Resultado..."
                            style={{ fontSize: '0.85rem', marginBottom: '0.6rem' }}
                          />
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => iniciarReconhecimentoVoz(i)}
                              style={{ padding: '7px 14px', fontSize: '0.82rem', borderColor: gravandoIdx === i ? '#f43f5e' : undefined, color: gravandoIdx === i ? '#fb7185' : undefined }}
                            >
                              <Mic size={15} /> {gravandoIdx === i ? 'Ouvindo você falar...' : 'Responder Falando (Microfone)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => avaliarResposta(i, item.pergunta)}
                              disabled={avaliandoIdx === i}
                              className="btn-emerald"
                              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                            >
                              <Sparkles size={15} /> {avaliandoIdx === i ? 'Avaliando STAR...' : 'Avaliar Minha Resposta com IA'}
                            </button>
                          </div>

                          {avaliacao && (
                            <div style={{ marginTop: '0.85rem', padding: '0.85rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)', fontSize: '0.84rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '6px' }}>
                                <strong style={{ color: '#34d399' }}>Nota STAR: {avaliacao.nota_star}/100</strong>
                                <button
                                  type="button"
                                  className="secondary"
                                  onClick={() => salvarHistoriaNoBanco(item.pergunta, avaliacao.versao_aprimorada)}
                                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                                >
                                  Salvar no Meu Banco STAR
                                </button>
                              </div>
                              <p style={{ color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                                <strong>O que melhorar:</strong> {avaliacao.o_que_melhorar}
                              </p>
                              <p style={{ color: 'var(--text-primary)' }}>
                                <strong>Versão aprimorada (45s):</strong> {avaliacao.versao_aprimorada}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Banco Pessoal de Histórias STAR (open-career-skills) */}
                {historiasStar.length > 0 && (
                  <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '1.1rem', marginBottom: '1.5rem' }}>
                    <h4 style={{ color: '#60a5fa', marginBottom: '0.6rem', fontSize: '0.95rem' }}>
                      Seu Banco Pessoal de Histórias STAR ({historiasStar.length} salvas)
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {historiasStar.slice(0, 4).map((h, hIdx) => (
                        <div key={hIdx} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '0.6rem', background: 'rgba(7,11,20,0.6)', borderRadius: '6px' }}>
                          <strong style={{ color: 'var(--text-primary)' }}>{h.pergunta}</strong> ({h.data})<br />
                          {h.historia}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <h4 style={{ color: 'var(--accent-amber)' }}>Como Responder &ldquo;Qual sua pretensão salarial?&rdquo; e Negociar</h4>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => copiarTexto(resultadoIA.script_pretensao_salarial, 'Script Salarial')}
                      style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Copy size={14} /> Copiar Script
                    </button>
                  </div>
                  <pre style={{
                    background: 'rgba(7, 11, 20, 0.75)',
                    border: '1px solid var(--border-color)',
                    padding: '1rem',
                    borderRadius: '10px',
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: '0.88rem',
                    lineHeight: 1.6,
                    color: 'var(--text-primary)'
                  }}>
                    {resultadoIA.script_pretensao_salarial}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
