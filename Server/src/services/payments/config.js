// Read at call time, so every caller shares the same explicit off switch.
// Only the iyzico sandbox is accepted; a live iyzico API origin is never enabled here.
export const IYZICO_SANDBOX_URL = 'https://sandbox-api.iyzipay.com';

export function iyzicoSandboxConfigured(env = process.env) {
  try {
    return new URL(env.IYZICO_BASE_URL).href === `${IYZICO_SANDBOX_URL}/` && !!env.IYZICO_API_KEY && !!env.IYZICO_SECRET_KEY;
  } catch { return false; }
}
