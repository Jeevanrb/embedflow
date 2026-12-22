/**
 * Generates the standalone, Shadow-DOM-isolated JavaScript embeddable widget served at /widget.js.
 *
 * Guarantees all 10 critical widget requirements:
 * 1. Remains open after sending a message.
 * 2. Receiving a response never minimizes or closes the widget.
 * 3. User messages and bot responses stay visible with smooth scrolling.
 * 4. Prevents accidental form submissions from refreshing the host website.
 * 5. Handles API errors inline without silently closing the chat.
 * 6. Sends standard CORS requests verified against tenant allowed_origins.
 * 7. Displays readable error messages.
 * 8. Shadow DOM completely isolates styles from host website CSS.
 * 9. Uses only the public widget ID; zero private keys in browser JS.
 * 10. Works on ordinary HTML websites and modern JS frameworks via auto-init or window.SecureBotWidget.mount().
 */
export function buildWidgetScript(): string {
  return `(function () {
  'use strict';

  var DEFAULT_BRAND = '#2563EB';
  var DEFAULT_AVATAR = 'astra-orb';

  var AVATAR_SVGS = {
    'astra-orb': '<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="sb-ao-core" cx="35%" cy="28%" r="68%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="22%" stop-color="#DDD6FE"/><stop offset="56%" stop-color="#7C3AED"/><stop offset="100%" stop-color="#1E1B4B"/></radialGradient><linearGradient id="sb-ao-ring" x1="8" y1="42" x2="56" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8" stop-opacity="0.15"/><stop offset="48%" stop-color="#F0ABFC"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient></defs><circle cx="32" cy="32" r="22" fill="url(#sb-ao-core)"/><ellipse cx="32" cy="33" rx="28" ry="9.5" transform="rotate(-18 32 33)" stroke="url(#sb-ao-ring)" stroke-width="3" stroke-linecap="round"/><ellipse cx="24.5" cy="21.5" rx="7" ry="4" transform="rotate(-24 24.5 21.5)" fill="#FFFFFF" fill-opacity="0.62"/><circle cx="48" cy="22" r="2.6" fill="#E0F2FE"/></svg>',
    'nova-bot': '<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sb-nb-head" x1="12" y1="12" x2="52" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="55%" stop-color="#E2E8F0"/><stop offset="100%" stop-color="#94A3B8"/></linearGradient><linearGradient id="sb-nb-visor" x1="18" y1="24" x2="46" y2="42" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#0F172A"/><stop offset="100%" stop-color="#1E293B"/></linearGradient><radialGradient id="sb-nb-eye" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#E0F2FE"/><stop offset="100%" stop-color="#38BDF8"/></radialGradient></defs><rect x="29.5" y="7" width="5" height="9" rx="2.5" fill="#94A3B8"/><circle cx="32" cy="7" r="4" fill="#38BDF8"/><rect x="7" y="27" width="6" height="14" rx="3" fill="#64748B"/><rect x="51" y="27" width="6" height="14" rx="3" fill="#64748B"/><rect x="12" y="15" width="40" height="36" rx="14" fill="url(#sb-nb-head)"/><rect x="17" y="24" width="30" height="18" rx="8" fill="url(#sb-nb-visor)"/><circle cx="25.5" cy="33" r="3.6" fill="url(#sb-nb-eye)"/><circle cx="38.5" cy="33" r="3.6" fill="url(#sb-nb-eye)"/><path d="M27.5 38.2C29 39.8 35 39.8 36.5 38.2" stroke="#7DD3FC" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="22" cy="19.5" rx="6" ry="2.4" fill="#FFFFFF" fill-opacity="0.82"/></svg>',
    'prism-core': '<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sb-pc-top" x1="32" y1="6" x2="54" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FDF4FF"/><stop offset="55%" stop-color="#C084FC"/><stop offset="100%" stop-color="#6366F1"/></linearGradient><linearGradient id="sb-pc-left" x1="10" y1="28" x2="32" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#6366F1"/><stop offset="100%" stop-color="#312E81"/></linearGradient><linearGradient id="sb-pc-right" x1="32" y1="30" x2="54" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F472B6"/><stop offset="100%" stop-color="#F59E0B"/></linearGradient></defs><polygon points="32,6 54,28 32,36 10,28" fill="url(#sb-pc-top)"/><polygon points="10,28 32,36 32,58" fill="url(#sb-pc-left)"/><polygon points="54,28 32,36 32,58" fill="url(#sb-pc-right)"/><polygon points="32,6 42,27 32,36 22,27" fill="#FFFFFF" fill-opacity="0.32"/><circle cx="32" cy="27" r="3" fill="#FFFFFF" fill-opacity="0.85"/></svg>',
    'halo-guardian': '<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sb-hg-outer" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#60A5FA"/><stop offset="48%" stop-color="#2563EB"/><stop offset="100%" stop-color="#0F172A"/></linearGradient><radialGradient id="sb-hg-inner" cx="42%" cy="32%" r="60%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="40%" stop-color="#7DD3FC"/><stop offset="100%" stop-color="#1D4ED8"/></radialGradient></defs><path d="M32 6L52 14V31C52 44.5 43.4 54.4 32 58.5C20.6 54.4 12 44.5 12 31V14L32 6Z" fill="url(#sb-hg-outer)"/><path d="M32 13L46 18.6V30.5C46 40.2 39.8 47.4 32 50.6C24.2 47.4 18 40.2 18 30.5V18.6L32 13Z" fill="url(#sb-hg-inner)" fill-opacity="0.9"/><circle cx="32" cy="30" r="6" fill="#0F172A"/><circle cx="32" cy="30" r="2.6" fill="#E0F2FE"/><path d="M18 18.5L32 13L46 18.5" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round"/></svg>',
    'solar-spark': '<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="sb-ss-core" cx="35%" cy="30%" r="68%"><stop offset="0%" stop-color="#FFFBEB"/><stop offset="28%" stop-color="#FDE047"/><stop offset="65%" stop-color="#F97316"/><stop offset="100%" stop-color="#7C2D12"/></radialGradient></defs><circle cx="32" cy="32" r="22" fill="url(#sb-ss-core)"/><path d="M32 14L35.8 27.6L49 32L35.8 36.4L32 50L28.2 36.4L15 32L28.2 27.6L32 14Z" fill="#FFFFFF" fill-opacity="0.82"/><circle cx="32" cy="32" r="4.5" fill="#FFFBEB"/><ellipse cx="24" cy="20" rx="6" ry="3.2" transform="rotate(-28 24 20)" fill="#FFFFFF" fill-opacity="0.5"/></svg>',
    'echo-cube': '<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sb-ec-top" x1="16" y1="10" x2="48" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#A7F3D0"/><stop offset="100%" stop-color="#34D399"/></linearGradient><linearGradient id="sb-ec-left" x1="10" y1="22" x2="32" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#10B981"/><stop offset="100%" stop-color="#064E3B"/></linearGradient><linearGradient id="sb-ec-right" x1="32" y1="22" x2="54" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2DD4BF"/><stop offset="100%" stop-color="#0F766E"/></linearGradient></defs><path d="M32 8L54 20.5V43.5L32 56L10 43.5V20.5L32 8Z" fill="#064E3B"/><polygon points="32,8 54,20.5 32,33 10,20.5" fill="url(#sb-ec-top)"/><polygon points="10,20.5 32,33 32,56 10,43.5" fill="url(#sb-ec-left)"/><polygon points="54,20.5 32,33 32,56 54,43.5" fill="url(#sb-ec-right)"/><circle cx="32" cy="20.5" r="4.5" fill="#FFFFFF" fill-opacity="0.72"/><circle cx="22" cy="39" r="3" fill="#ECFDF5" fill-opacity="0.55"/><circle cx="42" cy="39" r="3" fill="#ECFDF5" fill-opacity="0.55"/></svg>'
  };

  function getAvatarSvg(avatarId, scope) {
    var svg = AVATAR_SVGS[avatarId] || AVATAR_SVGS[DEFAULT_AVATAR];
    var suffix = scope ? ('-' + scope) : '';
    if (!suffix) return svg;
    return svg
      .replace(/id="([^"]+)"/g, 'id="$1' + suffix + '"')
      .replace(/url\(#([^)]+)\)/g, 'url(#$1' + suffix + ')');
  }

  function createSessionId(widgetId) {
    var key = 'securebot_sess_' + widgetId;
    try {
      var existing = window.sessionStorage && window.sessionStorage.getItem(key);
      if (existing) return existing;
      var created = 'sess_' + Math.random().toString(36).slice(2) + '_' + Date.now().toString(36);
      if (window.sessionStorage) window.sessionStorage.setItem(key, created);
      return created;
    } catch (_) {
      return 'sess_' + Math.random().toString(36).slice(2) + '_' + Date.now().toString(36);
    }
  }

  function sanitizeHex(color) {
    return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_BRAND;
  }

  function buildStyles(brandColor) {
    return [
      ':host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }',
      '*, *::before, *::after { box-sizing: border-box; }',
      '.sb-root { position: fixed; right: 20px; bottom: 72px; z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; }',
      '.sb-root.sb-embedded { position: relative; right: auto; bottom: auto; z-index: 1; width: 100%; display: flex; justify-content: flex-end; }',
      '.sb-launcher { display: inline-flex; align-items: center; gap: 10px; height: 54px; padding: 0 18px 0 8px; border: 1px solid rgba(255,255,255,0.22); border-radius: 9999px; background: ' + brandColor + '; color: #ffffff; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 14px 32px rgba(15, 23, 42, 0.28); transition: transform 180ms ease, box-shadow 180ms ease; }',
      '.sb-launcher:hover { transform: translateY(-2px); box-shadow: 0 18px 36px rgba(15, 23, 42, 0.34); }',
      '.sb-launcher-avatar { width: 38px; height: 38px; border-radius: 9999px; background: rgba(255,255,255,0.18); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 3px; animation: sbAvatarFloat 3.6s ease-in-out infinite; }',
      '.sb-launcher-avatar svg, .sb-launcher-avatar img { width: 100%; height: 100%; display: block; object-fit: cover; border-radius: 9999px; filter: drop-shadow(0 3px 6px rgba(15,23,42,0.35)); }',
      '@keyframes sbAvatarFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }',
      '.sb-launcher:focus-visible { outline: 2px solid #0f172a; outline-offset: 2px; }',
      '.sb-panel { width: 380px; max-width: calc(100vw - 24px); height: 540px; max-height: calc(100vh - 36px); background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 44px rgba(15, 23, 42, 0.2); display: flex; flex-direction: column; overflow: hidden; transform-origin: bottom right; animation: sbPopIn 180ms cubic-bezier(0.16, 1, 0.3, 1); }',
      '.sb-root.sb-embedded .sb-panel { height: 480px; max-height: 480px; width: 100%; max-width: 420px; }',
      '.sb-hidden { display: none !important; }',
      '@keyframes sbPopIn { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
      '.sb-header { background: ' + brandColor + '; color: #ffffff; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; }',
      '.sb-header-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }',
      '.sb-header-avatar { width: 38px; height: 38px; border-radius: 12px; background: rgba(255,255,255,0.16); padding: 4px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; box-shadow: inset 0 1px 0 rgba(255,255,255,0.28); }',
      '.sb-header-avatar svg, .sb-header-avatar img { width: 100%; height: 100%; display: block; object-fit: cover; border-radius: 10px; filter: drop-shadow(0 3px 6px rgba(15,23,42,0.35)); }',
      '.sb-header-meta { min-width: 0; }',
      '.sb-title { font-size: 15px; font-weight: 600; line-height: 1.25; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.sb-subtitle { font-size: 12px; opacity: 0.88; margin: 2px 0 0 0; }',
      '.sb-header-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }',
      '.sb-icon-btn { width: 32px; height: 32px; border: none; border-radius: 8px; background: rgba(255,255,255,0.16); color: #ffffff; font-size: 16px; line-height: 1; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: background 140ms ease; }',
      '.sb-icon-btn:hover { background: rgba(255,255,255,0.28); }',
      '.sb-icon-btn:focus-visible { outline: 2px solid #ffffff; outline-offset: 1px; }',
      '.sb-messages { flex: 1; overflow-y: auto; padding: 14px; background: #f8fafc; display: flex; flex-direction: column; gap: 10px; }',
      '.sb-msg { max-width: 86%; padding: 10px 13px; border-radius: 12px; font-size: 13.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }',
      '.sb-msg-user { align-self: flex-end; background: ' + brandColor + '; color: #ffffff; border-bottom-right-radius: 4px; }',
      '.sb-msg-bot { align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid #e2e8f0; border-bottom-left-radius: 4px; }',
      '.sb-msg-blocked { align-self: flex-start; background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; border-bottom-left-radius: 4px; }',
      '.sb-msg-error { align-self: stretch; background: #fff7ed; color: #9a3412; border: 1px solid #fed7aa; font-size: 12.5px; }',
      '.sb-msg-meta { margin-top: 6px; font-size: 11px; color: #64748b; }',
      '.sb-msg-blocked .sb-msg-meta { color: #b91c1c; }',
      '.sb-typing { align-self: flex-start; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 9px 13px; font-size: 12.5px; color: #475569; }',
      '.sb-form { display: flex; align-items: center; gap: 8px; padding: 12px; background: #ffffff; border-top: 1px solid #e2e8f0; flex-shrink: 0; }',
      '.sb-input { flex: 1; min-width: 0; height: 40px; padding: 0 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 13.5px; color: #0f172a; background: #ffffff; font-family: inherit; }',
      '.sb-input:focus { outline: none; border-color: ' + brandColor + '; box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.16); }',
      '.sb-send { height: 40px; padding: 0 16px; border: none; border-radius: 10px; background: ' + brandColor + '; color: #ffffff; font-size: 13.5px; font-weight: 600; cursor: pointer; flex-shrink: 0; transition: opacity 140ms ease; }',
      '.sb-send:disabled { opacity: 0.55; cursor: not-allowed; }',
      '.sb-footer { padding: 6px 12px; background: #ffffff; border-top: 1px solid #f1f5f9; font-size: 11px; color: #64748b; text-align: center; flex-shrink: 0; }',
      '@media (max-width: 480px) { .sb-root { right: 12px; bottom: 12px; } .sb-panel { width: calc(100vw - 24px); height: min(76vh, 520px); } }'
    ].join('\\n');
  }

  function createWidgetInstance(options) {
    var widgetId = options.widgetId;
    var apiBase = (options.apiBase || '').replace(/\\/$/, '');
    var container = options.container || null;
    var startOpen = Boolean(options.startOpen);
    var sessionId = createSessionId(widgetId);

    if (!container && document.querySelector('[data-securebot-widget-host="' + widgetId + '"]')) {
      return {
        destroy: function () {},
        open: function () {},
        close: function () {}
      };
    }

    var host = document.createElement('div');
    host.setAttribute('data-securebot-widget-host', widgetId);
    if (container) {
      container.appendChild(host);
    } else {
      document.body.appendChild(host);
    }

    var shadow = host.attachShadow({ mode: 'open' });
    var styleEl = document.createElement('style');
    styleEl.textContent = buildStyles(DEFAULT_BRAND);
    shadow.appendChild(styleEl);

    var root = document.createElement('div');
    root.className = 'sb-root' + (container ? ' sb-embedded' : '');
    shadow.appendChild(root);

    // Floating launcher button with 3D avatar
    var launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'sb-launcher';
    launcher.setAttribute('aria-label', 'Open EmbedFlow chat');
    var launcherAvatar = document.createElement('span');
    launcherAvatar.className = 'sb-launcher-avatar';
    launcherAvatar.innerHTML = getAvatarSvg(DEFAULT_AVATAR, 'launcher');
    var launcherLabel = document.createElement('span');
    launcherLabel.textContent = 'Chat with us';
    launcher.appendChild(launcherAvatar);
    launcher.appendChild(launcherLabel);
    root.appendChild(launcher);

    // Chat window panel
    var panel = document.createElement('section');
    panel.className = 'sb-panel sb-hidden';
    panel.setAttribute('aria-label', 'EmbedFlow Assistant');
    root.appendChild(panel);

    var header = document.createElement('div');
    header.className = 'sb-header';
    panel.appendChild(header);

    var headerLeft = document.createElement('div');
    headerLeft.className = 'sb-header-left';
    header.appendChild(headerLeft);

    var headerAvatar = document.createElement('span');
    headerAvatar.className = 'sb-header-avatar';
    headerAvatar.innerHTML = getAvatarSvg(DEFAULT_AVATAR, 'header');
    headerLeft.appendChild(headerAvatar);

    var headerMeta = document.createElement('div');
    headerMeta.className = 'sb-header-meta';
    headerLeft.appendChild(headerMeta);

    var titleEl = document.createElement('h2');
    titleEl.className = 'sb-title';
    titleEl.textContent = 'SecureBot Assistant';
    headerMeta.appendChild(titleEl);

    var subtitleEl = document.createElement('p');
    subtitleEl.className = 'sb-subtitle';
    subtitleEl.textContent = 'Protected by SecureBot AI Security';
    headerMeta.appendChild(subtitleEl);

    var headerActions = document.createElement('div');
    headerActions.className = 'sb-header-actions';
    header.appendChild(headerActions);

    var minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'sb-icon-btn';
    minBtn.setAttribute('aria-label', 'Minimize chat');
    minBtn.textContent = '−';
    headerActions.appendChild(minBtn);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sb-icon-btn';
    closeBtn.setAttribute('aria-label', 'Close chat');
    closeBtn.textContent = '×';
    headerActions.appendChild(closeBtn);

    var messagesEl = document.createElement('div');
    messagesEl.className = 'sb-messages';
    messagesEl.setAttribute('role', 'log');
    messagesEl.setAttribute('aria-live', 'polite');
    panel.appendChild(messagesEl);

    var form = document.createElement('form');
    form.className = 'sb-form';
    form.setAttribute('novalidate', 'true');
    panel.appendChild(form);

    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'sb-input';
    input.placeholder = 'Ask a question...';
    input.setAttribute('aria-label', 'Type your message');
    input.maxLength = 1200;
    form.appendChild(input);

    var sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'sb-send';
    sendBtn.textContent = 'Send';
    form.appendChild(sendBtn);

    var footer = document.createElement('div');
    footer.className = 'sb-footer';
    footer.textContent = 'Secured by SecureBot';
    panel.appendChild(footer);

    // State: isOpen NEVER resets on send or response
    var state = {
      isOpen: startOpen,
      isSending: false,
      configLoaded: false,
      botName: 'SecureBot Assistant',
      welcomeMessage: 'Hello! How can I help you today?'
    };

    function syncVisibility() {
      if (state.isOpen) {
        panel.classList.remove('sb-hidden');
        launcher.classList.add('sb-hidden');
      } else {
        panel.classList.add('sb-hidden');
        launcher.classList.remove('sb-hidden');
      }
    }

    function appendMessage(role, text, metaText, variant) {
      var bubble = document.createElement('div');
      if (variant === 'blocked') {
        bubble.className = 'sb-msg sb-msg-blocked';
      } else if (variant === 'error') {
        bubble.className = 'sb-msg sb-msg-error';
      } else if (role === 'user') {
        bubble.className = 'sb-msg sb-msg-user';
      } else {
        bubble.className = 'sb-msg sb-msg-bot';
      }

      var body = document.createElement('div');
      var parts = String(text || '').split(/(\\*\\*[^*]+\\*\\*)/g);
      for (var p = 0; p < parts.length; p++) {
        var seg = parts[p];
        if (seg.length > 4 && seg.slice(0, 2) === '**' && seg.slice(-2) === '**') {
          var strong = document.createElement('strong');
          strong.textContent = seg.slice(2, -2);
          body.appendChild(strong);
        } else if (seg) {
          body.appendChild(document.createTextNode(seg));
        }
      }
      bubble.appendChild(body);

      if (metaText) {
        var meta = document.createElement('div');
        meta.className = 'sb-msg-meta';
        meta.textContent = metaText;
        bubble.appendChild(meta);
      }

      messagesEl.appendChild(bubble);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return bubble;
    }

    function setLoading(loading) {
      state.isSending = loading;
      sendBtn.disabled = loading;
      var existing = shadow.querySelector('.sb-typing');
      if (loading && !existing) {
        var typing = document.createElement('div');
        typing.className = 'sb-typing';
        typing.textContent = state.botName + ' is thinking...';
        messagesEl.appendChild(typing);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      } else if (!loading && existing) {
        existing.remove();
      }
    }

    function isSameOriginApi(base) {
      if (!base) return true;
      try {
        return new URL(base, window.location.href).origin === window.location.origin;
      } catch (_) {
        return false;
      }
    }

    var sameOrigin = isSameOriginApi(apiBase);
    var fetchBase = sameOrigin ? '' : apiBase;
    var fetchMode = sameOrigin ? 'same-origin' : 'cors';
    var fetchCredentials = sameOrigin ? 'same-origin' : 'omit';

    function parseJsonResponse(res) {
      return res.text().then(function (raw) {
        var data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch (_) {
          data = null;
        }
        if (!data || typeof data !== 'object') {
          var trimmed = (raw || '').trim().toLowerCase();
          if (trimmed.indexOf('<!doctype') === 0 || trimmed.indexOf('<html') === 0) {
            throw new Error('SecureBot API returned an HTML page instead of JSON (HTTP ' + res.status + '). Please reload the page or verify your SecureBot server URL.');
          }
          throw new Error('Unexpected response from SecureBot API (HTTP ' + res.status + ').');
        }
        if (!res.ok) {
          throw new Error(data.error || 'Request failed with status ' + res.status);
        }
        return data;
      });
    }

    function loadConfig() {
      fetch(fetchBase + '/api/widget/config/' + encodeURIComponent(widgetId), {
        method: 'GET',
        mode: fetchMode,
        credentials: fetchCredentials
      })
        .then(parseJsonResponse)
        .then(function (data) {
          var brand = sanitizeHex(data.brandColor);
          styleEl.textContent = buildStyles(brand);
          state.botName = data.botName || 'EmbedFlow Assistant';
          state.welcomeMessage = data.welcomeMessage || 'Hello! How can I help you today?';
          state.avatarId = data.avatarId || DEFAULT_AVATAR;
          state.customAvatarUrl = data.customAvatarUrl || null;
          state.serviceStatus = data.serviceStatus || 'active';
          state.pauseMessage = data.pauseMessage || 'This chatbot service is currently paused for maintenance. Please check back shortly.';
          state.configLoaded = true;
          titleEl.textContent = state.botName;
          launcherLabel.textContent = state.serviceStatus === 'paused' ? (state.botName + ' (Paused)') : state.botName;
          if (state.customAvatarUrl && (state.customAvatarUrl.indexOf('data:image/') === 0 || state.customAvatarUrl.indexOf('https://') === 0 || state.customAvatarUrl.indexOf('http://') === 0 || state.customAvatarUrl.indexOf('/') === 0)) {
            var launcherFallbackSvg = getAvatarSvg(state.avatarId, 'launcher');
            var headerFallbackSvg = getAvatarSvg(state.avatarId, 'header');
            launcherAvatar.innerHTML = '';
            headerAvatar.innerHTML = '';
            var img1 = document.createElement('img');
            img1.src = state.customAvatarUrl;
            img1.alt = state.botName;
            img1.onerror = function () { launcherAvatar.innerHTML = launcherFallbackSvg; };
            var img2 = document.createElement('img');
            img2.src = state.customAvatarUrl;
            img2.alt = state.botName;
            img2.onerror = function () { headerAvatar.innerHTML = headerFallbackSvg; };
            launcherAvatar.appendChild(img1);
            headerAvatar.appendChild(img2);
          } else {
            launcherAvatar.innerHTML = getAvatarSvg(state.avatarId, 'launcher');
            headerAvatar.innerHTML = getAvatarSvg(state.avatarId, 'header');
          }
          if (messagesEl.childNodes.length === 0) {
            if (state.serviceStatus === 'paused') {
              appendMessage('assistant', state.pauseMessage);
            } else {
              appendMessage('assistant', state.welcomeMessage);
            }
          }
        })
        .catch(function (err) {
          if (messagesEl.childNodes.length === 0) {
            appendMessage('assistant', err && err.message ? err.message : 'Unable to connect to SecureBot.', null, 'error');
          }
        });
    }

    function sendMessage(rawText) {
      var text = (rawText || '').trim();
      if (!text || state.isSending) return;

      // Ensure chat stays open
      state.isOpen = true;
      syncVisibility();

      appendMessage('user', text);
      input.value = '';
      setLoading(true);

      fetch(fetchBase + '/api/widget/chat', {
        method: 'POST',
        mode: fetchMode,
        credentials: fetchCredentials,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          widgetId: widgetId,
          sessionId: sessionId,
          message: text
        })
      })
        .then(parseJsonResponse)
        .then(function (data) {
          setLoading(false);
          var replyText = typeof data.reply === 'string' && data.reply.trim()
            ? data.reply
            : 'No response received.';
          appendMessage('assistant', replyText, '', 'bot');
          // Explicitly keep chat open and focused
          state.isOpen = true;
          syncVisibility();
          input.focus();
        })
        .catch(function (err) {
          setLoading(false);
          appendMessage(
            'assistant',
            'Unable to send message: ' + (err && err.message ? err.message : 'Network error. Please try again.'),
            null,
            'error'
          );
          // Never auto-close on error
          state.isOpen = true;
          syncVisibility();
        });
    }

    launcher.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      state.isOpen = true;
      syncVisibility();
      input.focus();
    });

    minBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      input.blur();
      state.isOpen = false;
      syncVisibility();
    });

    closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      input.blur();
      state.isOpen = false;
      syncVisibility();
    });

    // Isolate all keyboard events inside the open chatbot from leaking to the host webpage (e.g. Spacebar shortcuts)
    var stopHostKeyLeak = function (e) {
      e.stopPropagation();
    };
    panel.addEventListener('keydown', stopHostKeyLeak);
    panel.addEventListener('keypress', stopHostKeyLeak);
    panel.addEventListener('keyup', stopHostKeyLeak);
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        input.blur();
        state.isOpen = false;
        syncVisibility();
      }
    });
    input.addEventListener('keypress', stopHostKeyLeak);
    input.addEventListener('keyup', stopHostKeyLeak);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      e.stopPropagation();
      sendMessage(input.value);
    });

    syncVisibility();
    loadConfig();

    return {
      destroy: function () {
        if (host.parentNode) host.parentNode.removeChild(host);
      },
      open: function () {
        state.isOpen = true;
        syncVisibility();
      },
      close: function () {
        state.isOpen = false;
        syncVisibility();
      }
    };
  }

  window.SecureBotWidget = {
    mount: createWidgetInstance
  };

  function autoInit() {
    if (!document.body) {
      window.setTimeout(autoInit, 20);
      return;
    }
    var scripts = document.querySelectorAll('script[data-widget-id]');
    for (var i = 0; i < scripts.length; i++) {
      var script = scripts[i];
      if (script.getAttribute('data-securebot-initialized') === 'true') continue;
      var widgetId = script.getAttribute('data-widget-id');
      if (!widgetId) continue;
      script.setAttribute('data-securebot-initialized', 'true');
      var apiBase = script.getAttribute('data-api') || '';
      if (!apiBase && script.src) {
        try {
          apiBase = new URL(script.src, window.location.href).origin;
        } catch (_) {
          apiBase = window.location.origin;
        }
      }
      createWidgetInstance({
        widgetId: widgetId,
        apiBase: apiBase || window.location.origin,
        startOpen: script.getAttribute('data-start-open') === 'true'
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
})();
`;
}
