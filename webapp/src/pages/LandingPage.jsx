import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Target, FileText, ShieldCheck, ArrowRight, Mic,
  Globe, BookOpen, Kanban, Puzzle, CheckCircle2, Loader2, HelpCircle
} from 'lucide-react';
import { BACKEND_URL } from '../services/apiClient';
import ExtensionModal from '../components/ExtensionModal';

export default function LandingPage() {
  const navigate = useNavigate();
  const [extOpen, setExtOpen] = useState(false);

  // Testador Público Aberto (Sem necessidade de login)
  const [tituloVaga, setTituloVaga] = useState('');
  const [descricaoVaga, setDescricaoVaga] = useState('');
  const [resumoCandidato, setResumoCandidato] = useState('');
  const [testando, setTestando] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState(null);
  const [erroTeste, setErroTeste] = useState('');

  const executarTestePublico = async (e) => {
    e.preventDefault();
    if (!descricaoVaga.trim() || !resumoCandidato.trim()) {
      setErroTeste('Preencha a descrição da vaga e um resumo do seu currículo/experiência para testar.');
      return;
    }
    setErroTeste('');
    setTestando(true);
    setResultadoTeste(null);

    try {
      const [resMatch, resXray] = await Promise.all([
        fetch(`${BACKEND_URL}/match-vaga`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: tituloVaga || 'Vaga Analisada',
            descricao: descricaoVaga,
            curriculo: {
              objetivo: tituloVaga || 'Profissional',
              resumo: resumoCandidato,
              habilidades: resumoCandidato,
              funcoes1: resumoCandidato,
            },
          }),
        }),
        fetch(`${BACKEND_URL}/auditar-vaga`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: tituloVaga || 'Vaga Analisada',
            descricao: descricaoVaga,
          }),
        }),
      ]);

      if (!resMatch.ok) throw new Error('Não foi possível calcular o Match agora.');
      const matchData = await resMatch.json();
      const xrayData = resXray.ok ? await resXray.json() : null;
      setResultadoTeste({ match: matchData, xray: xrayData });
    } catch (err) {
      setErroTeste('Servidor iniciando ou temporariamente indisponível. Tente novamente em alguns segundos.');
    } finally {
      setTestando(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <a href="#conteudo-principal" className="skip-link">
        Pular para o conteúdo principal
      </a>

      {/* Header Público */}
      <header style={{
        borderBottom: '1px solid var(--border-color)',
        background: 'rgba(9, 13, 22, 0.85)',
        backdropFilter: 'blur(12px)',
        position: 'sticky',
        top: 0,
        zIndex: 40,
      }}>
        <div style={{
          maxWidth: '1200px',
          margin: '0 auto',
          padding: '0.95rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'var(--gradient-brand)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
            }}>
              <Sparkles size={19} aria-hidden="true" />
            </div>
            <div>
              <span style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 800, fontSize: '1.2rem', color: '#fff' }}>
                Carreira<span className="text-gradient">IA</span>
              </span>
              <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Empregabilidade &amp; Match ATS Brasil
              </span>
            </div>
          </div>

          <nav aria-label="Principal" style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            <a href="#testador-gratuito" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.88rem', fontWeight: 600 }}>
              Testar Match Grátis
            </a>
            <a href="#recursos" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.88rem', fontWeight: 600 }}>
              Recursos
            </a>
            <a href="#faq" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.88rem', fontWeight: 600 }}>
              Dúvidas
            </a>
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button type="button" className="secondary" onClick={() => navigate('/login')} style={{ padding: '8px 16px', fontSize: '0.86rem' }}>
                Entrar
              </button>
              <button type="button" onClick={() => navigate('/login')} style={{ padding: '8px 18px', fontSize: '0.86rem' }}>
                Criar Conta Grátis
              </button>
            </div>
          </nav>
        </div>
      </header>

      <main id="conteudo-principal" tabIndex={-1} style={{ flex: 1 }}>
        {/* Hero Executivo */}
        <section style={{
          maxWidth: '1120px',
          margin: '0 auto',
          padding: '4rem 1.5rem 2.5rem',
          textAlign: 'center',
        }}>
          <div className="badge badge-blue" style={{ marginBottom: '1.25rem', padding: '6px 14px' }}>
            <ShieldCheck size={14} aria-hidden="true" /> Acesso Público Gratuito • Compatível com Gupy, Sólides, Vagas.com &amp; LinkedIn
          </div>

          <h1 style={{
            fontSize: 'clamp(2.1rem, 4.6vw, 3.6rem)',
            fontWeight: 800,
            lineHeight: 1.12,
            marginBottom: '1.25rem',
            maxWidth: '880px',
            marginInline: 'auto',
            color: '#fff',
          }}>
            Descubra seu <span className="text-gradient">Match Real</span> antes de aplicar — e gere um currículo sob medida para cada vaga.
          </h1>

          <p style={{
            fontSize: 'clamp(1rem, 1.8vw, 1.15rem)',
            color: 'var(--text-secondary)',
            maxWidth: '720px',
            margin: '0 auto 2rem',
            lineHeight: 1.65,
          }}>
            Pare de enviar o mesmo currículo para dezenas de processos seletivos sem retorno.
            Teste abaixo gratuitamente sua compatibilidade com qualquer vaga, identifique o que falta e use a plataforma completa com proteção de dados (LGPD).
          </p>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '3rem' }}>
            <a href="#testador-gratuito" style={{
              background: 'var(--gradient-emerald)',
              color: '#fff',
              padding: '0.9rem 1.85rem',
              borderRadius: '10px',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.98rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              Testar Meu Match Agora (Sem Cadastro) <ArrowRight size={18} aria-hidden="true" />
            </a>
            <button type="button" className="secondary" onClick={() => navigate('/login')} style={{ padding: '0.9rem 1.75rem', fontSize: '0.96rem' }}>
              Acessar Painel Completo
            </button>
          </div>
        </section>

        {/* Testador Público Interativo (Aberto ao Público Sem Login) */}
        <section id="testador-gratuito" style={{ maxWidth: '1040px', margin: '0 auto 4rem', padding: '0 1.5rem' }}>
          <div className="glass-panel" style={{ padding: '2rem', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <span className="badge badge-green" style={{ marginBottom: '0.5rem' }}>FERRAMENTA PÚBLICA INSTANTÂNEA</span>
              <h2 style={{ fontSize: '1.5rem', color: '#fff', marginBottom: '0.3rem' }}>
                Calculador de Match ATS &amp; Auditoria Anti-Golpe (Grátis)
              </h2>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Cole abaixo uma vaga da Gupy, LinkedIn ou Vagas.com e um resumo da sua experiência para ver sua nota na hora.
              </p>
            </div>

            <form onSubmit={executarTestePublico}>
              <div className="input-group">
                <label htmlFor="pub-cargo">Cargo da Vaga</label>
                <input
                  id="pub-cargo"
                  type="text"
                  value={tituloVaga}
                  onChange={(e) => setTituloVaga(e.target.value)}
                  placeholder="Ex: Analista Financeiro Pleno, Assistente Administrativo, Desenvolvedor..."
                />
              </div>

              <div className="grid-2">
                <div className="input-group">
                  <label htmlFor="pub-vaga">Descrição e Requisitos da Vaga</label>
                  <textarea
                    id="pub-vaga"
                    rows={5}
                    value={descricaoVaga}
                    onChange={(e) => setDescricaoVaga(e.target.value)}
                    placeholder="Cole aqui os requisitos e atividades da vaga..."
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="pub-cv">Resumo do Seu Currículo / Experiências</label>
                  <textarea
                    id="pub-cv"
                    rows={5}
                    value={resumoCandidato}
                    onChange={(e) => setResumoCandidato(e.target.value)}
                    placeholder="Cole seu resumo, cargos anteriores, ferramentas (ex: Excel, SAP, Power BI) e formação..."
                  />
                </div>
              </div>

              {erroTeste && (
                <p role="alert" style={{ color: '#fb7185', fontSize: '0.86rem', marginBottom: '0.85rem', fontWeight: 600 }}>
                  {erroTeste}
                </p>
              )}

              <button type="submit" disabled={testando} className="btn-emerald" style={{ width: '100%' }}>
                {testando ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Target size={18} aria-hidden="true" />}
                {testando ? 'Analisando compatibilidade ATS e riscos...' : 'Calcular Meu Match ATS & Verificar Vaga Agora'}
              </button>
            </form>

            {resultadoTeste && (
              <div className="animate-slide-up" style={{
                marginTop: '1.5rem',
                padding: '1.35rem',
                borderRadius: '12px',
                background: 'rgba(9, 13, 22, 0.75)',
                border: '1px solid var(--border-color)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <span className="badge badge-green" style={{ fontSize: '0.92rem', padding: '6px 14px' }}>
                      Match ATS: {resultadoTeste.match.match_score}% ({resultadoTeste.match.match_tier})
                    </span>
                    <span className="badge badge-purple" style={{ fontSize: '0.88rem', padding: '6px 12px' }}>
                      Nota RH: {resultadoTeste.match.hr_score}%
                    </span>
                    {resultadoTeste.xray && (
                      <span className={`badge ${resultadoTeste.xray.risk_score > 60 ? 'badge-rose' : 'badge-blue'}`}>
                        {resultadoTeste.xray.badge_label}
                      </span>
                    )}
                  </div>
                  <button type="button" onClick={() => navigate('/login')} style={{ padding: '8px 16px', fontSize: '0.84rem' }}>
                    Gerar Currículo PDF/Word p/ Esta Vaga <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>

                <div className="grid-2" style={{ gap: '1rem', fontSize: '0.88rem' }}>
                  <div>
                    <strong style={{ color: '#34d399', display: 'block', marginBottom: '4px' }}>Pontos já encontrados no seu perfil:</strong>
                    <p style={{ color: 'var(--text-primary)' }}>
                      {(resultadoTeste.match.matched_keywords || []).join(', ') || 'Nenhum termo exato detectado — refine seu resumo.'}
                    </p>
                  </div>
                  <div>
                    <strong style={{ color: '#fbbf24', display: 'block', marginBottom: '4px' }}>O que falta para atingir 100%:</strong>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      {resultadoTeste.match.tailoring_action}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Recursos da Plataforma Completa */}
        <section id="recursos" style={{ maxWidth: '1150px', margin: '0 auto 4rem', padding: '0 1.5rem' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 style={{ fontSize: '2rem', color: '#fff', marginBottom: '0.6rem' }}>
              Tudo o que você precisa da busca até a contratação
            </h2>
            <p style={{ color: 'var(--text-secondary)', maxWidth: '660px', margin: '0 auto' }}>
              Ao criar sua conta gratuita, você desbloqueia o ecossistema completo voltado para a realidade do mercado brasileiro.
            </p>
          </div>

          <div className="grid-3">
            <article className="card-interactive">
              <FileText size={24} color="#60a5fa" style={{ marginBottom: '0.85rem' }} aria-hidden="true" />
              <h3 style={{ fontSize: '1.12rem', marginBottom: '0.45rem', color: '#fff' }}>Importador PDF + Live Preview A4</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Suba seu currículo antigo em PDF para preencher tudo em segundos, edite vendo a folha A4 ao vivo e exporte em 10 modelos PDF e Word.
              </p>
            </article>

            <article className="card-interactive">
              <Target size={24} color="#34d399" style={{ marginBottom: '0.85rem' }} aria-hidden="true" />
              <h3 style={{ fontSize: '1.12rem', marginBottom: '0.45rem', color: '#fff' }}>Reescrita IA (Fórmula Google XYZ)</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Adapta seu currículo para cada vaga com verificador anti-alucinação (sem inventar empresas) e proteção LGPD que mascara CPF e contatos.
              </p>
            </article>

            <article className="card-interactive">
              <BookOpen size={24} color="#fbbf24" style={{ marginBottom: '0.85rem' }} aria-hidden="true" />
              <h3 style={{ fontSize: '1.12rem', marginBottom: '0.45rem', color: '#fff' }}>Mini-Aulas &amp; Quiz por Gap</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Faltou um requisito na vaga? Clique no termo faltante para abrir um guia prático de 3 passos e um quiz rápido antes da entrevista.
              </p>
            </article>

            <article className="card-interactive">
              <Mic size={24} color="#c084fc" style={{ marginBottom: '0.85rem' }} aria-hidden="true" />
              <h3 style={{ fontSize: '1.12rem', marginBottom: '0.45rem', color: '#fff' }}>Simulador de Entrevista por Voz</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Treine falando no microfone ou digitando suas respostas e receba avaliação pelo método STAR, além de scripts para negociação CLT e PJ.
              </p>
            </article>

            <article className="card-interactive">
              <Kanban size={24} color="#38bdf8" style={{ marginBottom: '0.85rem' }} aria-hidden="true" />
              <h3 style={{ fontSize: '1.12rem', marginBottom: '0.45rem', color: '#fff' }}>Kanban, Alertas &amp; Exportação CSV</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Salve vagas em colunas (Salvas, Aplicadas, Entrevista, Oferta), receba alertas de alto Match e baixe suas buscas em planilha CSV.
              </p>
            </article>

            <article className="card-interactive">
              <div style={{ display: 'flex', gap: '8px', marginBottom: '0.85rem' }} aria-hidden="true">
                <Globe size={24} color="#34d399" />
                <Puzzle size={24} color="#60a5fa" />
              </div>
              <h3 style={{ fontSize: '1.12rem', marginBottom: '0.45rem', color: '#fff' }}>Portfólio Web + Extensão Chrome</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '0.85rem' }}>
                Publique seu portfólio online em 1 clique e use nossa extensão Chrome assistiva para preencher formulários da Gupy/LinkedIn com revisão humana.
              </p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setExtOpen(true)}
                style={{ fontSize: '0.82rem', padding: '0.45rem 0.85rem' }}
              >
                <Puzzle size={14} aria-hidden="true" /> Extensão PC / Kit Celular
              </button>
            </article>
          </div>
        </section>

        {/* FAQ / Perguntas Frequentes */}
        <section id="faq" style={{ maxWidth: '900px', margin: '0 auto 4rem', padding: '0 1.5rem' }}>
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <h2 style={{ fontSize: '1.5rem', color: '#fff', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <HelpCircle size={22} color="#60a5fa" aria-hidden="true" /> Perguntas Frequentes
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', color: '#fff', marginBottom: '0.25rem' }}>O acesso é gratuito?</h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  Sim. Você pode testar seu Match na página inicial sem cadastro e criar sua conta gratuita para salvar currículos, exportar em PDF/Word, usar o Kanban e publicar seu portfólio web.
                </p>
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', color: '#fff', marginBottom: '0.25rem' }}>Funciona com Gupy, Sólides, Vagas.com.br e LinkedIn?</h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  Sim. Os modelos de PDF/Word seguem formatação limpa para leitura de sistemas ATS brasileiros, e você ainda conta com blocos de cópia rápida e extensão assistiva para o navegador.
                </p>
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', color: '#fff', marginBottom: '0.25rem' }}>Meus dados pessoais ficam protegidos?</h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  Sim. As rotas autenticadas utilizam token JWT, mascaramos CPF, CEP, telefone e e-mail antes de análises externas de IA (LGPD), e seu portfólio público oculta endereço residencial.
                </p>
              </div>
            </div>

            <div style={{ marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <span style={{ fontSize: '0.92rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                Pronto para aumentar suas chances hoje?
              </span>
              <button type="button" onClick={() => navigate('/login')} className="btn-emerald">
                <CheckCircle2 size={17} aria-hidden="true" /> Criar Minha Conta Gratuita
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer style={{ borderTop: '1px solid var(--border-color)', padding: '1.5rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        Carreira IA — Plataforma Brasileira de Currículos ATS, Match de Vagas e Preparação para Entrevistas.
      </footer>
      <ExtensionModal open={extOpen} onClose={() => setExtOpen(false)} />
    </div>
  );
}
