export function getHealth(_request, response) {
  response.status(200).json({
    service: 'estacao-futuro-api',
    status: 'ok',
  });
}
