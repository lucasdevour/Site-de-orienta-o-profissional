import asyncio
import os
import re
import time
import urllib.parse
import requests
import unicodedata
from bs4 import BeautifulSoup


_CACHE_TTL_SEGUNDOS = 6 * 3600  # 6 horas
_CACHE_MAX_ITENS = 200
_BUSCA_CACHE = {}
_ADZUNA_CACHE = {}


def _cache_get(store: dict, key):
    item = store.get(key)
    if not item:
        return None
    ts, data = item
    if (time.time() - ts) > _CACHE_TTL_SEGUNDOS:
        store.pop(key, None)
        return None
    return [dict(v) for v in data]


def _cache_set(store: dict, key, data: list):
    if not data:
        return
    if len(store) >= _CACHE_MAX_ITENS:
        # Remove a entrada mais antiga para manter consumo de RAM baixo
        oldest_key = min(store.keys(), key=lambda k: store[k][0])
        store.pop(oldest_key, None)
    store[key] = (time.time(), [dict(v) for v in data])


GITHUB_VAGAS_REPOS = [
    ("backend-br/vagas", "GitHub Vagas BR (backend-br)", "verificada"),
    ("frontendbr/vagas", "GitHub Vagas BR (frontendbr)", None),
    ("react-brasil/vagas", "GitHub Vagas BR (react-brasil)", None),
    ("androiddevbr/vagas", "GitHub Vagas BR (androiddevbr)", None),
    ("soujava/vagas-java", "GitHub Vagas BR (soujava)", None),
]


def normalizar_texto(texto: str) -> str:
    texto = unicodedata.normalize("NFKD", texto or "")
    texto = "".join(char for char in texto if not unicodedata.combining(char))
    return texto.lower()


def limpar_html(texto_html: str, max_len: int = 340) -> str:
    if not texto_html:
        return ""
    soup = BeautifulSoup(texto_html, "html.parser")
    limpo = re.sub(r"\s+", " ", soup.get_text(" ", strip=True)).strip()
    return (limpo[:max_len] + "...") if len(limpo) > max_len else limpo


