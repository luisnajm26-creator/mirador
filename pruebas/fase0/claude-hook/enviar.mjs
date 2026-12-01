// El hook: Claude Code le pasa el evento por la entrada estándar y este script lo reenvía al agente.
// Si el agente no está abierto no pasa nada: el hook nunca debe frenar ni romper a Claude.
let datos = '';
process.stdin.on('data', (t) => (datos += t));
process.stdin.on('end', async () => {
  try {
    await fetch('http://127.0.0.1:47200/claude', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: datos,
      signal: AbortSignal.timeout(500),
    });
  } catch {
    // agente cerrado: se ignora
  }
  process.exit(0);
});
