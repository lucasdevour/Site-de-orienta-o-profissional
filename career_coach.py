from typing import Dict, Any, Optional, List
from job_matcher import analisar_compatibilidade, normalizar

# Inspirado em w95/awesome-claude-corporate-skills: métricas e KPIs reais por área corporativa no Brasil
METRICAS_POR_AREA = {
    "rh": "SLA de fechamento de vagas, turnover, absenteísmo, eNPS e conformidade trabalhista (eSocial)",
    "recursos humanos": "SLA de recrutamento, retenção de talentos, onboarding, clima organizacional e T&D",
    "financeiro": "acuracidade de DRE, fluxo de caixa, conciliação bancária, redução de inadimplência e prazo de fechamento",
    "contabil": "conformidade fiscal, apuração de impostos, conciliação contábil e atendimento a auditorias",
    "vendas": "taxa de conversão, ticket médio, atingimento de metas mensais, retenção de carteira e pipeline CRM",
    "comercial": "prospecção B2B/B2C, funil de vendas, negociação de contratos e expansão de receita",
    "logistica": "OTIF (entregas no prazo), acuracidade de inventário, giro de estoque e redução de avarias",
    "tecnologia": "disponibilidade (uptime), redução de incidentes, automação de processos, entregas em sprint e qualidade de código",
    "ti": "SLA de atendimento (N1/N2), resolução de chamados no primeiro contato e segurança da infraestrutura",
    "administrativo": "padronização de processos, redução de retrabalho, organização documental e suporte à gestão",
}


def obter_kpis_area(titulo_vaga: str) -> str:
    titulo_norm = normalizar(titulo_vaga)
    for chave, kpis in METRICAS_POR_AREA.items():
        if chave in titulo_norm:
            return kpis
    return "produtividade da equipe, cumprimento de prazos (SLA), redução de retrabalho e qualidade nas entregas"


