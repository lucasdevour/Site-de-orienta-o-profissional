import { authFetch } from './apiClient';

/**
 * Análise ATS e recomendações via proxy autenticado no backend (sem expor API Keys no navegador).
 */
export async function otimizarCurriculo(dadosCurriculo, descricaoVaga) {
  const response = await authFetch('/ia/otimizar-curriculo', {
    method: 'POST',
    body: JSON.stringify({ dadosCurriculo, descricaoVaga }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao analisar currículo com IA.');
  }

  const data = await response.json();
  return data.resultado;
}

/**
 * Motor Injobman + HireMe Brasil + Verificador Anti-Alucinação (via proxy seguro no backend).
 */
export async function gerarCurriculoSobMedidaIA(formData, vagaObj) {
  const response = await authFetch('/ia/gerar-sob-medida', {
    method: 'POST',
    body: JSON.stringify({
      curriculo: formData,
      vaga: vagaObj,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao gerar currículo sob medida.');
  }

  return await response.json();
}

/**
 * Simulador Interativo de Entrevista STAR (IntervueAI + HireMe).
 */
export async function avaliarEntrevistaSTAR(pergunta, resposta, tituloVaga) {
  const response = await authFetch('/ia/avaliar-entrevista', {
    method: 'POST',
    body: JSON.stringify({
      pergunta,
      resposta,
      titulo_vaga: tituloVaga,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao avaliar resposta da entrevista.');
  }

  return await response.json();
}

/**
 * Gerador de Plano de Estudo + Mini-Aula + Quiz por Gap (ai-lms + education-agent-skills).
 */
export async function estudarGapIA(gap, tituloVaga) {
  const response = await authFetch('/ia/estudar-gap', {
    method: 'POST',
    body: JSON.stringify({
      gap,
      titulo_vaga: tituloVaga,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao gerar mini-aula para este gap.');
  }

  return await response.json();
}

/**
 * Publica Portfólio Web Público LGPD-safe (/p/:slug).
 */
export async function publicarPortfolioAPI(curriculo) {
  const response = await authFetch('/portfolio/publicar', {
    method: 'POST',
    body: JSON.stringify({ curriculo }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao publicar portfólio.');
  }
  return await response.json();
}

/**
 * Gerador de LinkedIn (Headline + Sobre + Post) & Proposta PJ/Freela (linkedin-content-creator + upwork-skills).
 */
export async function gerarPresencaOuPropostaIA(modo, curriculo, contexto = '') {
  const response = await authFetch('/ia/presenca-e-freela', {
    method: 'POST',
    body: JSON.stringify({ modo, curriculo, contexto }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao gerar conteúdo.');
  }
  return await response.json();
}