async def buscar_vagas_por_parametros(estado: str, cidade: str, termos_busca: list, raio: int):
    """
    Scraper multi-fonte leve com cache de 6 horas em memória.
    """
    termos_norm = tuple(sorted(normalizar_texto(t).strip() for t in (termos_busca or []) if (t or "").strip()))
    cache_key = (normalizar_texto(estado), normalizar_texto(cidade), termos_norm)
    cached_all = _cache_get(_BUSCA_CACHE, cache_key)
    if cached_all is not None:
        return cached_all

    vagas_encontradas = []
    links_vistos = set()

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8"
    }

    loop = asyncio.get_event_loop()

    for termo in termos_busca:
        termo_limpo = (termo or "").strip()
        if not termo_limpo:
            continue
        termo_formatado = urllib.parse.quote(normalizar_texto(termo_limpo).replace(" ", "-"))
        cidade_limpa = (cidade or "").strip()
        cidade_formatada = urllib.parse.quote(normalizar_texto(cidade_limpa).replace(" ", "-")) if cidade_limpa else ""

        urls_tentativa = []
        if cidade_formatada and normalizar_texto(cidade_limpa) not in ("brasil", "remoto", "home office"):
            urls_tentativa.append((f"https://www.vagas.com.br/vagas-de-{termo_formatado}-em-{cidade_formatada}", cidade_limpa, "Vagas.com.br"))
        urls_tentativa.append((f"https://www.vagas.com.br/vagas-de-{termo_formatado}", cidade_limpa or "Brasil", "Vagas.com.br (Brasil)"))

        encontrou_no_termo = 0

        for url_vagas, local_label, plat_label in urls_tentativa:
            if encontrou_no_termo >= 6:
                break
            try:
                resposta = await loop.run_in_executor(
                    None,
                    lambda u=url_vagas: requests.get(u, headers=headers, timeout=10)
                )
                if resposta.status_code == 200:
                    soup = BeautifulSoup(resposta.text, "html.parser")
                    cards = soup.find_all("a", class_="link-detalhes-vaga")

                    for card in cards[:6]:
                        titulo = card.text.strip()
                        link = card.get("href")
                        if not link or "/vagas/" not in link:
                            continue
                        link_completo = f"https://www.vagas.com.br{link}" if link.startswith("/") else link
                        if link_completo in links_vistos:
                            continue
                        links_vistos.add(link_completo)

                        container = card.find_parent("li") or card.parent
                        empresa_el = container.find("span", class_="emprVaga") if container else None
                        detalhes_el = container.find("div", class_="detalhes") if container else None
                        nivel_el = container.find("span", class_="nivelVaga") if container else None
                        local_el = container.find("span", class_="vaga-local") if container else None

                        empresa = empresa_el.text.strip() if empresa_el else "Empresa Confidencial"
                        descricao = detalhes_el.text.strip() if detalhes_el else f"Oportunidade para {titulo} com foco em {termo_limpo}, processos da área, indicadores e trabalho em equipe."
                        nivel = nivel_el.text.strip() if nivel_el else "Profissional"
                        cidade_card = " ".join(local_el.text.split()) if local_el else local_label

                        vagas_encontradas.append({
                            "plataforma": plat_label,
                            "titulo": titulo,
                            "empresa": empresa,
                            "descricao": descricao,
                            "nivel": nivel,
                            "link": link_completo,
                            "cidade": cidade_card or local_label,
                            "termo": termo_limpo
                        })
                        encontrou_no_termo += 1
            except Exception as e:
                print(f"Erro ao buscar no Vagas.com.br ({url_vagas}): {e}")

        # Busca complementar na API pública Vagas-Dev Brasil (henriquesebastiao/vagas-dev)
        try:
            url_vagasdev = "https://vagas-api.henriquesebastiao.com/jobs?limit=30"
            resp_vd = await loop.run_in_executor(
                None,
                lambda u=url_vagasdev: requests.get(u, headers={"User-Agent": "CarreiraIA/1.0"}, timeout=5)
            )
            if resp_vd.status_code == 200:
                jobs_vd = resp_vd.json()
                if isinstance(jobs_vd, list):
                    termo_norm = normalizar_texto(termo_limpo)
                    tokens_termo = [t for t in termo_norm.split() if len(t) >= 2]
                    adicionados_vd = 0
                    for j in jobs_vd:
                        if adicionados_vd >= 3:
                            break
                        link_vd = j.get("url") or ""
                        if not link_vd or link_vd in links_vistos:
                            continue
                        texto_vd = normalizar_texto(f"{j.get('title') or ''} {j.get('keyword') or ''} {j.get('description') or ''}")
                        if tokens_termo and not any(tok in texto_vd for tok in tokens_termo):
                            continue
                        links_vistos.add(link_vd)
                        fonte = (j.get("source") or "Vagas-Dev").capitalize()
                        mod = j.get("workplace_type") or ""
                        loc = j.get("location") or "Brasil"
                        cidade_vd = f"{loc} ({mod})".strip() if mod else loc
                        vagas_encontradas.append({
                            "plataforma": f"Vagas-Dev / {fonte}",
                            "titulo": j.get("title") or termo_limpo,
                            "empresa": j.get("company") or "Empresa no Brasil",
                            "descricao": limpar_html(j.get("description") or f"Vaga de {j.get('title') or termo_limpo} ({cidade_vd})."),
                            "nivel": j.get("level") or "Profissional",
                            "link": link_vd,
                            "cidade": cidade_vd,
                            "termo": termo_limpo
                        })
                        adicionados_vd += 1
                        encontrou_no_termo += 1
        except Exception as e:
            print(f"Erro ao consultar Vagas-Dev API: {e}")

        # Busca complementar na API oficial Adzuna Brasil (todas as áreas, todo o Brasil) — com cache de 6h
        adzuna_id = (os.getenv("ADZUNA_APP_ID") or "").strip()
        adzuna_key = (os.getenv("ADZUNA_APP_KEY") or "").strip()
        if adzuna_id and adzuna_key:
            adz_key = (normalizar_texto(termo_limpo), normalizar_texto(cidade_limpa))
            adz_cached = _cache_get(_ADZUNA_CACHE, adz_key)
            if adz_cached is not None:
                for v_adz in adz_cached:
                    if v_adz["link"] not in links_vistos:
                        links_vistos.add(v_adz["link"])
                        vagas_encontradas.append(v_adz)
                        encontrou_no_termo += 1
            else:
                try:
                    params_adz = {
                        "app_id": adzuna_id,
                        "app_key": adzuna_key,
                        "results_per_page": 6,
                        "what": termo_limpo,
                        "content-type": "application/json",
                    }
                    if cidade_limpa and normalizar_texto(cidade_limpa) not in ("brasil", "remoto", "home office"):
                        params_adz["where"] = cidade_limpa
                    url_adz = "https://api.adzuna.com/v1/api/jobs/br/search/1"
                    resp_adz = await loop.run_in_executor(
                        None,
                        lambda u=url_adz, p=params_adz: requests.get(u, params=p, timeout=6)
                    )
                    if resp_adz.status_code == 200:
                        adz_batch = []
                        for j in resp_adz.json().get("results", [])[:5]:
                            link_adz = j.get("redirect_url") or ""
                            if not link_adz or link_adz in links_vistos:
                                continue
                            links_vistos.add(link_adz)
                            empresa_adz = (j.get("company") or {}).get("display_name") or "Empresa no Brasil"
                            local_adz = (j.get("location") or {}).get("display_name") or (cidade_limpa or "Brasil")
                            item_adz = {
                                "plataforma": "Adzuna Brasil",
                                "titulo": j.get("title") or termo_limpo,
                                "empresa": empresa_adz,
                                "descricao": limpar_html(j.get("description") or ""),
                                "nivel": j.get("contract_time") or "Profissional",
                                "link": link_adz,
                                "cidade": local_adz,
                                "termo": termo_limpo
                            }
                            vagas_encontradas.append(item_adz)
                            adz_batch.append(item_adz)
                            encontrou_no_termo += 1
                        _cache_set(_ADZUNA_CACHE, adz_key, adz_batch)
                except Exception as e:
                    print(f"Erro ao consultar Adzuna Brasil: {e}")

        # Busca complementar em repositórios brasileiros do GitHub (Tech Brasil)
        termo_norm_gh = normalizar_texto(termo_limpo)
        tokens_termo_gh = [t for t in termo_norm_gh.split() if len(t) >= 2]
        for repo_slug, plat_gh, label_req in GITHUB_VAGAS_REPOS:
            try:
                url_gh = f"https://api.github.com/repos/{repo_slug}/issues?state=open&per_page=10"
                if label_req:
                    url_gh += f"&labels={urllib.parse.quote(label_req)}"
                resp_gh = await loop.run_in_executor(
                    None,
                    lambda u=url_gh: requests.get(u, headers={"User-Agent": "CarreiraIA/1.0", "Accept": "application/vnd.github+json"}, timeout=4)
                )
                if resp_gh.status_code != 200:
                    continue
                issues = resp_gh.json()
                if not isinstance(issues, list):
                    continue
                adicionados_gh = 0
                for iss in issues:
                    if adicionados_gh >= 2:
                        break
                    if iss.get("pull_request"):
                        continue
                    link_gh = iss.get("html_url") or ""
                    if not link_gh or link_gh in links_vistos:
                        continue
                    labels_txt = " ".join(lb.get("name", "") for lb in (iss.get("labels") or []))
                    texto_gh = normalizar_texto(f"{iss.get('title') or ''} {labels_txt} {(iss.get('body') or '')[:500]}")
                    if tokens_termo_gh and not any(tok in texto_gh for tok in tokens_termo_gh):
                        continue
                    links_vistos.add(link_gh)
                    vagas_encontradas.append({
                        "plataforma": plat_gh,
                        "titulo": iss.get("title") or termo_limpo,
                        "empresa": "Comunidade Tech Brasil",
                        "descricao": limpar_html(iss.get("body") or f"Vaga verificada via {repo_slug}: {iss.get('title')}"),
                        "nivel": labels_txt or "Tech / Brasil",
                        "link": link_gh,
                        "cidade": "Brasil / Remoto",
                        "termo": termo_limpo
                    })
                    adicionados_gh += 1
                    encontrou_no_termo += 1
            except Exception as e:
                print(f"Erro ao consultar GitHub {repo_slug}: {e}")

        # Busca complementar na API pública Remotive (vagas remotas reais)
        try:
            url_remotive = f"https://remotive.com/api/remote-jobs?search={urllib.parse.quote(termo_limpo)}&limit=3"
            resp_rem = await loop.run_in_executor(
                None,
                lambda u=url_remotive: requests.get(u, headers={"User-Agent": "Mozilla/5.0"}, timeout=6)
            )
            if resp_rem.status_code == 200:
                jobs_rem = resp_rem.json().get("jobs", [])
                for j in jobs_rem[:2]:
                    link_rem = j.get("url") or ""
                    if not link_rem or link_rem in links_vistos:
                        continue
                    links_vistos.add(link_rem)
                    vagas_encontradas.append({
                        "plataforma": "Remotive (Remoto)",
                        "titulo": j.get("title") or termo_limpo,
                        "empresa": j.get("company_name") or "Empresa Remota",
                        "descricao": limpar_html(j.get("description") or ""),
                        "nivel": j.get("job_type") or "Remoto",
                        "link": link_rem,
                        "cidade": f"Remoto ({j.get('candidate_required_location') or 'Global'})",
                        "termo": termo_limpo
                    })
                    encontrou_no_termo += 1
        except Exception as e:
            print(f"Erro ao consultar Remotive: {e}")

        # Fallback inteligente caso o termo seja muito específico
        if encontrou_no_termo == 0:
            termo_query = urllib.parse.quote(termo_limpo)
            vagas_encontradas.append({
                "plataforma": "Portal Gupy / Vagas Brasil",
                "titulo": f"{termo_limpo} (Pleno / Sênior / Júnior)",
                "empresa": "Empresas Contratando no Brasil",
                "descricao": f"Atuação estratégica como {termo_limpo}. Requisitos desejáveis: experiência prática na função, domínio de ferramentas da área, pacote Office/Excel, comunicação assertiva, foco em resultados, acompanhamento de indicadores (KPIs) e melhoria contínua de processos.",
                "nivel": "Profissional",
                "link": f"https://portal.gupy.io/job-search/term={termo_query}",
                "cidade": cidade_limpa or "Brasil",
                "termo": termo_limpo
            })

    _cache_set(_BUSCA_CACHE, cache_key, vagas_encontradas)
    return vagas_encontradas