def gerar_kit_candidatura(
    vaga: Dict[str, Any],
    curriculo_json: Optional[Dict[str, Any]] = None,
    termos_usuario: str = ""
) -> Dict[str, Any]:
    """
    Integra as skills Injobman (adaptação de currículo + carta de apresentação + 80/20 cards)
    e HireMe (perguntas de entrevista + estrutura STAR + scripts de negociação salarial).
    """
    titulo = vaga.get("titulo", "Profissional")
    empresa = vaga.get("empresa", "sua empresa")
    cidade = vaga.get("cidade", "Brasil")
    descricao = vaga.get("descricao", "")

    # Dados do candidato vindos do banco (curriculos.dados_json)
    curriculo = curriculo_json or {}
    nome = (
        curriculo.get("nome")
        or curriculo.get("nomeCompleto")
        or curriculo.get("name")
        or "Candidato(a)"
    )
    resumo_atual = (
        curriculo.get("resumo")
        or curriculo.get("objetivo")
        or curriculo.get("summary")
        or ""
    )

    match = analisar_compatibilidade(vaga, curriculo_json=curriculo, termos_usuario=termos_usuario)
    matched_kw = match["matched_keywords"]
    missing_kw = match["missing_keywords"]

    foco_competencias = ", ".join((matched_kw + missing_kw)[:5]) or titulo
    kpis_area = obter_kpis_area(titulo)

    # 1. Injobman — Resumo Profissional Adaptado para ATS
    resumo_adaptado = (
        f"Profissional com foco em {titulo}, reunindo sólida vivência prática em "
        f"{foco_competencias}. Histórico comprovado na execução eficiente de rotinas operacionais "
        f"e estratégicas, com atenção a indicadores como {kpis_area}, alinhados às demandas de {empresa}."
    )
    if resumo_atual:
        resumo_adaptado += f" ({resumo_atual.strip()[:180]})"

    # 2. Injobman + Google XYZ (dabydat/resume-builder-skill): "Realizei [X], medido por [Y], fazendo [Z]"
    kw_destaque_1 = matched_kw[0] if len(matched_kw) > 0 else titulo
    kw_destaque_2 = missing_kw[0] if len(missing_kw) > 0 else "processos da área"
    kw_destaque_3 = (matched_kw[1] if len(matched_kw) > 1 else (missing_kw[1] if len(missing_kw) > 1 else "qualidade e prazos"))

    bullets_otimizados = [
        f"• Otimizei entregas de {kw_destaque_1} (X), contribuindo diretamente para indicadores de {kpis_area} (Y), por meio da padronização e acompanhamento contínuo das rotinas (Z).",
        f"• Estruturei fluxos operacionais ligados a {kw_destaque_2} (X), reduzindo retrabalho e falhas de comunicação (Y), ao implementar checklists e controles diários (Z).",
        f"• Conduzi atividades de ponta a ponta envolvendo {kw_destaque_3} (X), mantendo alto nível de SLA e satisfação dos envolvidos (Y), através de organização e priorização de demandas (Z)."
    ]

    # 3. Injobman — Carta de Apresentação Personalizada
    carta_apresentacao = (
        f"Prezada equipe de Recrutamento da {empresa},\n\n"
        f"Escrevo para apresentar minha candidatura à vaga de {titulo} ({cidade}). "
        f"Acompanho a atuação da {empresa} e identifico forte alinhamento entre os desafios descritos para a posição "
        f"e minha trajetória prática em {foco_competencias}.\n\n"
        f"Ao longo da minha experiência, desenvolvi domínio direto nas rotinas essenciais para esta função, "
        f"com foco em organização, cumprimento rigoroso de metas e resolução ágil de problemas no dia a dia. "
        f"Estou preparado(a) para agregar valor imediato à equipe e contribuir ativamente para os resultados da área.\n\n"
        f"Agradeço a atenção e coloco-me à disposição para uma entrevista.\n\n"
        f"Atenciosamente,\n"
        f"{nome}"
    )

    # 4. HireMe + Injobman — Cartões 80/20 de Perguntas de Entrevista + Estrutura STAR
    perguntas_entrevista: List[Dict[str, str]] = [
        {
            "categoria": "Técnica / Rotina da Vaga (Prioridade Alta)",
            "pergunta": f"Como você lida na prática com as demandas de {kw_destaque_1} e {kw_destaque_2} no dia a dia?",
            "como_responder_star": (
                f"Situação: Cite um momento real em que precisou organizar ou resolver algo envolvendo {kw_destaque_1}. "
                f"Tarefa: Qual era a meta ou prazo. "
                f"Ação: Explique o passo a passo técnico que VOCÊ executou. "
                f"Resultado: Destaque o ganho (tempo economizado, erro evitado ou meta batida)."
            )
        },
        {
            "categoria": "Resolução de Problemas (Prioridade Alta)",
            "pergunta": f"Conte sobre um imprevisto ou urgência que você enfrentou atuando na área de {titulo} e como solucionou.",
            "como_responder_star": (
                "Foque 50% da resposta na AÇÃO (como você diagnosticou a causa raiz, comunicou os envolvidos "
                "e resolveu sem comprometer a entrega) e 25% no RESULTADO final."
            )
        },
        {
            "categoria": "Alinhamento Cultural & Empresa",
            "pergunta": f"Por que você quer trabalhar como {titulo} especificamente na {empresa}?",
            "como_responder_star": (
                f"Conecte a reputação da {empresa} em {cidade} com sua experiência em {foco_competencias}, "
                "mostrando que você já domina a base necessária para gerar resultado rápido."
            )
        }
    ]

    # 5. HireMe — Scripts Palavra por Palavra de Negociação Salarial
    scripts_negociacao = {
        "pretensao_inicial": (
            f"\"Estou bastante entusiasmado(a) com a oportunidade de atuar como {titulo} na {empresa}. "
            f"Antes de fechar um número fixo, gostaria de entender qual é a faixa salarial e o pacote de benefícios "
            f"aprovados para esta posição, pois avalio a proposta pelo conjunto total.\""
        ),
        "contraproposta": (
            f"\"Muito obrigado(a) pela proposta! Analisei todo o escopo de responsabilidades para a vaga de {titulo} "
            f"— especialmente a atuação direta com {foco_competencias}. Considerando minha experiência prática para "
            f"gerar resultado desde o primeiro mês, conseguimos ajustar o salário base em cerca de 10% a 15%? "
            f"Com esse ajuste, fecho com vocês imediatamente.\""
        )
    }

    return {
        "vaga": {
            "titulo": titulo,
            "empresa": empresa,
            "cidade": cidade
        },
        "match": match,
        "injobman": {
            "resumo_ats": resumo_adaptado,
            "bullets_curriculo": bullets_otimizados,
            "carta_apresentacao": carta_apresentacao
        },
        "hireme": {
            "perguntas_80_20": perguntas_entrevista,
            "scripts_negociacao": scripts_negociacao
        }
    }
