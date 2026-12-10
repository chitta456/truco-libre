# Reportes ("¿Algo que debamos mejorar?")

La app manda el mensaje a este Worker de Cloudflare y el Worker lo reenvía por mail con [Resend](https://resend.com).
El jugador no sale de la app ni ve ningún mail. El mail de destino y la clave de Resend son secretos del Worker:
no están en el repo ni en la app.

- `worker.js`: el servidor (un solo archivo, sin dependencias; también se puede pegar en el editor del panel).
- `worker.test.js`: pruebas (`npm test`).
- `deploy.sh`: lo publica con la API de Cloudflare (`CLOUDFLARE_API_TOKEN=... ./deploy.sh`).

## Puesta en marcha

1. Cuenta gratis en Cloudflare y en Resend (en Resend, con el mail que tiene que recibir los reportes).
2. En Resend: API Keys → Create API Key (permiso "Sending access").
3. Publicar el Worker (`deploy.sh`) y anotar la dirección `https://truco-libre-reportes.<subdominio>.workers.dev/`.
4. En Cloudflare: Workers & Pages → truco-libre-reportes → Settings → Variables and Secrets → agregar como
   **Secret**: `RESEND_API_KEY` (la clave de Resend) y `REPORT_TO` (el mail que recibe).
5. En GitHub: Settings → Secrets and variables → Actions → secret `FEEDBACK_URL` con la dirección del Worker. Los
   workflows la pasan al compilar (`VITE_FEEDBACK_URL`); recién ahí aparece el botón en el menú.

Sin token también se puede: en el panel, Create application → Start with Hello World! → nombre
`truco-libre-reportes` → Deploy → Edit code → pegar `worker.js` → Deploy (así se publicó la primera vez).

## Límites (plan gratis)

- Resend: 3000 mails por mes, 100 por día. Sin dominio propio manda desde `onboarding@resend.dev` y solo al mail de
  la cuenta (alcanza: los reportes son para nosotros).
- Workers: 100 000 pedidos por día.
- Con dominio propio: verificarlo en Resend y poner `REPORT_FROM` (`Truco Libre <reportes@dominio>`).
