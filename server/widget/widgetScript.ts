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
      '.sb-root { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; }',
      '.sb-root.sb-embedded { position: relative; right: auto; bottom: auto; z-index: 1; width: 100%; display: flex; justify-content: flex-end; }',
      '.sb-launcher { display: inline-flex; align-items: center; gap: 10px; height: 52px; padding: 0 18px; border: none; border-radius: 9999px; background: ' + brandColor + '; color: #ffffff; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 12px 28px rgba(15, 23, 42, 0.22); transition: transform 160ms ease, opacity 160ms ease; }',
      '.sb-launcher:hover { transform: translateY(-2px); }',
      '.sb-launcher:focus-visible { outline: 2px solid #0f172a; outline-offset: 2px; }',
      '.sb-panel { width: 380px; max-width: calc(100vw - 24px); height: 540px; max-height: calc(100vh - 36px); background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 44px rgba(15, 23, 42, 0.2); display: flex; flex-direction: column; overflow: hidden; transform-origin: bottom right; animation: sbPopIn 180ms cubic-bezier(0.16, 1, 0.3, 1); }',
      '.sb-root.sb-embedded .sb-panel { height: 480px; max-height: 480px; width: 100%; max-width: 420px; }',
      '.sb-hidden { display: none !important; }',
      '@keyframes sbPopIn { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
      '.sb-header { background: ' + brandColor + '; color: #ffffff; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; }',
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

    // Floating launcher button
    var launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'sb-launcher';
    launcher.setAttribute('aria-label', 'Open SecureBot chat');
    launcher.textContent = 'Chat with us';
    root.appendChild(launcher);

    // Chat window panel
    var panel = document.createElement('section');
    panel.className = 'sb-panel sb-hidden';
    panel.setAttribute('aria-label', 'SecureBot Assistant');
    root.appendChild(panel);

    var header = document.createElement('div');
    header.className = 'sb-header';
    panel.appendChild(header);

    var headerMeta = document.createElement('div');
    headerMeta.className = 'sb-header-meta';
    header.appendChild(headerMeta);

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
          state.botName = data.botName || 'SecureBot Assistant';
          state.welcomeMessage = data.welcomeMessage || 'Hello! How can I help you today?';
          state.configLoaded = true;
          titleEl.textContent = state.botName;
          launcher.textContent = state.botName;
          if (messagesEl.childNodes.length === 0) {
            appendMessage('assistant', state.welcomeMessage);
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
          var decision = data.security && data.security.decision ? data.security.decision : 'allow';
          var riskScore = data.security && typeof data.security.riskScore === 'number' ? data.security.riskScore : 0;
          var meta = '';
          if (decision === 'block') {
            meta = 'Blocked by SecureBot Security · Risk ' + riskScore + '/100';
          } else if (decision === 'flag') {
            meta = 'Flagged for security review · Risk ' + riskScore + '/100';
          } else if (Array.isArray(data.sources) && data.sources.length > 0) {
            meta = 'Sources: ' + data.sources.join(', ');
          }
          var replyText = typeof data.reply === 'string' && data.reply.trim()
            ? data.reply
            : 'No response received.';
          appendMessage(
            'assistant',
            replyText,
            meta,
            decision === 'block' ? 'blocked' : 'bot'
          );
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
      state.isOpen = false;
      syncVisibility();
    });

    closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      state.isOpen = false;
      syncVisibility();
    });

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
