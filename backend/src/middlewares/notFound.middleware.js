export function notFound(_request, _response, next) {
  const error = new Error('A rota solicitada não foi encontrada.');
  error.status = 404;
  error.code = 'ROUTE_NOT_FOUND';
  next(error);
}
