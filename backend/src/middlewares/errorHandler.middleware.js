export function errorHandler(error, _request, response, next) {
  if (response.headersSent) {
    next(error);
    return;
  }

  const status = Number.isInteger(error.statusCode) && error.statusCode >= 400 &&
    error.statusCode <= 599
    ? error.statusCode
    : Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;
  const isInvalidJson = error.type === 'entity.parse.failed';

  if (status >= 500 && !error.expose) {
    console.error('Erro interno do servidor.', { name: error.name });
  }

  const exposeError = status < 500 || error.expose;
  response.status(status).json({
    code: isInvalidJson
      ? 'INVALID_JSON'
      : exposeError
        ? error.code || (status === 404 ? 'ROUTE_NOT_FOUND' : 'REQUEST_FAILED')
        : 'INTERNAL_SERVER_ERROR',
    message: isInvalidJson
      ? 'O corpo da requisição contém JSON inválido.'
      : exposeError
        ? error.message || 'A requisição não pôde ser processada.'
        : 'Erro interno do servidor.',
  });
}
