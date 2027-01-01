import { createApp } from './app';

const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`PORT must be a whole number from 1 to 65535, received "${process.env.PORT}"`);
}

// Local only: there is no authentication, so the API is not exposed to the network.
createApp().listen(port, '127.0.0.1', (error) => {
  if (error) throw error;
  console.log(`API listening on http://127.0.0.1:${port}`);
});
