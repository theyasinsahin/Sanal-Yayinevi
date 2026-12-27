/** An absolute address of this server, for links in e-mails and for payment callbacks. */
export const serverUrl = path => new URL(path, process.env.SERVER_URL || process.env.BACKEND_URL || process.env.API_URL || `http://localhost:${process.env.PORT || 5000}`).href;
export const clientUrl = path => new URL(path, process.env.CLIENT_URL || 'http://localhost:3000').href;
