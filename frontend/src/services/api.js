const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function criarUrlApi(caminho) {
  if (!caminho) {
    throw new Error('O caminho da API é obrigatório.');
  }

  if (!apiBaseUrl) {
    return null;
  }

  return `${apiBaseUrl}${caminho.startsWith('/') ? caminho : `/${caminho}`}`;
}

function criarQueryString(parametros = {}) {
  const pesquisa = new URLSearchParams();

  Object.entries(parametros).forEach(([chave, valor]) => {
    if (valor === undefined || valor === null || valor === '') {
      return;
    }

    if (Array.isArray(valor)) {
      valor.forEach((item) => pesquisa.append(chave, String(item)));
      return;
    }

    pesquisa.set(chave, String(valor));
  });

  return pesquisa.toString();
}

function criarResultadoErro(code, message, status = null) {
  return {
    data: null,
    error: { code, message },
    status,
  };
}

async function apiRequest(caminho, opcoes = {}) {
  const url = criarUrlApi(caminho);

  if (!url) {
    return criarResultadoErro(
      'API_NOT_CONFIGURED',
      'A API ainda não foi configurada.',
    );
  }

  const headers = new Headers(opcoes.headers || {});

  if (opcoes.body !== undefined && !(opcoes.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    let corpo = opcoes.body;

    if (corpo !== undefined && !(corpo instanceof FormData) &&
      typeof corpo !== 'string') {
      corpo = JSON.stringify(corpo);
    }

    const resposta = await fetch(url, {
      ...opcoes,
      body: corpo,
      headers,
    });

    let data = null;

    if (resposta.status !== 204) {
      const conteudo = await resposta.text();

      if (conteudo) {
        try {
          data = JSON.parse(conteudo);
        } catch {
          return criarResultadoErro(
            'INVALID_RESPONSE',
            'A API respondeu em um formato inválido.',
            resposta.status,
          );
        }
      }
    }

    if (!resposta.ok) {
      return criarResultadoErro(
        data?.code || 'REQUEST_FAILED',
        data?.message || 'Não foi possível concluir a operação.',
        resposta.status,
      );
    }

    return {
      data,
      error: null,
      status: resposta.status,
    };
  } catch (error) {
    return criarResultadoErro(
      'NETWORK_ERROR',
      error instanceof Error
        ? error.message
        : 'Não foi possível acessar a API.',
    );
  }
}

function comQuery(caminho, parametros) {
  const queryString = criarQueryString(parametros);
  return queryString
    ? `${caminho}${caminho.includes('?') ? '&' : '?'}${queryString}`
    : caminho;
}

function apiGet(caminho, parametros, opcoes = {}) {
  return apiRequest(comQuery(caminho, parametros), {
    ...opcoes,
    method: 'GET',
  });
}

function apiPost(caminho, dados, opcoes = {}) {
  return apiRequest(caminho, {
    ...opcoes,
    method: 'POST',
    body: dados,
  });
}

function apiPut(caminho, dados, opcoes = {}) {
  return apiRequest(caminho, {
    ...opcoes,
    method: 'PUT',
    body: dados,
  });
}

function apiPatch(caminho, dados, opcoes = {}) {
  return apiRequest(caminho, {
    ...opcoes,
    method: 'PATCH',
    body: dados,
  });
}

function apiDelete(caminho, opcoes = {}) {
  return apiRequest(caminho, {
    ...opcoes,
    method: 'DELETE',
  });
}

export {
  apiBaseUrl,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  apiRequest,
  comQuery,
  criarQueryString,
};
