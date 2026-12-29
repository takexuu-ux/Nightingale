import https from 'https';
import { URL } from 'url';
import zlib from 'zlib';

function decompress(buffer, contentEncoding) {
  if (!contentEncoding) return buffer;
  const encoding = contentEncoding.trim().toLowerCase();
  if (encoding.includes('gzip')) {
    return zlib.gunzipSync(buffer);
  } else if (encoding.includes('deflate')) {
    return zlib.inflateSync(buffer);
  } else if (encoding.includes('br')) {
    return zlib.brotliDecompressSync(buffer);
  }
  return buffer;
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default function handler(req, res) {
  // If running on Vercel serverless, tunnel requests to our Render proxy.
  // This preserves browser cookies (which Vercel configuration rewrites strip) so Captcha sessions match.
  const isVercel = process.env.VERCEL === '1';
  if (isVercel) {
    const renderProxyBase = (process.env.RENDER_PROXY_URL || 'https://nightingale-9n2c.onrender.com').replace(/\/+$/, '');
    console.log(`[Vercel Tunnel] Forwarding request to Render proxy: ${req.url}`);
    const renderTarget = `${renderProxyBase}${req.url}`;
    
    const headers = { ...req.headers };
    delete headers['host']; // Let Node generate the correct host header for Render's SSL cert
    
    const proxyReq = https.request(
      renderTarget,
      {
        method: req.method,
        headers: headers,
      },
      (proxyRes) => {
        res.statusCode = proxyRes.statusCode;
        // Forward all headers
        for (const [key, value] of Object.entries(proxyRes.headers)) {
          res.setHeader(key, value);
        }
        proxyRes.pipe(res);
      }
    );
    
    proxyReq.on('error', (err) => {
      console.error('[Vercel Tunnel] Error:', err.message);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Forwarding error', message: err.message }));
    });
    
    req.pipe(proxyReq);
    return;
  }

  // 1. Extract path, subdomain, and other query parameters
  const { path, subdomain, ...queryParams } = req.query;
  
  // Reconstruct target path and host. For captcha requests, parse referer to use the correct Zoom subdomain.
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname;
  let cleanPath = path || '';
  let extractedSubdomain = subdomain || '';

  // Fallback: If path/subdomain are not in query params, parse them directly from the request pathname
  if (!cleanPath) {
    if (pathname.startsWith('/zoom-subdomain/')) {
      const match = pathname.match(/^\/zoom-subdomain\/([a-z0-9.\-]+?)\/(.*)/i);
      if (match) {
        extractedSubdomain = match[1];
        cleanPath = match[2];
      }
    } else if (pathname.startsWith('/zoom/')) {
      cleanPath = pathname.slice(6);
    }
  }

  let refererSubdomain = null;
  const referer = req.headers['referer'];
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (refUrl.pathname.startsWith('/zoom-subdomain/')) {
        const match = refUrl.pathname.match(/^\/zoom-subdomain\/([a-z0-9.\-]+?)(?:\/|$)/i);
        if (match) {
          refererSubdomain = match[1];
        }
      }
    } catch (e) {}
  }

  const rawSub = String(subdomain || extractedSubdomain || '').trim();
  const safeSub = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(rawSub) ? rawSub : '';
  const safeRefSub = (refererSubdomain && /^[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(refererSubdomain)) ? refererSubdomain : '';
  let host = safeSub ? `${safeSub}.zoom.us` : 'zoom.us';

  const isCaptcha = pathname.startsWith('/captcha-image') || pathname.startsWith('/captcha-audio') || pathname.startsWith('/captcha');
  const isCsrf = pathname.startsWith('/csrf_js') || pathname.startsWith('/csrf_data') || pathname.startsWith('/csrf');

  if (isCaptcha || isCsrf) {
    host = safeRefSub ? `${safeRefSub}.zoom.us` : 'zoom.us';
    cleanPath = pathname.startsWith('/') ? pathname.slice(1) : pathname;
  }

  if (cleanPath.endsWith('/')) {
    cleanPath = cleanPath.slice(0, -1);
  }
  
  const targetUrl = new URL(`https://${host}/${cleanPath}`);
  for (const [key, value] of Object.entries(queryParams)) {
    if (Array.isArray(value)) {
      value.forEach((v) => targetUrl.searchParams.append(key, v));
    } else {
      targetUrl.searchParams.append(key, value);
    }
  }

  // 3. Prepare headers for the target request
  const headers = { ...req.headers };
  
  // Strip proxy/forwarding/Vercel headers that leak serverless origin to Zoom's security system
  for (const key of Object.keys(headers)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.startsWith('x-vercel-') || 
      lowerKey.startsWith('x-forwarded-') || 
      lowerKey.startsWith('x-real-') ||
      lowerKey === 'forwarded' || 
      lowerKey === 'via'
    ) {
      delete headers[key];
    }
  }
  
  // Override headers to simulate requests originating from target host
  headers['host'] = host;
  headers['origin'] = `https://${host}`;
  
  const isAsset = /\.(js|css|wasm|png|jpg|jpeg|gif|svg|woff2?|ttf|otf|mp4|webm|wav|mp3|json)$/i.test(cleanPath || '');
  if (!isAsset) {
    delete headers['accept-encoding']; // Force uncompressed response for pages/apis to allow safe HTML interception
  }
  
  if (headers['referer']) {
    try {
      const refUrl = new URL(headers['referer']);
      refUrl.host = host;
      refUrl.protocol = 'https:';
      headers['referer'] = refUrl.toString();
    } catch (e) {
      headers['referer'] = `https://${host}/`;
    }
  } else {
    headers['referer'] = `https://${host}/`;
  }

  const INJECTED_SCRIPT = `
(function() {
  var PROXY_HOST = "${String(req.headers['x-forwarded-host'] || req.headers['host'] || 'nightingale-9n2c.onrender.com').split(',')[0].trim()}";
  window.ga = window.ga || function() {};

  // Ensure WebGL video canvases preserve their last rendered frame so tab/screen sharing never goes black
  try {
    var origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, attrs) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
        var nextAttrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
        return origGetContext.call(this, type, nextAttrs);
      }
      return origGetContext.call(this, type, attrs);
    };
  } catch (e) {}

  // Override alert to silent OWASP CSRFGuard warnings
  var originalAlert = window.alert;
  window.alert = function(msg) {
    if (typeof msg === 'string' && msg.indexOf('OWASP CSRFGuard') !== -1) {
      console.warn('[Zoom-Injected] Blocked OWASP alert:', msg);
      return;
    }
    return originalAlert.apply(this, arguments);
  };

  console.log('[Zoom-Injected] Script successfully loaded inside Zoom iframe!', window.location.href);

  function remoteLog(type, msg) {
    console.log('[Injected-' + type + ']', msg);
  }

  window.onerror = function(message, source, lineno, colno, error) {
    remoteLog('error', 'Uncaught Exception: ' + message + ' at ' + source + ':' + lineno + ':' + colno + (error ? ' | ' + error.stack : ''));
    return false;
  };
  window.onunhandledrejection = function(event) {
    remoteLog('error', 'Unhandled Promise Rejection: ' + (event.reason ? event.reason.message || event.reason : 'unknown'));
  };

  // Intercept and sanitize window.postMessage calls to fix "Invalid target origin" errors
  var originalPostMessage = window.postMessage;
  window.postMessage = function(message, targetOrigin, transfer) {
    var cleanedOrigin = targetOrigin;
    if (typeof targetOrigin === 'string' && targetOrigin.indexOf('/') !== -1) {
      if (targetOrigin.indexOf('http') === 0) {
        try {
          var u = new URL(targetOrigin);
          cleanedOrigin = u.origin;
        } catch (e) {
          cleanedOrigin = '*';
        }
      } else if (targetOrigin.indexOf('/') === 0) {
        cleanedOrigin = window.location.origin;
      }
    }
    try {
      if (transfer) {
        return originalPostMessage.call(this, message, cleanedOrigin, transfer);
      } else {
        return originalPostMessage.call(this, message, cleanedOrigin);
      }
    } catch (e) {
      try {
        return originalPostMessage.call(this, message, '*', transfer);
      } catch (err) {}
    }
  };

  // Intercept WebSocket connections to rewrite Zoom's wss:// URLs (including multi-level subdomains & ports) to our proxy origin
  var OriginalWebSocket = window.WebSocket;
  window.WebSocket = function(url, protocols) {
    remoteLog('log', 'Intercepted WebSocket connection request to: ' + url);
    var modifiedUrl = url;
    if (typeof url === 'string' && (url.indexOf('wss://') === 0 || url.indexOf('ws://') === 0)) {
      try {
        var parsedWs = new URL(url);
        var host = (parsedWs.hostname || '').toLowerCase();
        var pathAndQuery = (parsedWs.pathname || '/') + (parsedWs.search || '');
        var wsProtocol = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
        if (host.endsWith('.zoom.us')) {
          var subdomain = host.substring(0, host.length - 8);
          modifiedUrl = wsProtocol + PROXY_HOST + '/zoom-subdomain/' + subdomain + pathAndQuery;
        } else if (host === 'zoom.us') {
          modifiedUrl = wsProtocol + PROXY_HOST + '/zoom' + pathAndQuery;
        }
      } catch (errWs) {}
    }
    remoteLog('log', 'Routing WebSocket connection through proxy: ' + modifiedUrl);
    try {
      return protocols ? new OriginalWebSocket(modifiedUrl, protocols) : new OriginalWebSocket(modifiedUrl);
    } catch (e) {
      remoteLog('error', 'Failed to construct WebSocket: ' + e.message);
      throw e;
    }
  };
  window.WebSocket.prototype = OriginalWebSocket.prototype;
  for (var key in OriginalWebSocket) {
    if (OriginalWebSocket.hasOwnProperty(key)) {
      window.WebSocket[key] = OriginalWebSocket[key];
    }
  }

  var originalConsoleError = console.error;
  console.error = function() {
    var args = Array.prototype.slice.call(arguments);
    remoteLog('error', 'Console Error: ' + args.join(' '));
    originalConsoleError.apply(console, arguments);
  };
  var originalConsoleWarn = console.warn;
  console.warn = function() {
    var args = Array.prototype.slice.call(arguments);
    remoteLog('warn', 'Console Warn: ' + args.join(' '));
    originalConsoleWarn.apply(console, arguments);
  };

  remoteLog('log', 'Automation script active. Path: ' + window.location.pathname);

  var attempts = 0;
  var audioClicked = false;
  var joinedAtAttempt = 0;
  var interval = setInterval(function() {
    attempts++;

    // STEP A: Check for audio join button FIRST — appears after joining the meeting room
    if (!audioClicked) {
      var allPageEls = Array.from(document.querySelectorAll('button, input[type="button"], [role="button"], .zm-btn'));
      var audioBtn = allPageEls.find(function(el) {
        if (el.closest('header, nav, footer, #header_container')) return false;
        var text = (el.textContent || el.value || '').trim().toLowerCase();
        return (text.includes('join audio by computer') ||
                text.includes('join with computer audio') ||
                text.includes('join computer audio') ||
                text === 'computer audio' ||
                text.includes('audio by computer')) &&
               el.children.length < 4;
      });
      if (audioBtn) {
        if (audioBtn.disabled || audioBtn.classList.contains('disabled') || audioBtn.getAttribute('disabled') !== null) {
          audioBtn.disabled = false;
          audioBtn.removeAttribute('disabled');
          audioBtn.classList.remove('disabled');
        }
        var nowA = Date.now();
        var lastClickA = parseInt(audioBtn.dataset.lastClicked || '0', 10);
        if (nowA - lastClickA > 3000) {
          audioBtn.dataset.lastClicked = String(nowA);
          remoteLog('log', 'Found audio button: "' + audioBtn.textContent.trim() + '". Auto-clicking!');
          audioBtn.focus();
          try {
            audioBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
            audioBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true }));
          } catch (e) {}
          try {
            audioBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            audioBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            audioBtn.click();
            audioBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          } catch (e) {}
          audioClicked = true;
          setTimeout(function() { clearInterval(interval); remoteLog('log', 'Audio joined. Automation complete.'); }, 4000);
        }
        return;
      }
    }

    // Only stop automation after meeting UI is joined AND audio button was handled (or 30s passed inside meeting)
    var hasJoined = document.querySelector('button[class*="leave" i]') || 
                    document.querySelector('.footer-button-base__img-layout') ||
                    document.querySelector('.meet-layout');
    if (hasJoined) {
      if (!joinedAtAttempt) joinedAtAttempt = attempts;
      if (audioClicked || (attempts - joinedAtAttempt) > 120) {
        clearInterval(interval);
        remoteLog('log', 'Meeting UI joined. Terminating pre-join automation loop.');
        return;
      }
    }

    // STEP B: Auto-click recording consent OK button if it appears
    var okBtn = null;
    var allInteractive = Array.from(document.querySelectorAll('button, [role="button"], .zm-btn, a'));
    okBtn = allInteractive.find(function(el) {
      var text = (el.textContent || el.value || '').trim();
      return text === 'OK' || text === 'Got it' || text === 'Agree' || text === 'Continue';
    });
    if (!okBtn) {
      var divs = Array.from(document.querySelectorAll('div, span')).filter(function(el) {
        var text = (el.textContent || el.value || '').trim();
        return (text === 'OK' || text === 'Got it') && el.children.length === 0;
      });
      if (divs.length > 0) {
        okBtn = divs[0];
      }
    }
    if (okBtn) {
      var now = Date.now();
      var lastClick = parseInt(okBtn.dataset.lastClicked || '0', 10);
      if (now - lastClick > 1500) {
        okBtn.dataset.lastClicked = String(now);
        remoteLog('log', 'Found recording consent button! Clicking it.');
        okBtn.focus();
        try {
          okBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
          okBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true }));
        } catch (e) {}
        try {
          okBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          okBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          okBtn.click();
          okBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        } catch (e) {}
      }
    }

    // STEP C: Fill pre-join form inputs
    var allInputs = Array.from(document.querySelectorAll('input[type="text"], input[type="password"], input:not([type])')).filter(function(input) {
      try {
        var style = window.getComputedStyle(input);
        return style.display !== 'none' && style.visibility !== 'hidden' && input.type !== 'hidden';
      } catch (e) {
        return true;
      }
    });

    if (allInputs.length === 0) {
      if (attempts % 30 === 0) {
        remoteLog('log', 'No form inputs (attempt ' + attempts + '). Meeting loading...');
      }
      return;
    }

    var passcodeInput = allInputs.find(function(input) {
      var name = (input.name || '').toLowerCase();
      var id = (input.id || '').toLowerCase();
      var placeholder = (input.placeholder || '').toLowerCase();
      return name.includes('passcode') || id.includes('passcode') || 
             name.includes('password') || id.includes('password') ||
             placeholder.includes('passcode') || placeholder.includes('password') ||
             input.type === 'password';
    });

    var nameInput = allInputs.find(function(input) {
      var name = (input.name || '').toLowerCase();
      var id = (input.id || '').toLowerCase();
      var placeholder = (input.placeholder || '').toLowerCase();
      return (name.includes('name') || id.includes('name') || placeholder.includes('name')) && input !== passcodeInput;
    });

    if (!passcodeInput && !nameInput) {
      if (allInputs.length >= 2) {
        passcodeInput = allInputs[0];
        nameInput = allInputs[1];
      } else if (allInputs.length === 1) {
        nameInput = allInputs[0];
      }
    } else if (passcodeInput && !nameInput) {
      nameInput = allInputs.find(function(input) { return input !== passcodeInput; });
    } else if (!passcodeInput && allInputs.length >= 2 && nameInput) {
      passcodeInput = allInputs.find(function(input) { return input !== nameInput; });
    }

    var urlParams = new URLSearchParams(window.location.search);
    var urlPasscode = urlParams.get('pwd') || '';
    var urlUserName = urlParams.get('un') || urlParams.get('uname') || '';
    if (!urlPasscode) {
      try {
        var ckMatch = document.cookie.match(/(?:^|;\s*)nnl_zoom_pwd=([^;]+)/);
        if (ckMatch) urlPasscode = decodeURIComponent(ckMatch[1]);
      } catch (e) {}
    }

    if (urlPasscode) {
      sessionStorage.setItem('nnl_zoom_pwd', urlPasscode);
    }
    if (urlUserName) {
      sessionStorage.setItem('nnl_zoom_un', urlUserName);
    }

    var passcode = urlPasscode || sessionStorage.getItem('nnl_zoom_pwd') || '';
    var RANDOM_NAMES = ['Aarav','Amit','Rahul','Vikram','Ananya','Neha','Pooja','Rohan','Karan','Siddharth','Aditya','Riya','Sneha','Kabir','Dev','Rudra','Kunal','Abhishek','Priya','Deepak','Sanjay','Manish','Alok'];
    var persistedName = sessionStorage.getItem('nnl_randomized_username');
    if (!persistedName) {
      persistedName = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
      sessionStorage.setItem('nnl_randomized_username', persistedName);
    }
    var fallbackName = persistedName;
    var userName = urlUserName || sessionStorage.getItem('nnl_zoom_un') || fallbackName;
    if (userName.toLowerCase() === 'rajit') {
      userName = fallbackName;
    }

    if (passcodeInput && passcode) {
      if (!passcodeInput.value || passcodeInput.value !== passcode) {
        passcodeInput.focus();
        try {
          var prototype = Object.getPrototypeOf(passcodeInput);
          var descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
          if (descriptor && descriptor.set) {
            descriptor.set.call(passcodeInput, passcode);
          } else {
            passcodeInput.value = passcode;
          }
          var tracker = passcodeInput._valueTracker;
          if (tracker) tracker.setValue('');
        } catch (e) {
          passcodeInput.value = passcode;
        }
        passcodeInput.dispatchEvent(new Event('input', { bubbles: true }));
        passcodeInput.dispatchEvent(new Event('change', { bubbles: true }));
        remoteLog('log', 'Filled passcode inside iframe.');
      }
    }

    if (nameInput && userName) {
      if (!nameInput.value || nameInput.value !== userName) {
        nameInput.focus();
        try {
          var prototype = Object.getPrototypeOf(nameInput);
          var descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
          if (descriptor && descriptor.set) {
            descriptor.set.call(nameInput, userName);
          } else {
            nameInput.value = userName;
          }
          var tracker = nameInput._valueTracker;
          if (tracker) tracker.setValue('');
        } catch (e) {
          nameInput.value = userName;
        }
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
        nameInput.dispatchEvent(new Event('change', { bubbles: true }));
        remoteLog('log', 'Filled name inside iframe: ' + userName);

        var checkbox = document.querySelector('input[type="checkbox"]');
        if (checkbox && !checkbox.checked) {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }

    var isNavOrMarketing = function(el) {
      return Boolean(el.closest('header, nav, footer, #header_container, #footer_container, .navbar, .nav'));
    };

    var joinBtn = document.querySelector('.preview-join-button') || 
                  document.querySelector('button.preview-join-button') ||
                  document.querySelector('button#joinBtn') ||
                  document.querySelector('button[id*="join" i]');

    if (joinBtn && isNavOrMarketing(joinBtn)) joinBtn = null;

    var buttons = Array.from(document.querySelectorAll('button, input[type="button"], [role="button"], .join-btn, #join-btn'));
    if (!joinBtn) {
      joinBtn = buttons.find(function(btn) {
        if (isNavOrMarketing(btn)) return false;
        var text = (btn.textContent || btn.value || '').trim().toLowerCase();
        return text === 'join' || text.includes('join meeting') || text.includes('join class') || btn.classList.contains('join-btn') || btn.id === 'join-btn';
      });
    }

    if (!joinBtn) {
      var allElements = Array.from(document.querySelectorAll('button, input[type="button"], [role="button"]'));
      joinBtn = allElements.find(function(el) {
        if (isNavOrMarketing(el)) return false;
        var text = (el.textContent || el.value || '').trim().toLowerCase();
        return text === 'join' || text === 'join meeting' || text === 'join class';
      });
    }

    var isPasscodeReady = !passcodeInput || (passcodeInput.value && passcodeInput.value.length > 0);
    var isNameReady = nameInput && nameInput.value && nameInput.value.length > 1;

    // Check for captcha. If present, don't simulate click on the join button so the user can fill it.
    var hasCaptcha = false;
    var captchaInput = document.querySelector('input[name*="captcha" i], input[id*="captcha" i], input[placeholder*="captcha" i]');
    if (captchaInput) {
      hasCaptcha = true;
    }
    var captchaSelectors = [
      '[class*="captcha" i]', '[id*="captcha" i]',
      'iframe[src*="recaptcha" i]', 'iframe[src*="captcha" i]', 'iframe[src*="challenge" i]',
      '.g-recaptcha', '#recaptcha', '#captcha'
    ];
    for (var i = 0; i < captchaSelectors.length; i++) {
      var elements = document.querySelectorAll(captchaSelectors[i]);
      for (var j = 0; j < elements.length; j++) {
        try {
          var style = window.getComputedStyle(elements[j]);
          if (style.display !== 'none' && style.visibility !== 'hidden') {
            hasCaptcha = true;
            break;
          }
        } catch (e) {
          hasCaptcha = true;
          break;
        }
      }
      if (hasCaptcha) break;
    }

    if (joinBtn && isNameReady && isPasscodeReady) {
      if (hasCaptcha) {
        if (attempts % 30 === 0) {
          remoteLog('log', 'Captcha detected on page. Suspending automatic join button click to let user solve it.');
        }
        return;
      }
      if (joinBtn.disabled || joinBtn.classList.contains('disabled') || joinBtn.getAttribute('disabled') !== null) {
        joinBtn.disabled = false;
        joinBtn.removeAttribute('disabled');
        joinBtn.classList.remove('disabled');
      }

      var now = Date.now();
      var lastClick = parseInt(joinBtn.dataset.lastClicked || '0', 10);
      if (now - lastClick > 1500) {
        joinBtn.dataset.lastClicked = String(now);
        remoteLog('log', 'Found join button! Simulating click event.');
        joinBtn.focus();
        
        try {
          joinBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
          joinBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true }));
        } catch (e) {}

        try {
          joinBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          joinBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          joinBtn.click();
          joinBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        } catch (e) {}

        var form = joinBtn.closest('form');
        if (form) {
          try {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          } catch (e) {}
        }
      }
    }

  }, 250);
})();
`;

  // 4. Perform proxy request
  const proxyReq = https.request(
    targetUrl.toString(),
    {
      method: req.method,
      headers: headers,
    },
    (proxyRes) => {
      // Set the status code
      res.statusCode = proxyRes.statusCode;

      // Copy headers, stripping security/framing restrictions
      const responseHeaders = { ...proxyRes.headers };
      
      // Strip frame-blocking & media-restricting headers
      delete responseHeaders['x-frame-options'];
      delete responseHeaders['content-security-policy'];
      delete responseHeaders['content-security-policy-report-only'];
      delete responseHeaders['permissions-policy'];
      delete responseHeaders['feature-policy'];
      delete responseHeaders['x-content-security-policy'];
      
      // Set CORS and resource policy headers to allow browser requests, screen-share & WASM workers
      responseHeaders['access-control-allow-origin'] = '*';
      responseHeaders['access-control-allow-methods'] = 'GET, POST, OPTIONS, PUT, DELETE';
      responseHeaders['access-control-allow-headers'] = '*';
      responseHeaders['cross-origin-resource-policy'] = 'cross-origin';
      responseHeaders['permissions-policy'] = 'display-capture=*, camera=*, microphone=*, autoplay=*, fullscreen=*';

      // Set COOP and COEP headers to enable SharedArrayBuffer/WebAssembly for Zoom inside the iframe
      responseHeaders['cross-origin-opener-policy'] = 'same-origin';
      responseHeaders['cross-origin-embedder-policy'] = 'credentialless';

      if (cleanPath.includes('csrf_js')) {
        delete responseHeaders['etag'];
        delete responseHeaders['last-modified'];
        responseHeaders['cache-control'] = 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0';
        responseHeaders['pragma'] = 'no-cache';
        responseHeaders['expires'] = '0';
      }

      // Rewrite Location redirect headers cleanly without mutating Zoom query params (pass pwd via JS-readable cookie instead)
      if (responseHeaders['location']) {
        responseHeaders['location'] = responseHeaders['location']
          .replace(/^https:\/\/zoom\.us\//i, '/zoom/')
          .replace(/^https:\/\/([a-z0-9.\-]+)\.zoom\.us\//i, '/zoom-subdomain/$1/');
      }
      if (queryParams.pwd) {
        const rawPwd = Array.isArray(queryParams.pwd) ? queryParams.pwd[0] : String(queryParams.pwd);
        const pwdCookie = `nnl_zoom_pwd=${encodeURIComponent(rawPwd)}; Path=/; Max-Age=1800; SameSite=None; Secure`;
        if (Array.isArray(responseHeaders['set-cookie'])) {
          responseHeaders['set-cookie'].push(pwdCookie);
        } else if (typeof responseHeaders['set-cookie'] === 'string') {
          responseHeaders['set-cookie'] = [responseHeaders['set-cookie'], pwdCookie];
        } else {
          responseHeaders['set-cookie'] = [pwdCookie];
        }
      }

      // Strip domain parameter from Set-Cookie so the browser binds them to our domain
      if (responseHeaders['set-cookie']) {
        const stripCookie = (cookie) => {
          let c = cookie
            .replace(/domain=\.?[a-z0-9\-]+\.zoom\.us;?\s*/gi, '')
            .replace(/domain=\.?zoom\.us;?\s*/gi, '');
          
          // Force SameSite=None and Secure for cross-site iframe compatibility
          if (!c.toLowerCase().includes('samesite=')) {
            c = c.trim().endsWith(';') ? `${c} SameSite=None;` : `${c}; SameSite=None;`;
          } else {
            c = c.replace(/samesite=[a-z]+/gi, 'SameSite=None');
          }
          if (!c.toLowerCase().includes('secure')) {
            c = c.trim().endsWith(';') ? `${c} Secure;` : `${c}; Secure;`;
          }
          return c;
        };
        if (Array.isArray(responseHeaders['set-cookie'])) {
          responseHeaders['set-cookie'] = responseHeaders['set-cookie'].map(stripCookie);
        } else if (typeof responseHeaders['set-cookie'] === 'string') {
          responseHeaders['set-cookie'] = stripCookie(responseHeaders['set-cookie']);
        }
      }

      const contentType = responseHeaders['content-type'] || '';
      const isHtml = contentType.includes('text/html');
      // Resolve path using req.url or cleanPath
      const reqPath = cleanPath || '';
      const isJs = contentType.includes('javascript') || reqPath.endsWith('.js') || reqPath.includes('csrf_js');
      const isJson = contentType.includes('json') || reqPath.endsWith('.json');

      if (isHtml || isJs || isJson) {
        const chunks = [];
        proxyRes.on('data', (chunk) => {
          chunks.push(chunk);
        });
        proxyRes.on('end', () => {
          let bodyBuffer = Buffer.concat(chunks);

          // Decompress if needed
          const contentEncoding = responseHeaders['content-encoding'];
          if (contentEncoding) {
            try {
              bodyBuffer = decompress(bodyBuffer, contentEncoding);
              delete responseHeaders['content-encoding'];
            } catch (e) {
              console.error(`Decompression failed for ${reqPath}:`, e.message);
            }
          }

          let bodyString = bodyBuffer.toString('utf8');

          // Bypass OWASP CSRFGuard domain verification check
          bodyString = bodyString.replace(/isValidDomain\(document\.domain,\s*[^)]+\)/g, 'true');

          // 1. Rewrite absolute Zoom HTTPS & WSS URLs (including multi-level subdomains) in the response body to our proxy paths.
          const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
          const xfHost = String(req.headers['x-forwarded-host'] || req.headers['host'] || '').split(',')[0].trim();
          const requestOrigin = (xfProto && xfHost) ? `${xfProto}://${xfHost}` : (xfHost ? `http://${xfHost}` : 'http://localhost:5173');
          const wsOrigin = requestOrigin.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
          bodyString = bodyString
            .replace(/https:\/\/([a-z0-9.\-]+)\.zoom\.us/gi, `${requestOrigin}/zoom-subdomain/$1`)
            .replace(/https:\\\/\\\/([a-z0-9.\-]+)\.zoom\.us/gi, `${requestOrigin.replace(/\//g, '\\/')}\\/zoom-subdomain\\/$1`)
            .replace(/https:\/\/zoom\.us/gi, `${requestOrigin}/zoom`)
            .replace(/https:\\\/\\\/zoom\.us/gi, `${requestOrigin.replace(/\//g, '\\/')}\\/zoom`)
            .replace(/wss:\/\/([a-z0-9.\-]+)\.zoom\.us/gi, `${wsOrigin}/zoom-subdomain/$1`)
            .replace(/wss:\\\/\\\/([a-z0-9.\-]+)\.zoom\.us/gi, `${wsOrigin.replace(/\//g, '\\/')}\\/zoom-subdomain\\/$1`)
            .replace(/wss:\/\/zoom\.us/gi, `${wsOrigin}/zoom`)
            .replace(/wss:\\\/\\\/zoom\.us/gi, `${wsOrigin.replace(/\//g, '\\/')}\\/zoom`);

          if (isHtml) {
            // Force the browser to bypass cache for the security scripts without breaking query delimiter
            bodyString = bodyString.replace(/src=(['"])\/csrf_js([^'"]*)\1/gi, (_m, q, rest) => {
              const sep = rest.includes('?') ? '&' : '?';
              return `src=${q}/csrf_js${rest}${sep}_cb=${Date.now()}${q}`;
            });

            // 2. For HTML responses, inject header suppression CSS & our auto-joining script
            const cssOverrideTag = `<style id="nnl-zoom-suppress-header">
              .zm-header, #wc-header, .wc-header,
              [class*="zm-header" i],
              [class*="meeting-info" i], [class*="header__content" i],
              [class*="meeting-header" i], .header__logo-container,
              .zoom-logo, .header-logo, .meeting-info-icon__container,
              .meeting-info-container, .header-logo-container {
                display: none !important;
                height: 0 !important;
                min-height: 0 !important;
                overflow: hidden !important;
                pointer-events: none !important;
                opacity: 0 !important;
              }
            </style>`;
            const scriptTag = `<script>\n${INJECTED_SCRIPT}\n</script>`;
            const combinedInjection = `${cssOverrideTag}\n${scriptTag}`;
            if (bodyString.includes('<head>')) {
              bodyString = bodyString.replace('<head>', `<head>\n${combinedInjection}`);
            } else if (bodyString.includes('<body>')) {
              bodyString = bodyString.replace('<body>', `<body>\n${combinedInjection}`);
            } else {
              bodyString = combinedInjection + bodyString;
            }
          }

          const updatedBuffer = Buffer.from(bodyString, 'utf8');
          responseHeaders['content-length'] = String(updatedBuffer.length);
          delete responseHeaders['transfer-encoding']; // Prevent Content-Length vs Transfer-Encoding conflict

          for (const [key, value] of Object.entries(responseHeaders)) {
            res.setHeader(key, value);
          }
          res.end(updatedBuffer);
        });
      } else {
        // Apply headers to the response
        for (const [key, value] of Object.entries(responseHeaders)) {
          res.setHeader(key, value);
        }
        // Pipe the response stream back to the client
        proxyRes.pipe(res);
      }
    }
  );

  proxyReq.on('error', (err) => {
    console.error('Zoom proxy request error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Proxy error', message: err.message }));
  });

  // Pipe the request body (if any) into the proxy request
  req.pipe(proxyReq);
}

