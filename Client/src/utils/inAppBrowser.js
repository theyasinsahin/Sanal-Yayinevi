// Google refuses OAuth sign-in inside embedded web views and social-app browsers ("disallowed_useragent"),
// which looks like a broken button. Recognizing them lets the page explain what to do instead.
const SOCIAL_APPS = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|LinkedInApp|Snapchat|MicroMessenger|TikTok|musical_ly|BytedanceWebview|Pinterest|GSA\//i;

export function isEmbeddedBrowser(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  if (!userAgent) return false;
  if (SOCIAL_APPS.test(userAgent)) return true;
  const androidWebView = /; wv\)/.test(userAgent) || (/Android/.test(userAgent) && /\bVersion\/[\d.]+ Chrome\/[\d.]+ Mobile/.test(userAgent));
  if (androidWebView) return true;
  return /(iPhone|iPod|iPad)/.test(userAgent) && !/Safari|CriOS|FxiOS|EdgiOS/.test(userAgent); // iOS WKWebView
}
