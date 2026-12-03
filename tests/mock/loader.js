const map = { sdk: new URL('./sdk.js', import.meta.url).href, 'sdk/db': new URL('./sdk-db.js', import.meta.url).href }
export async function resolve(spec, ctx, next) {
  if (map[spec]) return { url: map[spec], shortCircuit: true }
  return next(spec, ctx)
}
